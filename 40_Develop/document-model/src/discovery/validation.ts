/**
 * Discovery文書の局所条件を検査する。
 * @responsibility 固定Checklist・raw構造・最初の探索参照と診断順を所有する。
 * @trace ARCH-000008
 */
import {
  inspectEvaluatedChecklist,
  inspectTemplateChecklist,
} from "../artifact/checklist.ts";
import { parseArtifact } from "../artifact/parse-markdown.ts";
import type {
  ArtifactModel,
  ArtifactSource,
  DocumentIssue,
  ParseResult,
} from "../artifact/types.ts";
import type {
  DiscoveryAnalysis,
  DiscoveryChecklistRequest,
  DiscoveryDefinition,
  DiscoveryDocument,
  DiscoveryIndex,
} from "./types.ts";

/**
 * Discoveryが所有する三種類の期待項目を選択する。
 * @responsibility 元の項目・順序と受付間の独立性を維持する。
 * @trace ARCH-000008
 * @input kind: 明示された文書種別。
 * @returns 今回の受付が所有する期待項目配列。
 * @precondition Pathから種別を推定しない。
 * @postcondition 固定定義・別受付と配列を共有しない。
 * @effect N/A: 固定値の局所構築のみ。
 * @failure 未知kindを拒否する。
 * @invariant 三種類の項目文言・順序をひな型のChecklistと一致させる。
 * @boundary Discoveryの固定条件選択。
 * @security 期待列から採用判断やAuthorityを発行しない。
 * @concurrency N/A: 共有可変値を持たない。
 */
function discoveryChecklistItems(
  kind: DiscoveryChecklistRequest["kind"],
): string[] {
  const discoveryRootChecklistItemTexts = [
    "探索記録と要求定義を、台帳から一意にたどれる",
    "探索と要求の状態を決めた値で書き、実装・検証・リリースの状態を書いていない",
    "対象範囲の探索と要求を網羅したと、承認者が判断した",
    "AIが人の話から組み立て直した探索について、人に確かめた結果を探索記録または変更記録に残した",
    "要求集合に、抜け、矛盾、組み合わせると実現できないものがなく、品質の観点（品質戦略の品質観点プロファイル。まだなければISO/IEC 25010の特性）で見て、品質上の懸念を要求の成立条件と検証意図に入れた",
    "台帳が、探索記録と要求定義の本文の写しになっていない",
  ];

  const discoveryExplorationChecklistItemTexts = [
    "誰が何に困っているかを、技術の名前を使わずに書いた",
    "確かめた事実と、そこから考えたこと（仮説）を分けた",
    "比べた別案と、選ばなかった理由を書いた",
    "採用・不採用・保留を分けた",
    "採用した方針の弱点、守るもの、対象外を書いた",
    "解くべき問題のうち、採用した要求で解けていない部分を書き、推測で埋めていない",
    "きっかけと本当の問題を図にした",
    "AIが人の話から組み立て直した場合は、人に確かめた結果を探索記録または変更記録に残した",
    "きっかけに、実際に起きた出来事（仮説から始まった場合は何を考えたか）を書いた",
    "本当の問題を、選んだ方針が実際に解いた原因と合わせた",
    "方針と判断の変化に何を変えたかを書き、手順の細部は正本に任せ、要求の手段に対応する細部は残した",
    "後から分かったことを、この困りごとの延長だけにした",
    "過去から組み立て直した部分は、一次資料で時期と中身を確かめ、確かめられないものは推測で埋めず、利用者に聞いて書いた",
    "補足分析へ必須情報を退避していない",
  ];

  const discoveryRequirementChecklistItemTexts = [
    "この文書だけで、何がどう変わればよいか分かり、UXが探索記録を読まずに始められる",
    "元の探索記録へたどれる",
    "画面・実装・技術のやり方を決めていない",
    "状態に応じた判断理由を書いた",
    "成立条件を、うまくいかない場合や境目でも守る条件を含めて、確かめられる形で書いた",
    "成立しないと分かる条件（反証）を書いた",
    "避ける失敗、変えてはならない条件、対象外を書いた",
    "足りない情報を推測で埋めていない",
    "何を確かめれば成立と言えるかを、試験の手順に踏み込まずに書いた",
    "下流工程の結論をDiscoveryへ逆輸入していない",
    "補足分析へ必須情報を退避していない",
  ];
  const items = {
    index: discoveryRootChecklistItemTexts,
    analysis: discoveryExplorationChecklistItemTexts,
    definition: discoveryRequirementChecklistItemTexts,
  };
  if (!Object.hasOwn(items, kind))
    throw new Error("unknown_discovery_checklist_kind");
  return items[kind];
}

/**
 * 固定定義を指定方式の共通構文検査へ接続する。
 * @responsibility 受付ごとに期待列を独立させ、旧失敗理由を保持する。
 * @trace ARCH-000008
 * @input content: 取得済み原文。request: 内部の固定種別と明示方式。
 * @returns 期待列・方式・元の失敗理由。
 * @effect N/A: 同期値処理のみ。
 * @failure 未知種別・方式と解析例外を拒否する。
 */
export function inspectDiscoveryChecklist(
  content: string,
  request: DiscoveryChecklistRequest,
): DiscoveryDocument["checklistContract"] {
  if (request.mode !== "template" && request.mode !== "evaluated")
    throw new Error("unknown_discovery_checklist_mode");
  const expectedItems = discoveryChecklistItems(request.kind);
  const failure =
    request.mode === "template"
      ? inspectTemplateChecklist(content, expectedItems)
      : inspectEvaluatedChecklist(content, expectedItems);
  return { ...request, expectedItems, failure };
}

/**
 * 捕捉済みChecklist不備を文書別の中立診断へ変換する。
 * @responsibility ひな型と正本の診断を区別し、失敗理由を補完しない。
 * @trace ARCH-000008
 * @input document: 捕捉済み文書。targetIdentity: 期待IDまたは文書Path。
 * @returns 不備一件または空列。
 * @effect N/A: 同期値変換。
 * @failure 値操作の例外を伝播する。
 */
function discoveryChecklistIssues(
  document: DiscoveryDocument,
  targetIdentity: string,
): DocumentIssue[] {
  const { failure, kind, mode } = document.checklistContract;
  if (!failure) return [];
  const reason =
    mode === "template"
      ? "template-checklist-invalid"
      : `${kind}-checklist-invalid`;
  return [
    {
      kind: `artifact.discovery.${reason}`,
      reason,
      targetIdentity,
      location: { path: document.source.path },
      details: { checklistFailure: failure },
    },
  ];
}

/**
 * 捕捉済みDiscovery定義の局所不備を返す。
 * @responsibility 通常文書の構造→Checklist順とひな型の限定条件を維持する。
 * @trace ARCH-000008
 * @input result: 文書モデル。
 * @returns 順序付き中立診断。
 * @effect N/A: 同期値検査。
 * @failure 不備を補完せず解析例外を伝播する。
 */
export function validateDiscoveryDefinition(
  result: DiscoveryDefinition,
): readonly DocumentIssue[] {
  const definition = result.source.content;
  const requirementId = result.expectedIdentity;
  const issues: DocumentIssue[] = [];
  const requiredDefinitionSections = [
    "## 対象と利用状況",
    "## 解く問題と望ましい変化",
    "## 判断理由",
    "## 成立条件",
    "## 検証意図",
    "## 関係",
  ];
  const hasPlaceholder =
    /REQ-XXXXXX|EXP-XXXXXX|UC-XXXXXX|TODO|TBD|（要求名）|（探索名）/u.test(
      definition,
    );
  const sourceRelation = result.originReferences[0];
  const hasHandoff =
    result.handoff.length > 0 ||
    /## (?:工程引渡し|UXへの引き渡し)/u.test(definition);
  if (
    result.checklistContract.mode === "evaluated" &&
    (result.decisionState === null ||
      !definition.includes(`要求ID: \`${requirementId}\``) ||
      !definition.includes("成果物種別: Discovery定義") ||
      !definition.includes("## 要求") ||
      requiredDefinitionSections.some(
        (heading) => !definition.includes(heading),
      ) ||
      !/## (?:制約|失敗・リスク・制約)/u.test(definition) ||
      !hasHandoff ||
      hasPlaceholder ||
      !sourceRelation ||
      sourceRelation.identity !== sourceRelation.pathIdentity)
  )
    issues.push({
      kind: "artifact.discovery.definition-contract-invalid",
      targetIdentity: requirementId,
      location: { path: result.source.path },
      reason: "definition-contract-invalid",
      details: {},
    });
  issues.push(...discoveryChecklistIssues(result, requirementId));
  return issues;
}

/**
 * 捕捉済みDiscovery分析の局所不備を返す。
 * @responsibility 通常文書の構造→Checklist順とひな型の限定条件を維持する。
 * @trace ARCH-000008
 * @input result: 文書モデル。
 * @returns 順序付き中立診断。
 * @effect N/A: 同期値検査。
 * @failure 不備を補完せず解析例外を伝播する。
 */
export function validateDiscoveryAnalysis(
  result: DiscoveryAnalysis,
): readonly DocumentIssue[] {
  const analysis = result.source.content;
  const explorationId = result.expectedIdentity;
  const issues: DocumentIssue[] = [];
  if (
    result.checklistContract.mode === "evaluated" &&
    (result.decisionState === null ||
      !analysis.includes("成果物種別: Discovery分析") ||
      !analysis.includes(`探索ID: \`${explorationId}\``))
  )
    issues.push({
      kind: "artifact.discovery.analysis-contract-invalid",
      targetIdentity: explorationId,
      location: { path: result.source.path },
      reason: "analysis-contract-invalid",
      details: {},
    });
  issues.push(...discoveryChecklistIssues(result, explorationId));
  return issues;
}

/**
 * 台帳のChecklist局所不備を返す。
 * @responsibility 採用集合の内容を失わず局所診断を分離する。
 * @trace ARCH-000008
 * @input result: 台帳モデル。
 * @returns 不備一件または空列。
 * @effect N/A: 同期値検査。
 * @failure 不備を成功へ補完しない。
 */
export function validateDiscoveryIndex(
  result: DiscoveryIndex,
): readonly DocumentIssue[] {
  return discoveryChecklistIssues(result, result.source.path);
}

/**
 * 台帳の要求と観測済みの要求定義集合の被覆を照合する。
 * @responsibility 台帳の全要求行（全状態）のID集合と実在ID集合を一つの完成比較として受け付ける。
 * @trace ARCH-000008
 * @input index: 取得済みDiscovery台帳。actualIds: Callerが観測した定義ID集合。
 * @returns 不一致の中立Issue一件、または空列。
 * @precondition 対象選択・File確認・読取りはCallerが完了している。
 * @postcondition 入力を変更せず、部分モデルを補完しない。
 * @effect N/A: 同期的な値比較のみ。
 * @failure 集合の操作例外を伝播する。
 * @invariant 件数差と期待側の包含違反、空集合の扱いを維持する。下流へ渡す採用集合はadoptedRequirementIdsが別に持つ。
 * @boundary Discoveryの意味比較。Filesystem・UX・Semanticへ依存しない。
 * @security 観測済み範囲を全実在・採用許可・品質Passへ昇格しない。
 * @concurrency 共有可変状態を持たない。
 */
export function inspectDiscoveryCoverage(
  index: DiscoveryIndex,
  actualIds: ReadonlySet<string>,
): readonly DocumentIssue[] {
  const expectedIds = new Set(index.entries.map((entry) => entry.identity));
  if (
    expectedIds.size === actualIds.size &&
    [...expectedIds].every((id) => actualIds.has(id))
  )
    return [];
  return [
    {
      kind: "artifact.discovery.definition-coverage-mismatch",
      targetIdentity: index.source.path,
      location: { path: index.source.path },
      reason: "definition-coverage-mismatch",
      details: {},
    },
  ];
}

/**
 * 任意Markdownの内容モデルとDiscovery参照の局所診断を構築する。
 * @responsibility 取得済みモデルから既存順の中立Issueを返す。
 * @trace ARCH-000008
 * @input source: 文書種別を絞らず既存の全Markdown観測から取得した本文・出典。
 * @returns ArtifactModelと参照出現ごとのIssue。一般Artifactの局所Issueは混ぜない。
 * @precondition 実体観測は呼出し元が完了している。
 * @postcondition 入力を変更せず、本文やFilesystemを再取得しない。
 * @effect N/A: 同期的な値比較。
 * @failure 比較例外を伝播し、不明を補完しない。
 * @invariant 短絡・診断順と既存の対象範囲を維持する。
 * @boundary 同一Process内の工程意味検査。
 * @security 実在・認可・全品質の成立を保証しない。
 * @concurrency N/A: 共有可変状態なし。
 */
export function parseDiscoveryReferences(
  source: ArtifactSource,
): ParseResult<ArtifactModel> & Readonly<{ result: ArtifactModel }> {
  const result = parseArtifact(source).result;
  const file = result.source.path;
  const issues = result.identity.links
    .filter(
      (link) =>
        link.identity.startsWith("REQ-") &&
        link.target
          .replaceAll("\\", "/")
          .includes("01_Discovery/Analysis/EXP-"),
    )
    .map((link) => ({
      kind: "artifact.document-identity.discovery-identity-link-owner-mismatch",
      targetIdentity: file,
      location: { path: file },
      reason: "discovery-identity-link-owner-mismatch",
      details: { value0: link.identity },
    }));
  return { status: issues.length ? "partial" : "complete", result, issues };
}
