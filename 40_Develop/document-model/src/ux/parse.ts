/**
 * Uxの文書別完成Parseを提供する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace ARCH-000008
 */
import { omitMarkdownFencedCode } from "../artifact/anchors.ts";
import {
  definitionStates,
  parseDecisionState,
  registerIdentity,
  registerSections,
  stateFields,
} from "../artifact/decision.ts";
import {
  inspectEvaluatedChecklist,
  inspectTemplateChecklist,
} from "../artifact/checklist.ts";
import {
  captureDocumentSections,
  captureDocumentTableRows,
  readTableBody,
  omitMarkdownCommentsAndFencedCode,
  omitMarkdownCommentsOutsideFencedCode,
  parseMarkdownFences,
} from "../artifact/markdown.ts";
import { parseMarkdownArtifact } from "../artifact/parse-markdown.ts";
import { maskMarkdownInlineCode } from "../artifact/links.ts";
import { parseDiagramDisposition } from "../artifact/phase-diagrams.ts";
import type {
  ArtifactSource,
  DocumentIssue,
  DocumentSection,
  ParseResult,
} from "../artifact/types.ts";
import { parseUxHandoff, parseUxHandoffDiagram } from "./handoff.ts";
import { parseUxFormalInputTargets } from "./inputs.ts";
import type {
  UxAnalysisModel,
  UxChecklistRequest,
  UxDefinitionModel,
  UxDocument,
  UxJourneyMap,
  UxJourneyDefinition,
  UxIndexModel,
  UxPersonas,
  UxProjectionModel,
  UxQualityExpectations,
  UxServiceBlueprint,
} from "./types.ts";
import { uxChecklistIssues, uxChecklistItems } from "./validation.ts";

/**
 * UX文書の内容とChecklist検査を一つの受付で完了する。
 * @responsibility 原文・出典・可視Checklistを捕捉し、UX固有条件を共通構文へ接続する。
 * @trace ARCH-000008
 * @input source: 取得済み原文と相対Path。request: 明示する種別と方式。
 * @returns 部分内容も保持した文書モデルと元のChecklist失敗理由。
 * @precondition File観測・適用判断は呼出し元が所有する。
 * @postcondition 同じ捕捉本文を評価し、追加read・診断・保存を行わない。
 * @effect N/A: 同期的な局所値処理のみ。
 * @failure 未知kind／modeを拒否し、解析例外は伝播する。
 * @invariant 旧期待列で共通構文エンジンを一回だけ呼び、元の失敗理由を保持する。
 * @boundary 取得済み原文とUX内容モデルの境界。
 * @security 構造成立から体験品質・認可を発行しない。
 * @concurrency N/A: 入力・別受付の値を変更しない。
 */
function captureUxDocument(
  source: ArtifactSource,
  request: UxChecklistRequest,
): UxDocument {
  const captured = { path: source.path, content: source.content };
  const expectedItems = uxChecklistItems(request.kind);
  if (request.mode !== "template" && request.mode !== "evaluated")
    throw new Error("unknown_ux_checklist_mode");
  const failure =
    request.mode === "template"
      ? inspectTemplateChecklist(source.content, expectedItems)
      : inspectEvaluatedChecklist(source.content, expectedItems);
  return {
    diagramContract:
      request.mode === "template" && request.kind === "index"
        ? parseDiagramDisposition(captured, [
            "利用の流れ",
            "重要場面・失敗／回復体験図",
            "サービス提供の流れ",
          ])
        : null,
    artifact: parseMarkdownArtifact(captured),
    source: captured,
    tableRows: captureDocumentTableRows(captured),
    checklist: captureDocumentSections(
      {
        path: captured.path,
        content: omitMarkdownCommentsAndFencedCode(captured.content),
      },
      "Checklist",
    ),
    checklistContract: {
      kind: request.kind,
      mode: request.mode,
      expectedItems,
      failure,
    },
  };
}

/**
 * 横断文書の可視投影節・ID全出現・集合・出典を捕捉する。
 * @responsibility 文書内の内容捕捉を外部集合との比較から分離する。
 * @trace ARCH-000008
 * @input artifact: 投影原文と相対Path。heading: 先頭substringの選択文字列。
 * @returns 選択節・ID全出現・集合と出典を持つ内容モデル。
 * @precondition 呼出し元が本文と対象見出しを選択している。
 * @postcondition 次の第二階層見出しより前の可視本文だけを捕捉する。
 * @effect N/A: 文字列と局所集合だけを扱う同期的な内容捕捉。
 * @failure 文字列操作の例外は伝播する。
 * @invariant indexOfの先頭選択・終端条件を維持し、重複IDを列から失わない。
 * @boundary 既読本文の限定節。外部集合比較とIssue生成はSemanticが所有する。
 * @security 捕捉できた集合を被覆・品質の成立としない。
 * @concurrency N/A: 共有可変状態を持たない。
 */
function captureUxProjection(
  document: UxDocument,
  heading: string,
): UxProjectionModel {
  const captured = document.source;
  const source = omitMarkdownCommentsAndFencedCode(captured.content);
  const start = source.indexOf(heading);
  const tail = start < 0 ? "" : source.slice(start + heading.length);
  const next = tail.search(/^## /mu);
  const projection = next < 0 ? tail : tail.slice(0, next);
  const projectedIds = [
    ...projection.matchAll(/^\| \[(UC-[0-9]{6})\]\(/gmu),
  ].map((match) => match[1] as string);
  const projectedSet = new Set(projectedIds);
  const result = {
    artifact: document.artifact,
    source: captured,
    heading,
    selectedSection:
      start < 0
        ? null
        : {
            text: projection,
            location: {
              path: captured.path,
              line: source.slice(0, start + heading.length).split("\n").length,
            },
          },
    tableRows: captureDocumentTableRows({
      path: captured.path,
      content: source,
    }),
    projectedKeys: projectedIds,
    projectedIds: projectedSet,
  };
  return result;
}

/**
 * UX正式入力の本文宣言を観測との比較から分離して捕捉する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace ARCH-000008
 */
function captureUxFormalInput(
  analysis: string,
  requirementId: string,
): UxAnalysisModel["formalInput"] {
  const field = "- 分析対象:";
  const expectedDefinitionLink = new RegExp(
    `^${field} \\[${requirementId} [^\\]]+\\]\\(\\.\\.\\/\\.\\.\\/\\.\\.\\/01_Discovery/Definitions/${requirementId}/requirement\\.md\\)$`,
    "mu",
  );

  const structuralAnalysis = omitMarkdownFencedCode(analysis).replace(
    /<!--[\s\S]*?-->/gu,
    "",
  );
  const formalInputHeaders =
    structuralAnalysis.match(/^(?:- )?分析対象:.*$/gmu) ?? [];

  return {
    headers: formalInputHeaders,
    expectedLinkMatches: expectedDefinitionLink.test(structuralAnalysis),
    forbiddenDeclaration: /^(?:- )?(?:判断根拠|探索元):/mu.test(analysis),
  };
}

/**
 * UX入口の生本文からIDと正式要求の関係を解析する。
 * @responsibility UX行と二列目のREQを既存の規則で集合化する。
 * @trace ARCH-000008
 * @input source: 取得済みの生UX入口本文と相対Path。
 * @returns ID集合とREQ–UX関係集合を持つUxIndexModel。
 * @precondition 呼出し元が入口本文を取得している。
 * @postcondition コメントやFenceを新たに除去せず、既存の集合を返す。
 * @effect N/A: 文字列と局所集合だけを扱う純粋な同期解析。
 * @failure 文字列操作の例外は伝播する。
 * @invariant UC台帳の四列表では要求ID列だけを読む。台帳節のない入口では従来の行認識とSet化を維持する。
 * @boundary N/A: 既読本文の解析だけを行う。
 * @security 実在確認や認可を発行しない。
 * @concurrency N/A: 共有可変状態を持たない。
 */
export function parseUxIndex(
  source: ArtifactSource,
  options: Readonly<{ mode?: "template" | "evaluated" }> = {},
): ParseResult<UxIndexModel> & Readonly<{ result: UxIndexModel }> {
  const captured = { path: source.path, content: source.content };
  const identityDefinitions = new Map<string, string[]>();
  const definitionLines = omitMarkdownFencedCode(captured.content).split(
    /\r?\n/u,
  );
  for (let lineIndex = 0; lineIndex < definitionLines.length; lineIndex += 1) {
    const match = (definitionLines[lineIndex] as string).match(
      /^\| `(UC-[0-9]{6})`\s+[^|]+\|/u,
    );
    if (!match) continue;
    const definitions = identityDefinitions.get(match[1] as string) ?? [];
    definitions.push(`${captured.path}:${lineIndex + 1}`);
    identityDefinitions.set(match[1] as string, definitions);
  }
  const markdown = captured.content;
  const lines = markdown.split(/\r?\n/u);
  const registers = registerSections(
    { ...captured, content: omitMarkdownCommentsAndFencedCode(markdown) },
    "UC台帳",
  );
  const registerStates = new Map<number, string>();
  const registerIds = new Map<number, string>();
  const registerRequirements = new Map<number, string>();
  if (registers.length === 1 && registers[0]) {
    for (const { cells, location } of readTableBody(markdown, registers[0], [
      "UC ID",
      "タイトル",
      "状態",
      "要求ID",
    ])) {
      const id = registerIdentity(cells[0], "UC");
      if (id) registerIds.set(location.line, id);
      registerRequirements.set(location.line, cells[3] ?? "");
      registerStates.set(location.line, cells[2]?.trim() ?? "");
    }
  }
  const entries = lines.flatMap((text, index) => {
    const requirementCell =
      registers.length === 0
        ? (text.split("|")[2] ?? "")
        : registerRequirements.get(index + 1);
    if (requirementCell === undefined) return [];
    const identity = registers.length
      ? registerIds.get(index + 1)
      : text.match(/^\| (?:`|\[)(?<id>UC-[0-9]{6})/u)?.groups?.id;
    if (!identity) return [];
    return [
      {
        decisionState:
          definitionStates.find(
            (value) => value === registerStates.get(index + 1),
          ) ?? null,
        identity,
        requirementIds: [...requirementCell.matchAll(/REQ-[0-9]{6}/gu)].map(
          (match) => match[0],
        ),
        source: { text, location: { path: captured.path, line: index + 1 } },
      },
    ];
  });
  const ids = new Set(entries.map((entry) => entry.identity));
  const requirementRelations = new Set(
    entries.flatMap((entry) =>
      entry.requirementIds.map((id) => `${id}|${entry.identity}`),
    ),
  );
  const visible = omitMarkdownCommentsAndFencedCode(markdown);
  const [register, duplicate] = registerSections(
    { ...captured, content: visible },
    "UX台帳",
  );
  const rows =
    register && !duplicate
      ? readTableBody(visible, register, ["UX ID", "タイトル", "状態"])
      : [];
  const visibleLines = visible.split(/\r?\n/u);
  const journeys = rows.map(({ cells, location }) => ({
    identity:
      /^\|\s*\[(UX-(?:\d{6}|XXXXXX))\]\(Definitions\/\1\/ux_definition\.md\)\s*\|/u.exec(
        visibleLines[location.line - 1] ?? "",
      )?.[1] ?? "",
    title: cells[1] ?? "",
    decisionState: cells[2] ?? "",
  }));
  const result: UxIndexModel = {
    journeys: register?.tableRows.length === rows.length + 2 ? journeys : [],
    ...captureUxDocument(captured, {
      kind: "index",
      mode: options.mode === undefined ? "evaluated" : options.mode,
    }),
    handoffContract: parseUxHandoffDiagram(captured),
    forbiddenDownstream: (options.mode === "template"
      ? ["IA／UI／SPEC／Verification"]
      : ["IA／UI／SPEC／Verification", "UIへは", "SPECへは"]
    ).some((part) =>
      omitMarkdownCommentsAndFencedCode(captured.content).includes(part),
    ),
    identityDefinitions,
    entries,
    ids,
    requirementRelations,
  };
  const issues = uxChecklistIssues(result);
  if (
    options.mode === "template" &&
    (!result.journeys.some((row) => row.identity === "UX-XXXXXX") ||
      result.journeys.some(
        (row) => !row.identity || !row.title || !row.decisionState,
      ))
  )
    issues.push({
      kind: "artifact.ux.journey-register-mismatch",
      targetIdentity: source.path,
      location: { path: source.path },
      reason: "journey-register-mismatch",
      details: {},
    });
  return { status: issues.length ? "partial" : "complete", result, issues };
}

/**
 * 既読UC定義の構造・引渡し・Checklistを検査する。
 * @responsibility UC定義本文の三種類の違反を既存順の中立Issueへ変換する。
 * @trace ARCH-000008
 * @input source: 取得済み生本文と位置。uxId: 列挙元の期待UC ID。
 * @returns 内容モデルと、本文構造・直接Handoff・Checklist順の局所診断。
 * @precondition 呼出し元が対象を選択し本文を取得している。
 * @postcondition 本文不正でも後続検査を続行し、Checklist理由を保持する。
 * @effect N/A: 取得済み本文と局所値だけを扱う同期検査。
 * @failure 解析例外を伝播し、不正を成功へ補完しない。
 * @invariant 冒頭の要求分析、四問と第四問の子節を可視本文から照合する。採用状態の判定は書式と分ける。
 * @boundary N/A: 同一Process内の本文意味検査。
 * @security 実在確認・認可・品質全体の成立を発行しない。
 * @concurrency N/A: 共有可変状態を持たない。
 */
export function parseUxDefinition(
  source: ArtifactSource,
  uxId: string,
  options: Readonly<{ mode?: "template" | "evaluated" }> = {},
): ParseResult<UxDefinitionModel> & Readonly<{ result: UxDefinitionModel }> {
  const captured = { path: source.path, content: source.content };
  const visible = omitMarkdownCommentsAndFencedCode(captured.content);
  const visibleSource = { path: captured.path, content: visible };
  const mode = options.mode ?? "evaluated";
  const base = captureUxDocument(captured, { kind: "definition", mode });
  const [outcome, flow, boundary, assessment] = uxDefinitionQuestions.map(
    (heading) => captureDocumentSections(visibleSource, heading),
  );
  const visibleLines = visible.split("\n");
  const underlinedHeadings = new Set(
    visibleLines.flatMap((line, index) =>
      /^ {0,3}(?:=+|-+)[ \t]*$/u.test(line) && visibleLines[index - 1]?.trim()
        ? [index - 1]
        : [],
    ),
  );
  const fourthLine = assessment?.[0]?.heading.location.line ?? -1;
  const followingHeading = visibleLines.findIndex(
    (line, index) =>
      index >= fourthLine &&
      (/^ {0,3}#{1,2}(?:[ \t]|$)/u.test(line) || underlinedHeadings.has(index)),
  );
  const unknown = captureDocumentSections(
    visibleSource,
    "未確認事項と戻り条件",
    3,
  );
  const verification = captureDocumentSections(visibleSource, "検証意図", 3);
  const handoff = captureDocumentSections(visibleSource, "下流への引き渡し", 3);
  const handoffContract = parseUxHandoff(
    captured,
    "### 下流への引き渡し",
    "contract",
  );
  /** @responsibility H3を第四問の内側に限定する。 @trace ARCH-000008 */
  const isInAssessment = (sections: readonly DocumentSection[]) => {
    const line = sections[0]?.heading.location.line ?? -1;
    return (
      assessment?.length === 1 &&
      sections.length === 1 &&
      line > fourthLine &&
      (followingHeading === -1 || line <= followingHeading)
    );
  };
  const sourceLabel = "- 元の要求分析: ";
  const declarations = visibleLines.filter((line) =>
    /^[ \t]*(?:(?:[-+*]|\d+[.)])[ \t]*)?元の要求分析[ \t]*[:：]/u.test(line),
  );
  const declaration = declarations[0] ?? "";
  const sourceLink =
    mode === "template"
      ? /^\[(REQ-XXXXXX)\]\(\.\.\/\.\.\/Analysis\/\1\/ux_analysis\.md\)$/u
      : /^\[(REQ-[0-9]{6})(?: [^\]\n]+)?\]\(\.\.\/\.\.\/Analysis\/\1\/ux_analysis\.md\)$/u;
  const links = declaration.slice(sourceLabel.length).split("、");
  const sourceRequirementIds = links
    .map((link) => sourceLink.exec(link.trim())?.[1])
    .filter((id) => id !== undefined);
  const result: UxDefinitionModel = {
    ...base,
    handoffContract: {
      ...handoffContract,
      valid: isInAssessment(handoff) && handoffContract.valid,
    },
    expectedIdentity: uxId,
    decisionState: parseDecisionState(visible, definitionStates),
    stateDeclarations: [...visible.matchAll(/^(?:- )?状態:.*$/gmu)].map(
      (match) => ({
        text: match[0].replace(/^- /u, "").trimEnd(),
        location: {
          path: captured.path,
          line: visible.slice(0, match.index).split("\n").length,
        },
      }),
    ),
    sourceRequirementIds,
    outcome: outcome ?? [],
    flow: flow ?? [],
    boundary: boundary ?? [],
    assessment: assessment ?? [],
    unknown,
    verification,
    handoff,
  };
  const issues: DocumentIssue[] = [];
  const firstQuestion = outcome?.[0]?.heading.location.line ?? 1;
  const header = visibleLines.slice(0, firstQuestion - 1).join("\n");
  const identities = [...visible.matchAll(/^(?:- )?UC ID:.*$/gmu)];
  const state = result.stateDeclarations[0];
  const validState =
    result.stateDeclarations.length === 1 &&
    state !== undefined &&
    state.location.line < firstQuestion &&
    /^- 状態: /mu.test(header) &&
    (mode === "template"
      ? state.text === `状態: （${definitionStates.join("／")}）`
      : result.decisionState !== null);
  const unknownLines = (unknown[0]?.body.text ?? "").split("\n");
  const unknownFields = ["現在判定", "確認事項", "判断者", "未確認時の影響"];
  const headings = [...visible.matchAll(/^ {0,3}##(?:[ \t]+([^\n]*)|$)/gmu)]
    .map((match) => match[1]?.trimEnd())
    .filter((heading) => heading !== "Checklist");
  /** @responsibility 見出しだけの節を本文として認めない。 @trace ARCH-000008 */
  const hasText = (section: DocumentSection | undefined) =>
    (section?.body.text ?? "")
      .split("\n")
      .some((line) => /^(?!\s*(?:#|<a\b))\s*\S/u.test(line));
  const hasUnknownFields = unknownFields.every((key) => {
    const label = `- ${key}:`;
    const fields = unknownLines.filter((line) => line.startsWith(label));
    return fields.length === 1 && !!fields[0]?.slice(label.length).trim();
  });
  const hasReturnCondition = unknownLines.some((line) =>
    /^- (?:戻り条件|Discoveryへ戻す条件|UX分析へ戻す条件):\s*\S/u.test(line),
  );
  const hasSourceAnalysis =
    declarations.length === 1 &&
    state !== undefined &&
    visibleLines[state.location.line - 2] === identities[0]?.[0] &&
    visibleLines
      .slice(0, state.location.line - 2)
      .includes("成果物種別: UC定義") &&
    visibleLines[state.location.line] === declaration &&
    declaration.startsWith(sourceLabel) &&
    sourceRequirementIds.length === links.length &&
    new Set(sourceRequirementIds).size === links.length;
  if (
    identities.length !== 1 ||
    identities[0]?.[0].trimEnd() !== `- UC ID: \`${uxId}\`` ||
    !validState ||
    underlinedHeadings.size > 0 ||
    headings.length !== uxDefinitionQuestions.length ||
    uxDefinitionQuestions.some(
      (heading, index) => heading !== headings[index],
    ) ||
    ![outcome, flow, boundary].every((sections) => hasText(sections?.[0])) ||
    ![verification, unknown].every(isInAssessment) ||
    /^ {0,3}###[ \t]+関係(?:[ \t]+#+)?[ \t]*$/mu.test(visible) ||
    !hasText(verification[0]) ||
    !hasSourceAnalysis ||
    !hasUnknownFields ||
    !hasReturnCondition
  )
    issues.push({
      kind: "artifact.ux.definition-contract-invalid",
      targetIdentity: uxId,
      location: { path: source.path },
      reason: "definition-contract-invalid",
      details: {},
    });
  const definitionChecklistError = base.checklistContract.failure;
  if (
    visible.includes("### 要求固有の後続義務") ||
    visible.includes("UXからArchitectureまたは検証への直接Handoff") ||
    !result.handoffContract.valid
  )
    issues.push({
      kind: "artifact.ux.definition-handoff-invalid",
      targetIdentity: uxId,
      location: { path: source.path },
      reason: "definition-handoff-invalid",
      details: {},
    });
  if (definitionChecklistError)
    issues.push({
      kind: "artifact.ux.definition-checklist-invalid",
      targetIdentity: uxId,
      location: { path: source.path },
      reason: "definition-checklist-invalid",
      details: { checklistFailure: definitionChecklistError },
    });
  return {
    status: issues.length ? "partial" : "complete",
    result,
    issues,
  };
}

const uxDefinitionQuestions = [
  "誰が、どんな結果を得るか",
  "どう進み、何ができれば成立か",
  "何を見分け、誰が決めるか",
  "どう確かめ、何を下流へ渡すか",
] as const;

/**
 * UX分析の既読本文を検査し関係を解析する。
 * @responsibility 構造・引渡し・Checklist・統合関係・責任表・Blueprint処置を所有する。
 * @trace ARCH-000008
 * @input source: 生本文と位置。requirementId: 期待REQ ID。options: 方式と参照組立て用Root文字列。
 * @returns 内容・関係をresult、既存順の局所診断をissuesへ分離したOutcome。
 * @precondition 呼出し元が本文を取得している。正式入力観測・台帳登録数はSemanticで比較する。
 * @postcondition 本文不正でも関係抽出と後続検査を継続する。
 * @effect N/A: 既読本文と局所集合だけを扱う同期処理。
 * @failure 解析例外を伝播し不足情報を補完しない。
 * @invariant 条件とUCの対応は定義先だけから取得する。経路の比較から対応を追加しない。
 * @boundary N/A: 同一Process内のUX本文検査。
 * @security Path安全性・認可・品質全体の成立を発行しない。
 * @concurrency N/A: 共有可変状態を持たない。
 */
export function parseUxAnalysis(
  source: ArtifactSource,
  requirementId: string,
  options: Readonly<{
    mode?: "template" | "evaluated";
    referenceRoot?: string;
  }> = {},
): ParseResult<UxAnalysisModel> & Readonly<{ result: UxAnalysisModel }> {
  const captured = { path: source.path, content: source.content };
  const visible = omitMarkdownCommentsAndFencedCode(captured.content);
  const mode = options.mode ?? "evaluated";
  const base = captureUxDocument(captured, { kind: "analysis", mode });
  const visibleSource = { path: source.path, content: visible };
  const questions = uxAnalysisQuestions.map((heading) =>
    captureDocumentSections(visibleSource, heading),
  );
  const remaining = captureDocumentSections(visibleSource, "残っていること");
  const formalInput = captureUxFormalInput(captured.content, requirementId);
  const context = questions[0]?.[0]?.body.text ?? "";
  const integration = questions[3]?.[0]?.body.text ?? "";
  const contextLinks = context
    .split("\n")
    .filter((line) => line.startsWith("- ドメイン理解:"));
  const conditionIds = new Set<string>();
  let invalidConditions = false;
  for (const section of questions) {
    for (const line of (section[0]?.body.text ?? "").split("\n")) {
      if (!line.startsWith("- 要求の条件:")) continue;
      for (const token of line.slice("- 要求の条件:".length).split("、")) {
        const match = /^K([0-9]{3})(?:〜K([0-9]{3}))?$/u.exec(token.trim());
        const first = Number(match?.[1]);
        const last = Number(match?.[2] ?? match?.[1]);
        if (!match || first < 1 || first > last) {
          invalidConditions = true;
          continue;
        }
        for (let id = first; id <= last; id++)
          conditionIds.add(`K${String(id).padStart(3, "0")}`);
      }
    }
  }

  const issues: DocumentIssue[] = [];
  const addIssue = (reason: string) =>
    issues.push({
      kind: `artifact.ux.${reason}`,
      targetIdentity: requirementId,
      location: { path: source.path },
      reason,
      details: {},
    });
  const bodyLines = omitMarkdownCommentsOutsideFencedCode(
    captured.content,
  ).split(/\r?\n/u);
  const visibleLines = visible.split("\n");
  const hasBody = (section: DocumentSection | undefined) => {
    if (!section) return false;
    const first = section.heading.location.line;
    const next = visibleLines.findIndex(
      (line, index) => index >= first && line.startsWith("## "),
    );
    return bodyLines
      .slice(first, next === -1 ? undefined : next)
      .some(
        (line) =>
          line.trim() &&
          !/^\s*(?:#{1,6}(?:\s|$)|\x60{3,}|~{3,}|<a |-(?:\s+)(?:ドメイン理解|要求の条件|利用の流れの統合先):)/u.test(
            line,
          ),
      );
  };
  if (
    !/^成果物種別: UX分析$/mu.test(visible) ||
    stateFields(visible).length > 0 ||
    !formalInput.expectedLinkMatches ||
    formalInput.headers.length !== 1 ||
    !uxHasHeadings(
      visible,
      [...uxAnalysisQuestions, "残っていること"],
      "補足分析",
    ) ||
    questions.some((section) => !hasBody(section[0])) ||
    !hasBody(remaining[0]) ||
    invalidConditions ||
    contextLinks.some(
      (line) =>
        !/^- ドメイン理解: \[[^\]]+\]\(\.\.\/\.\.\/\.\.\/01_Discovery\/02_Domain_Understanding\.md#[^\s)]+\)$/u.test(
          line,
        ),
    )
  )
    addIssue("analysis-contract-invalid");

  const requirementRelations = new Set<string>();
  const outcomeLines = integration
    .split("\n")
    .filter((line) => line.startsWith("- 定義先:"));
  let invalidOutcomes = outcomeLines.length === 0;
  const assigned = new Set<string>();
  const outcomeConditions = new Map<string, ReadonlySet<string>>();
  for (const line of outcomeLines) {
    const keys = / — \S.*（(K\d{3}(?:・K\d{3})*)）$/u
      .exec(line)?.[1]
      ?.split("・");
    if (!keys || new Set(keys).size !== keys.length) invalidOutcomes = true;
    for (const key of keys ?? []) {
      if (!conditionIds.has(key)) invalidOutcomes = true;
      assigned.add(key);
    }
    const match =
      /^- 定義先: \x60(?:(?:New|Same) → (UC-[0-9]{6})|保留|Not Applicable)\x60 — \S.*$/u.exec(
        line,
      );
    if (!match) {
      invalidOutcomes = true;
      continue;
    }
    if (match[1]) {
      const key = `${requirementId}|${match[1]}`;
      if (requirementRelations.has(key)) invalidOutcomes = true;
      else {
        requirementRelations.add(key);
        outcomeConditions.set(match[1], new Set(keys));
      }
    }
  }
  // 経路を比べる操作には、その成果に関わる条件の一部だけが効くことがある。
  let nextComparisonRow = -1;
  for (const { cells, location } of questions[2]?.[0]?.tableRows ?? []) {
    const basis = cells[0] ?? "";
    if (basis === "REQ-ID／条件" && cells[3] === "候補経路・方式") {
      nextComparisonRow = location.line + 2;
      continue;
    }
    if (location.line === nextComparisonRow) nextComparisonRow++;
    else if (cells.length !== 7 || !/^REQ-\d/u.test(basis)) continue;
    if (mode === "template") continue;
    const destination = cells[6] ?? "";
    const uc =
      /^\[(UC-\d{6})\]\(\.\.\/\.\.\/Definitions\/\1\/uc_definition\.md\)$/u.exec(
        destination,
      )?.[1] ?? /^UC-\d{6}$/u.exec(destination)?.[0];
    const conditions = uc ? outcomeConditions.get(uc) : conditionIds;
    const evidence = /^(REQ-\d{6})\/(K\d{3}(?:・K\d{3})*)$/u.exec(basis);
    const keys = evidence?.[2]?.split("・") ?? [];
    if (
      cells.length !== 7 ||
      evidence?.[1] !== requirementId ||
      new Set(keys).size !== keys.length ||
      (!uc &&
        (destination.includes("UC-") ||
          !/(?:未決|保留|非該当|Not Applicable)/u.test(destination))) ||
      keys.some((key) => !conditions?.has(key))
    )
      invalidOutcomes = true;
  }
  const journeyRelations = new Set<string>();
  let invalidJourneyLink = false;
  const journeyLines = integration
    .split("\n")
    .filter((line) => line.startsWith("- 利用の流れの統合先:"));
  for (const line of journeyLines) {
    let rest = line.slice("- 利用の流れの統合先:".length).trim();
    for (;;) {
      const match =
        /^\[(UX-(?:\d{6}|XXXXXX))：[^\]]+\]\(\.\.\/\.\.\/Definitions\/\1\/ux_definition\.md\)/u.exec(
          rest,
        );
      if (
        !match?.[1] ||
        (options.mode !== "template" && match[1] === "UX-XXXXXX") ||
        journeyRelations.has(`${requirementId}|${match[1]}`)
      ) {
        invalidJourneyLink = true;
        break;
      }
      journeyRelations.add(`${requirementId}|${match[1]}`);
      rest = rest.slice(match[0].length).trim();
      if (!rest) break;
      if (!rest.startsWith("、")) {
        invalidJourneyLink = true;
        break;
      }
      rest = rest.slice(1).trimStart();
    }
  }
  if (
    invalidOutcomes ||
    assigned.size !== conditionIds.size ||
    invalidJourneyLink ||
    journeyLines.length > 1 ||
    (journeyLines.length === 1 && journeyRelations.size === 0) ||
    (requirementRelations.size > 0 && journeyRelations.size === 0)
  )
    addIssue("analysis-relation-invalid");
  issues.push(...uxChecklistIssues(base, requirementId));
  return {
    status: issues.length ? "partial" : "complete",
    result: {
      ...base,
      expectedIdentity: requirementId,
      formalInputTargets: parseUxFormalInputTargets(
        captured.content,
        options.referenceRoot ?? "",
      ),
      formalInput,
      conditionIds,
      usersAndSituations: questions[0] ?? [],
      needs: questions[1] ?? [],
      choice: questions[2] ?? [],
      integration: questions[3] ?? [],
      remaining,
      requirementRelations,
      journeyRelations,
    },
    issues,
  };
}

const uxAnalysisQuestions = [
  "誰が、どんな場面で利用するか",
  "それぞれの場面で何が必要か",
  "どんな体験を選ぶか",
  "利用者が得る成果と定義先",
] as const;

/** @responsibility 可視H2を本文の順に照合する。 @trace ARCH-000008 */
function uxHasHeadings(
  visible: string,
  required: readonly string[],
  optional?: string,
): boolean {
  const headings = [...visible.matchAll(/^## ([^\n]+)$/gmu)].map((match) =>
    match[1]?.trimEnd(),
  );
  const expected = [
    ...required,
    ...(optional && headings.includes(optional) ? [optional] : []),
    "Checklist",
  ];
  return (
    headings.length === expected.length &&
    expected.every((name, index) => headings[index] === name)
  );
}

/**
 * ドメイン理解の構造とChecklistを確認する。
 * @responsibility 共通のAs-Isを個別分析や正式引渡しと区別する。
 * @trace ARCH-000008
 */
export function parseUxDomainUnderstanding(
  source: ArtifactSource,
  options: Readonly<{ mode?: "template" | "evaluated" }> = {},
): ParseResult<UxDocument> & Readonly<{ result: UxDocument }> {
  const result = captureUxDocument(source, {
    kind: "domain_understanding",
    mode: options.mode ?? "evaluated",
  });
  const visible = omitMarkdownCommentsAndFencedCode(result.source.content);
  const issues = [...uxChecklistIssues(result)];
  const required = [
    "対象となる世界",
    "ドメイン全体像",
    "関係者と役割",
    "領域ごとの概念と関係",
    "根拠と未確認事項",
  ];
  const bodySource = {
    path: result.source.path,
    content: omitMarkdownCommentsOutsideFencedCode(result.source.content),
  };
  if (
    !/^# [^\n]+\n\n承認者: \S[^\n]*\n工程規則: (?:\[[^\]\n]+\]\(\.\.\/21_Discovery\.md#domain-understanding\)|\x6000_CRDD\/21_Discovery\.md#domain-understanding\x60)(?:\n|$)/u.test(
      visible,
    ) ||
    !uxHasHeadings(visible, required) ||
    (options.mode !== "template" &&
      required.some(
        (heading) =>
          !captureDocumentSections(bodySource, heading)[0]
            ?.body.text.split(/\r?\n/u)
            .some(
              (line) =>
                Boolean(line.trim()) &&
                !/^\s*(?:\x60{3,}|~{3,}|<a |#{1,6}\s)/u.test(line),
            ),
      ))
  )
    issues.push({
      kind: "artifact.ux.domain-understanding-contract-invalid",
      targetIdentity: source.path,
      location: { path: source.path },
      reason: "domain-understanding-contract-invalid",
      details: {},
    });
  return { status: issues.length ? "partial" : "complete", result, issues };
}

/**
 * 見出し順と、その節の可視表だけを照合する。リンクは装飾除去前の行で読む。
 * @trace ARCH-000008
 */
function journeySections(source: ArtifactSource, titles: readonly string[]) {
  const content = omitMarkdownCommentsAndFencedCode(source.content);
  const lines = content.split(/\r?\n/u);
  const headings = lines.filter((line) => /^ {0,3}##(?:\s|$)/u.test(line));
  const invalid = new Set<string>();
  if (
    headings.length !== titles.length ||
    titles.some((title, i) => headings[i]?.trimEnd() !== `## ${title}`)
  )
    invalid.add("見出し順");
  const sections = titles.map(
    (title) => captureDocumentSections({ ...source, content }, title)[0],
  );
  function table(index: number, columns: readonly string[]) {
    const section = sections[index];
    const rows = section ? readTableBody(content, section, columns) : [];
    if (
      !section ||
      !rows.length ||
      rows.length + 2 !== section.tableRows.length ||
      rows.some(({ cells }) =>
        cells.some((cell) =>
          /^(?:\s|[-*_:]|<a\s+(?:id|name)=(?:"[^"]+"|'[^']+')\s*>\s*<\/a>|<br\s*\/?>)*$/iu.test(
            cell,
          ),
        ),
      )
    )
      invalid.add(titles[index] ?? "表");
    return rows.map(({ location }) =>
      (lines[location.line - 1] ?? "")
        .trim()
        .replace(/^\||\|$/gu, "")
        .split("|")
        .map((cell) => cell.trim()),
    );
  }
  const { fences } = parseMarkdownFences(
    omitMarkdownCommentsOutsideFencedCode(source.content).split(/\r?\n/u),
  );
  function diagrams(index: number) {
    return fences.filter(
      (fence) =>
        fence.closed &&
        fence.end !== null &&
        fence.start + 1 >
          (sections[index]?.heading.location.line ?? Infinity) &&
        fence.end + 1 < (sections[index + 1]?.heading.location.line ?? 0) &&
        fence.contents.some((line) => line.text.trim()),
    );
  }
  return { content, sections, invalid, table, diagrams };
}

/**
 * 体験マップの索引と共通品質を解析する。個別の段階や分岐は各定義が所有する。
 * @trace ARCH-000008
 */
export function parseUxJourneyMap(
  source: ArtifactSource,
  options: Readonly<{ mode?: "template" | "evaluated" }> = {},
): ParseResult<UxJourneyMap> & Readonly<{ result: UxJourneyMap }> {
  const base = captureUxDocument(source, {
    kind: "journey_map",
    mode: options.mode ?? "evaluated",
  });
  const { content, invalid, table, diagrams } = journeySections(source, [
    "製品全体の体験構造",
    "利用者像ごとの主な体験",
    "利用チャネルの全体像",
    "共通して守る体験品質",
    "体験品質が両立しない場合の優先判断",
    "Checklist",
  ]);
  const diagramJourneyIds = diagrams(0)
    .filter((fence) => fence.language === "text")
    .flatMap((fence) =>
      fence.contents.flatMap(
        ({ text }) => text.match(/\bUX-(?:\d{6}|XXXXXX)\b/gu) ?? [],
      ),
    );
  if (!diagramJourneyIds.length) invalid.add("製品全体の体験構造");
  const links = (cell: string | undefined) =>
    (cell ?? "")
      .split(/<br\s*\/?>/u)
      .map(
        (link) =>
          /^\[(UX-(?:\d{6}|XXXXXX))：[^\]]+\]\(Definitions\/\1\/ux_definition\.md\)$/u.exec(
            link.trim(),
          )?.[1] ?? "",
      );
  const personaIndex = table(1, ["利用者像", "目的別の流れ"]).map(
    ([persona, flows]) => ({
      personaId:
        /^\[[^\]]+\]\(02_Personas\.md#(persona-[a-z0-9-]+)\)$/u.exec(
          persona ?? "",
        )?.[1] ?? "",
      journeyIds: links(flows),
    }),
  );
  const channelIndex = table(2, [
    "利用チャネル",
    "主な用途",
    "該当Journey",
    "根拠となるUC定義",
  ]).flatMap(([channel, use, flows, outcomes], _, rows) => {
    if (channel === "該当なし") {
      if (rows.length !== 1 || use === "—" || flows !== "—" || outcomes !== "—")
        invalid.add("利用チャネルの全体像");
      return [];
    }
    return [
      {
        journeyIds: links(flows),
        outcomeIds: (outcomes ?? "")
          .split(/<br\s*\/?>/u)
          .map(
            (link) =>
              /^\[(UC-(?:\d{6}|XXXXXX))：[^\]]+\]\(Definitions\/\1\/uc_definition\.md\)$/u.exec(
                link.trim(),
              )?.[1] ?? "",
          ),
      },
    ];
  });
  if (personaIndex.some((row) => !row.personaId || row.journeyIds.includes("")))
    invalid.add("利用者像ごとの主な体験");
  if (
    channelIndex.some(
      (row) => row.journeyIds.includes("") || row.outcomeIds.includes(""),
    )
  )
    invalid.add("利用チャネルの全体像");
  table(3, ["品質", "利用者にとっての目安", "反例"]);
  table(4, ["迷う場面", "何を優先するか"]);
  const result: UxJourneyMap = {
    ...base,
    personaIndex,
    diagramJourneyIds,
    channelIndex,
  };
  const issues = uxChecklistIssues(result);
  if (invalid.size)
    issues.push({
      kind: "artifact.ux.quality-expectations-structure-invalid",
      targetIdentity: source.path,
      location: { path: source.path },
      reason: "quality-expectations-structure-invalid",
      details: { invalidSections: [...invalid].join(", ") },
    });
  if (
    ["- Architectureは", "- Verificationは"].some((part) =>
      content.includes(part),
    )
  )
    issues.push({
      kind: "artifact.ux.map-handoff-invalid",
      targetIdentity: source.path,
      location: { path: source.path },
      reason: "map-handoff-invalid",
      details: {},
    });
  return { status: issues.length ? "partial" : "complete", result, issues };
}

/**
 * 個別の流れについて、図と対応表の段階、利用者・分岐先を同一本文から取り出す。
 * @responsibility 段階を文書内で照合し、他の定義への接続は集合検査に残す。
 * @trace ARCH-000008
 * @input source: 可読本文。identity: 親ディレクトリのID。options: ひな型か実文書か。
 * @returns 不備を含む場合も本文と読み取れた段階を保持した結果。
 * @effect N/A: 取得済み文字列のみを照合する。
 */
export function parseUxJourneyDefinition(
  source: ArtifactSource,
  identity: string,
  options: Readonly<{ mode?: "template" | "evaluated" }> = {},
): ParseResult<UxJourneyDefinition> &
  Readonly<{ result: UxJourneyDefinition }> {
  const base = captureUxDocument(source, {
    kind: "journey_definition",
    mode: options.mode ?? "evaluated",
  });
  const { content, sections, invalid, table, diagrams } = journeySections(
    source,
    [
      "誰が、何のために利用するか",
      "どのように進むか",
      "どこで分岐・中断・復帰するか",
      "この体験で特に守ること",
      "Checklist",
    ],
  );
  const template = options.mode === "template";
  const head = content.split(/^## /mu)[0] ?? "";
  const title = /^# (UX-(?:\d{6}|XXXXXX)) (\S.*)$/mu.exec(head);
  const decisionState = parseDecisionState(content, definitionStates);
  const header = head
    .split(/\r?\n/u)
    .map((line) => line.trimEnd())
    .filter((line) => line && line !== "---");
  if (
    !title ||
    title[1] !== identity ||
    identity === "UX-000000" ||
    !(template ? identity === "UX-XXXXXX" : /^UX-\d{6}$/u.test(identity)) ||
    header.length !== 4 ||
    header[0] !== title[0] ||
    header[1] !== "成果物種別: UX定義" ||
    header[2] !== `- UX ID: \`${identity}\`` ||
    header[3] !== `- 状態: ${decisionState}` ||
    (content.match(/^(?:- )?UX ID[:：]/gmu) ?? []).length !== 1 ||
    !decisionState
  )
    invalid.add("ヘッダー");
  const introduction = sections[0]?.body.text ?? "";
  const channel = /^主な利用チャネル：(.+)$/mu.exec(introduction)?.[1]?.trim();
  const mainChannel = !channel
    ? null
    : channel === "限定なし"
      ? "unrestricted"
      : /^\[未決：[^\]]+\]\(\.\.\/UC-\d{6}\/uc_definition\.md#未確認事項と戻り条件\)$/u.test(
            channel,
          )
        ? "undecided"
        : "specific";
  const personaIds = (/^主な利用者：(.+)$/mu.exec(introduction)?.[1] ?? "")
    .split("、")
    .map(
      (link) =>
        /^\[[^\]]+\]\(\.\.\/\.\.\/02_Personas\.md#(persona-[a-z0-9-]+)\)$/u.exec(
          link.trim(),
        )?.[1] ?? "",
    );
  if (
    personaIds.includes("") ||
    /^開始条件：/mu.test(introduction) ||
    ["主な利用者：", "主な利用チャネル：", "終了条件："].some(
      (label) =>
        introduction
          .split(/\r?\n/u)
          .filter(
            (line) => line.startsWith(label) && line.slice(label.length).trim(),
          ).length !== 1,
    )
  )
    invalid.add("利用条件");
  const steps = table(1, ["段階", "利用者成果"]).map(([anchor, outcomes]) => {
    const id =
      /^<a id="(k\d{3})"><\/a>K\d{3}$/u
        .exec(anchor ?? "")?.[1]
        ?.toUpperCase() ?? "";
    if (!id || id === "K000" || !anchor?.endsWith(id)) invalid.add("段階");
    const definitionIds =
      outcomes === "—"
        ? []
        : (outcomes ?? "")
            .split(/<br\s*\/?>/u)
            .map(
              (link) =>
                /^\[(UC-(?:\d{6}|XXXXXX))：[^\]]+\]\(\.\.\/\1\/uc_definition\.md\)$/u.exec(
                  link.trim(),
                )?.[1] ?? "",
            );
    if (
      definitionIds.some(
        (value) => !value || (!template && value === "UC-XXXXXX"),
      ) ||
      new Set(definitionIds).size !== definitionIds.length
    )
      invalid.add("利用者成果");
    return { id, definitionIds };
  });
  const ids = new Set(steps.map((step) => step.id));
  const starts = table(0, ["利用場面", "開始段階"]).map(
    ([situation = "", stepId = ""]) => ({ situation, stepId }),
  );
  if (starts.some(({ stepId }) => !stepId || !ids.has(stepId)))
    invalid.add("開始段階");
  const flow = diagrams(1).filter((fence) => fence.language === "text");
  const diagramIds = flow.flatMap((fence) =>
    fence.contents.flatMap(({ text }) => {
      const step = /^[\s│├─└]*(K\d{3})\s+\S/u.exec(text)?.[1];
      if ((text.match(/\bK\d{3}\b/gu)?.length ?? 0) !== (step ? 1 : 0))
        invalid.add("段階の位置");
      return step ? [step] : [];
    }),
  );
  if (
    diagramIds[0] !== "K001" ||
    flow.some(
      (fence) =>
        (fence.end ?? Infinity) + 1 >=
        (sections[1]?.tableRows[0]?.location.line ?? 0),
    )
  )
    invalid.add("図と段階表の順序");
  if (
    !steps.some((step) => step.definitionIds.length) ||
    ids.size !== steps.length ||
    !ids.size ||
    diagramIds.length !== steps.length ||
    new Set(diagramIds).size !== ids.size ||
    diagramIds.some((id) => !ids.has(id))
  )
    invalid.add("図と段階の対応");
  const branches = sections[2]?.body.text ?? "";
  const visibleBranches = maskMarkdownInlineCode(branches);
  const destinations: Array<UxJourneyDefinition["destinations"][number]> = [];
  const local = branches.replace(
    /(?<![!\\])\[(UX-\d{6})\/(K\d{3})\]\(\.\.\/\1\/ux_definition\.md#(k\d{3})\)/gu,
    (
      link,
      journeyId: string,
      stepId: string,
      anchor: string,
      offset: number,
    ) => {
      if (visibleBranches[offset] !== "[" || stepId.toLowerCase() !== anchor)
        return link;
      const line = visibleBranches.slice(
        branches.lastIndexOf("\n", offset) + 1,
        offset,
      );
      const from = /^- (K\d{3})[\s：]/u.exec(line)?.[1];
      if (!from || !ids.has(from)) {
        invalid.add("分岐元");
        return link;
      }
      destinations.push({ from, journeyId, stepId });
      return "";
    },
  );
  if (
    !/^- \S/mu.test(branches) ||
    /UX-\d{6}\/K/u.test(local) ||
    [...local.matchAll(/\bK\d{3}\b/gu)].some(([id]) => !ids.has(id))
  )
    invalid.add("分岐先");
  if (!/^- \S/mu.test(sections[3]?.body.text ?? "")) invalid.add("固有の品質");
  const result: UxJourneyDefinition = {
    ...base,
    expectedIdentity: identity,
    title: title?.[2] ?? "",
    decisionState,
    personaIds,
    mainChannel,
    starts,
    steps,
    destinations,
  };
  const issues = uxChecklistIssues(result, identity);
  if (invalid.size)
    issues.push({
      kind: "artifact.ux.journey-definition-invalid",
      targetIdentity: identity,
      location: { path: source.path },
      reason: "journey-definition-invalid",
      details: { invalidSections: [...invalid].join(", ") },
    });
  return { status: issues.length ? "partial" : "complete", result, issues };
}
/**
 * UXPersonas文書を内容・出典と局所診断へ解析する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace ARCH-000008
 */
export function parseUxPersonas(
  source: ArtifactSource,
  options: Readonly<{ mode?: "template" | "evaluated" }> = {},
): ParseResult<UxPersonas> & Readonly<{ result: UxPersonas }> {
  const captured = { path: source.path, content: source.content };
  const base = captureUxDocument(captured, {
    kind: "personas",
    mode: options.mode === undefined ? "evaluated" : options.mode,
  });
  const visible = omitMarkdownCommentsAndFencedCode(source.content);
  const lines = visible.split("\n");
  const sections = captureDocumentSections(
    { path: source.path, content: visible },
    "製品全体の想定利用者",
  );
  const result: UxPersonas = {
    ...base,
    personaIds:
      sections.length === 1 && sections[0]
        ? readTableBody(visible, sections[0], [
            "利用者像（立場・役職）",
            "説明",
          ]).map(
            ({ location }) =>
              /^ {0,3}\|[ \t]*<a id="(persona-[a-z0-9-]+)"><\/a>/u.exec(
                lines[location.line - 1] ?? "",
              )?.[1] ?? "",
          )
        : [],
    projection: captureUxProjection(base, "## 3. UC成果との対応"),
    sections: [
      "製品全体の想定利用者",
      "想定利用者の関係図",
      "想定利用者一覧",
      "想定利用者ごとの物語",
      "未確認事項",
    ].flatMap((heading) => captureDocumentSections(captured, heading)),
  };
  const issues = uxChecklistIssues(result);
  return { status: issues.length ? "partial" : "complete", result, issues };
}
/**
 * UXServiceBlueprint文書を内容・出典と局所診断へ解析する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace ARCH-000008
 */
export function parseUxServiceBlueprint(
  source: ArtifactSource,
  options: Readonly<{ mode?: "template" | "evaluated" }> = {},
): ParseResult<UxServiceBlueprint> & Readonly<{ result: UxServiceBlueprint }> {
  const captured = { path: source.path, content: source.content };
  const base = captureUxDocument(captured, {
    kind: "service_blueprint",
    mode: options.mode === undefined ? "evaluated" : options.mode,
  });
  const result: UxServiceBlueprint = {
    ...base,
    projection: captureUxProjection(base, "## 3. UC成果への適用"),
    sections: [
      "製品全体のサービス提供の流れ",
      "区間と責任境界",
      "対象外・未確認事項",
    ].flatMap((heading) => captureDocumentSections(captured, heading)),
  };
  const issues = uxChecklistIssues(result);
  return { status: issues.length ? "partial" : "complete", result, issues };
}
/**
 * UXQualityExpectations文書を内容・出典と局所診断へ解析する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace ARCH-000008
 */
export function parseUxQualityExpectations(
  source: ArtifactSource,
  options: Readonly<{ mode?: "template" | "evaluated" }> = {},
): ParseResult<UxQualityExpectations> &
  Readonly<{ result: UxQualityExpectations }> {
  const captured = { path: source.path, content: source.content };
  const base = captureUxDocument(captured, {
    kind: "quality_expectations",
    mode: options.mode === undefined ? "evaluated" : options.mode,
  });
  const visible = {
    path: captured.path,
    content: omitMarkdownCommentsAndFencedCode(captured.content),
  };
  const result: UxQualityExpectations = {
    ...base,
    projection: captureUxProjection(base, "## 3. UC成果との対応"),
    sections: [
      ...[
        "共通して守る品質",
        "両立が難しい点と優先順位",
        "Quality Analysis / UXへの接続",
      ].flatMap((heading) => captureDocumentSections(visible, heading)),
      ...[
        "品質期待の全体像",
        "品質期待台帳",
        "競合・優先順位・未確認事項",
      ].flatMap((heading) => captureDocumentSections(captured, heading)),
    ],
    forbiddenDownstream: ["- Architectureは", "- Verificationは"].some((part) =>
      visible.content.includes(part),
    ),
  };
  const issues = uxChecklistIssues(result);
  return { status: issues.length ? "partial" : "complete", result, issues };
}
