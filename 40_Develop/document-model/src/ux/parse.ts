/**
 * Uxの文書別完成Parseを提供する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace ARCH-000008
 */
import {
  captureMarkdownExplicitAnchors,
  captureMarkdownHeadingAnchors,
  omitMarkdownFencedCode,
  parseMarkdownAnchors,
} from "../artifact/anchors.ts";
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
import { parseDiagramDisposition } from "../artifact/phase-diagrams.ts";
import type {
  ArtifactSource,
  DocumentIssue,
  DocumentSection,
  DocumentText,
  ParseResult,
} from "../artifact/types.ts";
import { parseUxHandoff, parseUxHandoffDiagram } from "./handoff.ts";
import { parseUxFormalInputTargets } from "./inputs.ts";
import type {
  UxAnalysisModel,
  UxChecklistRequest,
  UxDefinitionModel,
  UxDocument,
  UxExperienceMap,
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
    ...projection.matchAll(/^\| \[(UX-[0-9]{6})\]\(/gmu),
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
 * @invariant UX台帳の四列表では要求ID列だけを読む。台帳節のない入口では従来の行認識とSet化を維持する。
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
      /^\| `(UX-[0-9]{6})`\s+[^|]+\|/u,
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
    "UX台帳",
  );
  const registerStates = new Map<number, string>();
  const registerIds = new Map<number, string>();
  const registerRequirements = new Map<number, string>();
  if (registers.length === 1 && registers[0]) {
    for (const { cells, location } of readTableBody(markdown, registers[0], [
      "UX ID",
      "タイトル",
      "状態",
      "要求ID",
    ])) {
      const id = registerIdentity(cells[0], "UX");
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
      : text.match(/^\| (?:`|\[)(?<id>UX-[0-9]{6})/u)?.groups?.id;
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
  const result: UxIndexModel = {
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
  return { status: issues.length ? "partial" : "complete", result, issues };
}

/**
 * 既読UX定義の構造・引渡し・Checklistを検査する。
 * @responsibility UX定義本文の三種類の違反を既存順の中立Issueへ変換する。
 * @trace ARCH-000008
 * @input source: 取得済み生本文と位置。uxId: 列挙元の期待UX ID。
 * @returns 内容モデルと、本文構造・直接Handoff・Checklist順の局所診断。
 * @precondition 呼出し元が対象を選択し本文を取得している。
 * @postcondition 本文不正でも後続検査を続行し、Checklist理由を保持する。
 * @effect N/A: 取得済み本文と局所値だけを扱う同期検査。
 * @failure 解析例外を伝播し、不正を成功へ補完しない。
 * @invariant 四問と第四問の子節を可視本文から照合する。採用状態の判定は書式と分ける。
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
  const relations = captureDocumentSections(visibleSource, "関係", 3);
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
    outcome: outcome ?? [],
    flow: flow ?? [],
    boundary: boundary ?? [],
    assessment: assessment ?? [],
    unknown,
    verification,
    handoff,
    relations,
  };
  const issues: DocumentIssue[] = [];
  const firstQuestion = outcome?.[0]?.heading.location.line ?? 1;
  const header = visibleLines.slice(0, firstQuestion - 1).join("\n");
  const identities = [...visible.matchAll(/^(?:- )?UX ID:.*$/gmu)];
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
  const sourceLabel = "- 元の要求分析: ";
  const sourceLines = (relations[0]?.body.text ?? "")
    .split("\n")
    .filter((line) => line.startsWith(sourceLabel));
  const sourceLink =
    mode === "template"
      ? /^\[REQ-XXXXXX\]\(\.\.\/\.\.\/Analysis\/REQ-XXXXXX\/ux_analysis\.md\)$/u
      : /^\[(REQ-[0-9]{6})(?: [^\]\n]+)?\]\(\.\.\/\.\.\/Analysis\/\1\/ux_analysis\.md\)$/u;
  const hasSourceAnalysis =
    sourceLines.length === 1 &&
    sourceLines[0]
      ?.slice(sourceLabel.length)
      .split("、")
      .every((link) => sourceLink.test(link.trim()));
  if (
    identities.length !== 1 ||
    identities[0]?.[0].trimEnd() !== `- UX ID: \`${uxId}\`` ||
    !/^- UX ID:.*$/mu.test(header) ||
    !/^成果物種別: UX定義$/mu.test(header) ||
    !validState ||
    underlinedHeadings.size > 0 ||
    headings.length !== uxDefinitionQuestions.length ||
    uxDefinitionQuestions.some(
      (heading, index) => heading !== headings[index],
    ) ||
    ![outcome, flow, boundary].every((sections) => hasText(sections?.[0])) ||
    ![verification, unknown, relations].every(isInAssessment) ||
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
 * @invariant 生本文・可視Checklist・表列・重複処置・Issue順を変更しない。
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
  for (const line of outcomeLines) {
    const match =
      /^- 定義先: \x60(?:(?:New|Same) → (UX-[0-9]{6})|保留|Not Applicable)\x60 — \S.*$/u.exec(
        line,
      );
    if (!match) {
      invalidOutcomes = true;
      continue;
    }
    if (match[1]) {
      const key = `${requirementId}|${match[1]}`;
      if (requirementRelations.has(key)) invalidOutcomes = true;
      else requirementRelations.add(key);
    }
  }
  const journeyRelations = new Set<string>();
  let mismatchedJourneyAnchor = false;
  const journeyLines = integration
    .split("\n")
    .filter((line) => line.startsWith("- 利用の流れの統合先:"));
  for (const line of journeyLines) {
    let rest = line.slice("- 利用の流れの統合先:".length).trim();
    for (;;) {
      const match =
        /^\[([^\]]+)\]\(\.\.\/\.\.\/03_Experience_Map\.md#([^\s)]+)\)/u.exec(
          rest,
        );
      if (
        !match?.[1] ||
        !parseMarkdownAnchors(`### ${match[1]}`).has(match[2] ?? "")
      ) {
        mismatchedJourneyAnchor = true;
        break;
      }
      journeyRelations.add(`${requirementId}|${match[1]}`);
      rest = rest.slice(match[0].length).trim();
      if (!rest) break;
      if (!rest.startsWith("、")) {
        mismatchedJourneyAnchor = true;
        break;
      }
      rest = rest.slice(1).trimStart();
    }
  }
  if (
    invalidOutcomes ||
    mismatchedJourneyAnchor ||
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
 * 体験マップから利用者像・場面・定義の関係と体験品質の記載不備を取り出す。
 * @responsibility 表と場面ごとの品質欄を照合し、旧書式の利用の流れと要求の関係は分けて返す。
 * @trace ARCH-000008
 * @input source: 取得済みのExperience Map生本文と相対Path。
 * @returns 原文・出典・Journey行とREQ関係集合を持つ内容モデル。
 * @precondition 呼出し元がExperience Mapの本文を取得している。
 * @postcondition 短い行・既知Header・区切り行を除き、既存列から関係を返す。
 * @effect N/A: 文字列と局所集合だけを扱う純粋な同期解析。
 * @failure 文字列操作の例外は伝播する。
 * @invariant 欄位置を維持し、別節・コメント・コード例を正式関係へ加えない。
 * @boundary N/A: 既読本文の解析だけを行う。
 * @security 関係の実在・妥当性や品質成立を発行しない。
 * @concurrency N/A: 共有可変状態を持たない。
 */
export function parseUxExperienceMap(
  source: ArtifactSource,
  options: Readonly<{ mode?: "template" | "evaluated" }> = {},
): ParseResult<UxExperienceMap> & Readonly<{ result: UxExperienceMap }> {
  const captured = { path: source.path, content: source.content };
  const markdown = captured.content;
  const visible = omitMarkdownCommentsAndFencedCode(markdown);
  const visibleLines = visible.split("\n");
  const visibleSource = { path: source.path, content: visible };
  const flowSections = captureDocumentSections(visibleSource, "主な利用の流れ");
  const overviewSections = captureDocumentSections(
    visibleSource,
    "製品全体の利用の流れ",
  );
  const flow = flowSections.length === 1 ? flowSections[0] : undefined;
  const overview =
    overviewSections.length === 1 ? overviewSections[0] : undefined;
  const invalidQuality: string[] = [];
  let previousLine = overview?.heading.location.line ?? Infinity;
  const emptyContent =
    /^(?:\s|[-*_:]|<a\s+(?:id|name)=(?:"[^"]+"|'[^']+')\s*>\s*<\/a>|<br\s*\/?>)*$/iu;
  for (const [title, columns] of [
    ["共通して守る体験品質", ["品質", "利用者にとっての目安", "反例"]],
    ["品質が両立しないときの優先判断", ["迷う場面", "何を優先するか"]],
  ] as const) {
    const [table, duplicate] = captureDocumentSections(visibleSource, title);
    const rows = table ? readTableBody(visible, table, columns) : [];
    if (
      !table ||
      duplicate ||
      table.heading.location.line <= previousLine ||
      table.heading.location.line >= (flow?.heading.location.line ?? 0) ||
      rows.length === 0 ||
      rows.length + 2 !== table.tableRows.length ||
      rows.some(({ cells }) => cells.some((cell) => emptyContent.test(cell)))
    )
      invalidQuality.push(title);
    if (table) previousLine = table.heading.location.line;
  }
  const { fences } = parseMarkdownFences(
    omitMarkdownCommentsOutsideFencedCode(markdown).split(/\r?\n/u),
  );
  const explicitAnchors = captureMarkdownExplicitAnchors(visible);
  const headingAnchors = captureMarkdownHeadingAnchors(visible);
  let inCurrentFlow = false;
  const flowHeadings = headingAnchors.filter(({ level, title }) => {
    if (level <= 2) inCurrentFlow = level === 2 && title === "主な利用の流れ";
    return inCurrentFlow && level === 3;
  });
  const scenes =
    flow === undefined
      ? undefined
      : flowHeadings.map(({ title, anchor }) => {
          const scene = captureDocumentSections(
            { path: source.path, content: flow.body.text },
            title,
            3,
          );
          const body =
            scene.length === 1 &&
            !explicitAnchors.has(anchor) &&
            parseMarkdownAnchors(`### ${title}`).has(anchor)
              ? (scene[0]?.body.text ?? "")
              : "";
          const lines = body.split("\n").map((line) => line.trimEnd());
          const quality = lines.indexOf("- 期待する体験品質");
          const next = lines.findIndex(
            (line) => line === "- 補足" || line === "- 参照先",
          );
          // 場面見出しの直後にある図も含める。本文の開始位置は空行の分だけ先に進み得る。
          const offset = flow.body.location.line - 2;
          const headingIndex = offset + (scene[0]?.heading.location.line ?? 1);
          const qualityIndex =
            offset + (scene[0]?.body.location.line ?? 1) + quality;
          if (
            quality < 0 ||
            lines.lastIndexOf("- 期待する体験品質") !== quality ||
            next <= quality ||
            !lines[quality + 1]?.startsWith("  - ") ||
            emptyContent.test(lines[quality + 1]?.slice(4) ?? "") ||
            !fences.some(
              (fence) =>
                fence.start > headingIndex &&
                fence.end !== null &&
                fence.end < qualityIndex &&
                fence.contents.some((line) => line.text.trim()),
            )
          )
            invalidQuality.push(title);
          const references =
            /^- 参照先\r?\n((?:^ {2}- [^\r\n]+\r?\n?)*)/mu.exec(body)?.[1] ??
            "";
          const personas = /^主な利用者：([^\r\n]+)$/mu.exec(body)?.[1] ?? "";
          return {
            title,
            anchor,
            linkedSceneAnchors: [
              ...references.matchAll(/^ {2}- \[[^\]]+\]\(#([^()\s]+)\)$/gmu),
            ].map((match) => match[1] as string),
            definitionIds: [
              ...references.matchAll(
                /^ {2}- \[(UX-[0-9]{6})：[^\]]+\]\(Definitions\/\1\/ux_definition\.md(?:#[^()\s]+)?\)$/gmu,
              ),
            ].map((match) => match[1] as string),
            personaIds: personas
              .split("、")
              .map(
                (link) =>
                  /^\[[^\]]+\]\(02_Personas\.md#(persona-[a-z0-9-]+)\)$/u.exec(
                    link.trim(),
                  )?.[1] ?? "",
              ),
          };
        });
  const personaIndex =
    overview &&
    readTableBody(visible, overview, ["利用者像", "目的別の流れ"]).map(
      ({ location }) => {
        const [, persona, flows] = (
          visibleLines[location.line - 1] ?? ""
        ).split("|");
        const personaId =
          /^\[[^\]]+\]\(02_Personas\.md#(persona-[a-z0-9-]+)\)$/u.exec(
            persona?.trim() ?? "",
          )?.[1];
        return personaId && flows
          ? {
              personaId,
              sceneAnchors: flows
                .split(/<br\s*\/?>/u)
                .map(
                  (link) =>
                    /^\[[^\]]+\]\(#([^()\s]+)\)$/u.exec(link.trim())?.[1] ?? "",
                ),
            }
          : { personaId: "", sceneAnchors: [] };
      },
    );
  const journeySectionName = "2. 主な利用の流れ";
  const sections = captureDocumentSections(
    { path: source.path, content: visible },
    journeySectionName,
  );
  const section = sections.length === 1 ? sections[0] : undefined;
  const pairs = new Set<string>();
  const entries: Array<{
    journey: string;
    requirementIds: string[];
    cells: string[];
    source: DocumentText;
  }> = [];
  for (const [index, line] of (section?.body.text ?? "")
    .split(/\r?\n/u)
    .entries()) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").map((cell) => cell.trim());
    if (
      cells.length < 7 ||
      cells[1] === "利用の流れ" ||
      cells[1] === "Journey" ||
      /^-+$/u.test(cells[1] as string)
    )
      continue;
    const requirementIds = [
      ...(cells[5] as string).matchAll(/REQ-[0-9]{6}/gu),
    ].map((match) => match[0]);
    entries.push({
      journey: cells[1] as string,
      requirementIds,
      cells,
      source: {
        text: line,
        location: {
          path: captured.path,
          line: (section?.body.location.line ?? 1) + index,
        },
      },
    });
    for (const match of requirementIds) pairs.add(`${match}|${cells[1]}`);
  }
  const base = captureUxDocument(captured, {
    kind: "experience_map",
    mode: options.mode === undefined ? "evaluated" : options.mode,
  });
  const journeyHeadings = new Set<string>();
  let inJourneySection = false;
  for (const { level, title, anchor } of headingAnchors) {
    if (level <= 2)
      inJourneySection = level === 2 && title === journeySectionName;
    if (
      section &&
      inJourneySection &&
      level === 3 &&
      !explicitAnchors.has(anchor) &&
      parseMarkdownAnchors(`### ${title}`).has(anchor)
    )
      journeyHeadings.add(title);
  }
  const result: UxExperienceMap = {
    ...base,
    ...(scenes === undefined ? {} : { scenes }),
    ...(personaIndex === undefined ? {} : { personaIndex }),
    journeyHeadings,
    projection: captureUxProjection(base, "## 3. UX成果との対応"),
    entries,
    requirementRelations: pairs,
  };
  const issues = uxChecklistIssues(result);
  if (!scenes?.length) invalidQuality.push("主な利用の流れ");
  if (invalidQuality.length > 0)
    issues.push({
      kind: "artifact.ux.quality-expectations-structure-invalid",
      targetIdentity: source.path,
      location: { path: source.path },
      reason: "quality-expectations-structure-invalid",
      details: { invalidSections: invalidQuality.join(", ") },
    });
  if (
    ["- Architectureは", "- Verificationは"].some((part) =>
      visible.includes(part),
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
    projection: captureUxProjection(base, "## 3. UX成果との対応"),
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
    projection: captureUxProjection(base, "## 3. UX成果への適用"),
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
    projection: captureUxProjection(base, "## 3. UX成果との対応"),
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
