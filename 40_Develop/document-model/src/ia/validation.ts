/**
 * IAの固定Checklist・局所条件と取得済みモデルの整合を所有する。
 * @responsibility 局所条件・観測事実・被覆と閉包を評価し、実体取得と工程横断の意味比較は行わない。
 * @trace ARCH-000008
 */
import { projectUsage } from "./usage.ts";
import {
  omitMarkdownCommentsAndFencedCode,
  isMarkdownTableSeparator,
  parseMarkdownTableRow,
} from "../artifact/markdown.ts";
import {
  inspectEvaluatedChecklist,
  inspectTemplateChecklist,
} from "../artifact/checklist.ts";
import type { DocumentIssue } from "../artifact/types.ts";
import type {
  IaAnalysisModel,
  IaChecklistRequest,
  IaConsistencyRequest,
  IaDefinitionModel,
  IaDocument,
  IaIndexModel,
} from "./types.ts";
/**
 * IAが所有する六種類のChecklist期待項目を選択する。
 * @responsibility 元の項目と順序・受付間の独立性を維持する。
 * @trace ARCH-000008
 * @input kind: 明示されたIA文書種別。
 * @returns 今回の受付が所有する期待項目配列。
 * @precondition Pathから種別を推定しない。
 * @postcondition 固定定義・別呼出しと配列を共有しない。
 * @effect N/A: 局所値の構築のみ。
 * @failure 未知kindを拒否する。
 * @invariant 六種類の項目文言・順序を変更しない。
 * @boundary IAの固定条件選択。
 * @security 期待列を品質成立やAuthorityへ変換しない。
 * @concurrency N/A: 共有可変値を持たない。
 */
export function iaChecklistItems(kind: IaChecklistRequest["kind"]): string[] {
  const iaIndexChecklistItemTexts = [
    "移行対象のUC定義・UX定義をそれぞれ同じIDのIA分析に対応付けた",
    "全IA AnalysisをIA Definitionへ処置した",
    "IA台帳とAnalysis／Definitionsの関係が一致する",
    "全体の情報構造を個別定義の第二の正本にしていない",
    "基本図を作成・既存参照・非該当・作成不能のいずれかへ処置した",
    "未確認事項、人間判断、IAへ戻す条件を明示した",
    "UI／SPECとQuality Analysis / IAへの接続を区別した",
    "Architecture／Sourceへの直接Handoffを作っていない",
    "補足分析へ必須情報を退避していない",
  ];

  const iaObjectRelationChecklistItemTexts = [
    "全IA Definitionを一件ずつ処置した",
    "Object、Identity、Relationを混同していない",
    "DB、API、Classを情報Objectとして逆輸入していない",
    "個別IA Definitionの意味を再定義していない",
    "孤立Object、循環、関係の欠落を確認した",
    "非該当には理由を記録した",
    "補足分析へ必須情報を退避していない",
  ];

  const iaStructureNavigationChecklistItemTexts = [
    "全IA Definitionを一件ずつ処置した",
    "Priority、Grouping、Findabilityを区別した",
    "単一の画面やTreeを情報構造として先取りしていない",
    "根拠、判断、失敗時の戻り先へ到達できる",
    "個別IA Definitionの意味を再定義していない",
    "非該当には理由を記録した",
    "補足分析へ必須情報を退避していない",
  ];

  const iaStateVisibilityChecklistItemTexts = [
    "全IA Definitionを一件ずつ処置した",
    "State、Visibility、Temporal Meaningを区別した",
    "不明を正常または不存在へ丸めていない",
    "ResponsibilityとAuthorityを区別した",
    "非開示情報の存在を無断で露出していない",
    "個別IA Definitionの意味を再定義していない",
    "非該当には理由を記録した",
    "補足分析へ必須情報を退避していない",
  ];

  const iaAnalysisChecklistItemTexts = [
    "正式入力となるUX Definitionを一件だけ特定した",
    "UXの利用者成果と重要な失敗を保持した",
    "情報候補と利用者にとっての意味を特定した",
    "同じ情報と異なる情報を識別する条件を処置した",
    "情報同士の関係を処置した",
    "全Canonical Object候補を分析Objectへ対応付け、暗黙の改名・分離・統合を残していない",
    "Identity／RelationをCanonical側で再解釈させない変換根拠を残した",
    "状態と可視性を処置した",
    "時間的な意味を処置した",
    "情報の優先度・まとまり・見つけ方を評価した",
    "情報の責任者と判断権限を分けて評価した",
    "機能責任と実際の人物・組織・Componentへの割当を区別した",
    "欠損・誤認・古さ・競合・曖昧性を評価した",
    "人間判断の必要性を評価した",
    "UXから継承する未確認事項・判断者・影響とIA固有事項を区別した",
    "UI・SPEC・Quality Analysis / IAへの接続を区別した",
    "情報構造の検証意図を評価した",
    "画面・Component・DB・API・Classを先取りしていない",
    "現行UI・Architecture・Sourceから意味を逆輸入していない",
    "補足分析へ必須情報を退避していない",
  ];

  const iaDefinitionChecklistItemTexts = [
    "IA定義だけで情報契約を理解できる",
    "全入力UCの利用者成果・場面・対象・状態・導線を保持した",
    "情報Objectと利用者にとっての意味を定義した",
    "IdentityとRelationを定義した",
    "Source Identity／RelationからCanonical Identity／Relationへの変換を明示した",
    "全Canonical ObjectをSource Analysis Objectへ対応付け、暗黙の改名・分離・統合を残していない",
    "StateとVisibilityを定義した",
    "Temporal Meaningを定義した",
    "Priority・Grouping・Findabilityを定義した",
    "ResponsibilityとAuthorityを分けて定義した",
    "機能責任と実際の人物・組織・Componentへの割当を区別した",
    "Failure・Risk・Constraintを定義した",
    "Human Inputの必要性を評価した",
    "UXから継承するOpen・GapとIA固有事項を区別し、IAへ戻す条件を明示した",
    "UI・SPEC・Quality Analysis / IAへの接続を区別した",
    "Verification Intentを明示した",
    "画面・Component・DB・API・Classを先取りしていない",
    "現行UI・Architecture・Sourceを正本としていない",
    "補足分析へ必須情報を退避していない",
  ];
  const items = {
    index: iaIndexChecklistItemTexts,
    object_relation: iaObjectRelationChecklistItemTexts,
    structure_navigation: iaStructureNavigationChecklistItemTexts,
    state_visibility: iaStateVisibilityChecklistItemTexts,
    analysis: iaAnalysisChecklistItemTexts,
    definition: iaDefinitionChecklistItemTexts,
  };
  if (!Object.hasOwn(items, kind)) throw new Error("unknown_ia_checklist_kind");
  return items[kind];
}
/**
 * IAの違反理由と位置を中立Issueへ結合する。
 *
 * @responsibility 呼出し元で確定した理由・位置・詳細を中立Issueへ結合する。
 * @trace ARCH-000008
 * @input reason: 理由。sourcePath: 元Path。identity: 対象ID。details: 補足値。
 * @returns 指定した理由・位置・補足値を持つ中立Issue。
 * @precondition 理由と元位置が現在のIA検査で確定している。
 * @postcondition 呼出し元の位置と詳細をそのまま結合する。
 * @effect N/A: 入力と局所値だけを扱う純粋な同期処理。
 * @failure 解析の例外を伝播し、不足や不一致を成功へ補完しない。
 * @invariant 現行のSection・表・Identity／Relation・N/Aの判定条件を変えない。
 * @boundary N/A: 同一Process内のIAモデル検査。
 * @security 品質全体の成立・認可・移行完了を発行しない。
 * @concurrency N/A: 検査呼出し間の共有可変状態を持たない。
 */
export function iaIssue(
  reason: string,
  sourcePath: string,
  identity: string,
  details: DocumentIssue["details"] = {},
): DocumentIssue {
  return {
    kind: `artifact.ia.${reason}`,
    targetIdentity: identity,
    location: { path: sourcePath },
    reason,
    details,
  };
}
/**
 * 期待する列と一致するIA表の連続行を読む。
 *
 * @responsibility IA本文と関係の既存判定を所有し、観測と表示を含めない。
 * @trace ARCH-000008
 * @input content: 本文。headers: 期待列。
 * @returns 列が完全一致する連続した表行。開始条件が合わなければ空配列。
 * @precondition headersが当該IA表の期待列を表す。
 * @postcondition 最初の不一致行で止め、期待列数を満たす行だけを返す。
 * @effect N/A: 入力と局所値だけを扱う純粋な同期処理。
 * @failure 解析の例外を伝播し、不足や不一致を成功へ補完しない。
 * @invariant 現行のSection・表・Identity／Relation・N/Aの判定条件を変えない。
 * @boundary N/A: 同一Process内のIAモデル検査。
 * @security 品質全体の成立・認可・移行完了を発行しない。
 * @concurrency N/A: 検査呼出し間の共有可変状態を持たない。
 */
export const tableRows = <const Headers extends readonly string[]>(
  content: string,
  headers: Headers,
): Array<{ -readonly [K in keyof Headers]: string }> => {
  const lines = content.split(/\r?\n/u);
  const headerIndex = lines.findIndex((line) => {
    const cells = parseMarkdownTableRow(line);
    return (
      cells !== null &&
      cells.length === headers.length &&
      cells.every((cell, index) => cell === headers[index])
    );
  });
  if (
    headerIndex < 0 ||
    !isMarkdownTableSeparator(lines[headerIndex + 1] ?? "", headers.length)
  )
    return [];
  const rows: Array<{ -readonly [K in keyof Headers]: string }> = [];
  for (let index = headerIndex + 2; index < lines.length; index += 1) {
    const cells = parseMarkdownTableRow(lines[index] as string);
    if (cells === null || cells.length !== headers.length) break;
    rows.push(cells as { -readonly [K in keyof Headers]: string });
  }
  return rows;
};
/**
 * IA Object名から表示用の全角括弧補足を除く。
 *
 * @responsibility IA本文と関係の既存判定を所有し、観測と表示を含めない。
 * @trace ARCH-000008
 * @input value: 表示されたObject名。
 * @returns 全角括弧内の表示補足を除去してtrimした文字列。
 * @precondition 取得済みのObject名を受け取る。
 * @postcondition 同一性比較に用いる既存の括弧除去だけを行う。
 * @effect N/A: 入力と局所値だけを扱う純粋な同期処理。
 * @failure 解析の例外を伝播し、不足や不一致を成功へ補完しない。
 * @invariant 現行のSection・表・Identity／Relation・N/Aの判定条件を変えない。
 * @boundary N/A: 同一Process内のIAモデル検査。
 * @security 品質全体の成立・認可・移行完了を発行しない。
 * @concurrency N/A: 検査呼出し間の共有可変状態を持たない。
 */
export const localCanonicalName = (value: string): string =>
  value.replace(/（[^）]+）/gu, "").trim();
/**
 * 一つだけ存在する完全一致の二段階Sectionを取り出す。
 *
 * @responsibility IA本文と関係の既存判定を所有し、観測と表示を含めない。
 * @trace ARCH-000008
 * @input source: 本文。heading: 見出しの本文。
 * @returns 見出しが一つの場合の本文。欠落・重複ならnull。
 * @precondition sourceは呼出し元が可視化したIA本文である。
 * @postcondition 次の二段階見出しで打ち切り、重複Sectionを選ばない。
 * @effect N/A: 入力と局所値だけを扱う純粋な同期処理。
 * @failure 解析の例外を伝播し、不足や不一致を成功へ補完しない。
 * @invariant 現行のSection・表・Identity／Relation・N/Aの判定条件を変えない。
 * @boundary N/A: 同一Process内のIAモデル検査。
 * @security 品質全体の成立・認可・移行完了を発行しない。
 * @concurrency N/A: 検査呼出し間の共有可変状態を持たない。
 */
export const exactSecondLevelSection = (source: string, heading: string) => {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const headings = [
    ...source.matchAll(new RegExp(`^## ${escaped}\\s*$`, "gmu")),
  ];
  if (headings.length !== 1) return null;
  const firstHeading = headings[0] as RegExpMatchArray;
  const start = (firstHeading.index ?? 0) + firstHeading[0].length;
  const remaining = source.slice(start);
  const nextHeading = remaining.search(/^## /mu);
  return nextHeading < 0 ? remaining : remaining.slice(0, nextHeading);
};
export const expectedIaDownstreamLabels = [
  "UI（UX＋IAの正式入力）",
  "SPEC（UX＋IAの正式入力）",
  "Quality Analysis / IA（伴走）",
];
/**
 * IAが保持する三つの正式な後続関係を比較する。
 *
 * @responsibility IA本文と関係の既存判定を所有し、観測と表示を含めない。
 * @trace ARCH-000008
 * @input section: 抽出済みSectionまたはnull。
 * @returns 正式な三つの後続ラベルが同じ順である場合だけtrue。
 * @precondition sectionは抽出済みの後続関係節またはnullである。
 * @postcondition 不足・余剰・順序違いをfalseで返す。
 * @effect N/A: 入力と局所値だけを扱う純粋な同期処理。
 * @failure 解析の例外を伝播し、不足や不一致を成功へ補完しない。
 * @invariant 現行のSection・表・Identity／Relation・N/Aの判定条件を変えない。
 * @boundary N/A: 同一Process内のIAモデル検査。
 * @security 品質全体の成立・認可・移行完了を発行しない。
 * @concurrency N/A: 検査呼出し間の共有可変状態を持たない。
 */
export const hasExactIaDownstream = (section: string | null) => {
  const labels = (section ?? "")
    .split(/\r?\n/u)
    .map(
      (line) => /^\| (?<label>[^|]+) \| [^|]+ \|$/u.exec(line)?.groups?.label,
    )
    .filter((label): label is string => Boolean(label) && label !== "接続先");
  return (
    labels.length === expectedIaDownstreamLabels.length &&
    labels.every((label, index) => label === expectedIaDownstreamLabels[index])
  );
};
/**
 * IaのChecklist不備を文書別診断へ変換する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace ARCH-000008
 */
export function iaChecklistIssues(
  document: IaDocument,
  targetIdentity = document.source.path,
): DocumentIssue[] {
  const { failure, kind, mode } = document.checklistContract;
  if (!failure) return [];
  const reason =
    mode === "template"
      ? "template-checklist-invalid"
      : `${kind}-checklist-invalid`;
  return [
    {
      kind: `artifact.ia.${reason}`,
      reason,
      targetIdentity,
      location: { path: document.source.path },
      details: { checklistFailure: failure },
    },
  ];
}

/**
 * IA内部の投影・入力・被覆・関係閉包を比較する。
 * @responsibility 解析済みIssueと取得済み値の比較結果を既存順で返す。
 * @trace ARCH-000008
 * @input request: 呼出し元が既存取得位置で確定したモデル・集合・観測事実。
 * @returns 局所Issueの継承と整合Issue。全品質Passは意味しない。
 * @precondition 観測と取得範囲は呼出し元が所有する。
 * @postcondition 入力を変更せず、本文・Filesystemを再取得しない。
 * @effect N/A: 同期的な値比較。
 * @failure 未対応種別は拒否し、比較例外を伝播する。
 * @invariant 局所Issue優先・重複抑止・出現順と既存Map条件を保持する。
 * @boundary 同一Process内のIA意味検査。
 * @security 認可・実在・工程完成を発行しない。
 * @concurrency N/A: 共有可変状態なし。
 */
export function inspectIaConsistency(
  request: IaConsistencyRequest,
): readonly DocumentIssue[] {
  switch (request.kind) {
    case "ia_input_analysis":
      return inspectInputAnalysis(request);
    case "ia_journey_coverage":
      return request.expectedIds.size === request.actualIds.size &&
        [...request.expectedIds].every((id) => request.actualIds.has(id))
        ? []
        : [
            iaIssue(
              "journey-coverage-mismatch",
              request.sourcePath,
              request.sourcePath,
              {
                expected: request.expectedIds.size,
                actual: request.actualIds.size,
              },
            ),
          ];
    case "ia_analysis_coverage":
      return compareIaAnalysisCoverage(
        request.expectedIds,
        request.actualIds,
        request.sourcePath,
      );
    case "ia_index_coverage":
      return compareIaIndexCoverage(
        request.index,
        request.actualIds,
        request.sourcePath,
      );
    case "ia_projection": {
      const p = request.projection;
      return p.projectedKeys.length !== p.projectedIds.size ||
        p.projectedIds.size !== request.actualIds.size ||
        [...request.actualIds].some((id) => !p.projectedIds.has(id))
        ? [
            iaIssue(
              "cross-projection-coverage-mismatch",
              p.source.path,
              p.source.path,
            ),
          ]
        : [];
    }
    case "ia_definition": {
      const d = request.definition;
      const comparison = compareIaDefinitionEvidence(
        d.result,
        request.analyses,
      );
      return comparison.invalid &&
        !d.issues.some(
          (i) => i.kind === "artifact.ia.definition-contract-invalid",
        )
        ? [
            iaIssue(
              "definition-contract-invalid",
              d.result.source.path,
              d.result.expectedIdentity,
              { checklistFailure: d.result.checklistContract.failure },
            ),
          ]
        : [...d.issues];
    }
    case "ia_relations": {
      const analyses = new Map(
        request.analyses.map((a) => [a.expectedIdentity, a]),
      );
      const definitions = request.definitions.map((d) => ({
        ...d,
        mappingKeys: compareIaDefinitionEvidence(d, analyses).mappingKeys,
      }));
      return compareIaRelations(
        request.index,
        request.analyses,
        definitions,
        request.sourcePath,
      );
    }
    default:
      throw new TypeError("ia_consistency_kind_invalid");
  }
}

/**
 * 実在確認済みUX集合と分析対象の網羅性を照合する。
 * @responsibility 取得済みIAモデルの局所不変条件を既存順で照合する。
 * @trace ARCH-000008
 * @input expectedUxIds、actualUxIds: 観測済み集合。sourcePath: 入口の相対Path。
 * @returns 原文・投影内容と、旧不一致条件の中立Issueを分けたOutcome。
 * @precondition 対象の観測・本文取得は呼出し元が完了している。
 * @postcondition 重複・不足・余剰を成功へ補完しない。
 * @effect N/A: 取得済み入力と局所集合だけを扱う。
 * @failure 例外を伝播し、観測や移行を代行しない。
 * @invariant 現在のIA契約とIssueの順序を維持する。
 * @boundary N/A: 同一Process内のモデル比較。
 * @security 採用・認可・品質全体の成立を発行しない。
 * @concurrency N/A: 呼出し間の共有状態を持たない。
 */
function compareIaAnalysisCoverage(
  expectedUxIds: ReadonlySet<string>,
  actualUxIds: ReadonlySet<string>,
  sourcePath: string,
): readonly DocumentIssue[] {
  return expectedUxIds.size !== actualUxIds.size ||
    [...expectedUxIds].some((id) => !actualUxIds.has(id))
    ? [iaIssue("analysis-coverage-mismatch", sourcePath, sourcePath)]
    : [];
}

/**
 * 成果の情報需要と流れの連続性を別の表として検査する。
 * @responsibility 分析対象、章、必須表、開始場面、段階と成果、引き継ぎ先の照合。
 * @trace ARCH-000008
 * @input request: 取得済みの定義・採用集合と同一IDの分析本文。
 * @returns 局所的な違反。一致は意味評価や移行承認ではない。
 * @precondition 読み取りは呼び出し側で行う。
 * @postcondition 未入力や他の段階の成果で不足を補完しない。
 * @effect N/A: メモリ内の比較のみ。
 * @failure 不明な対象、重複、欠落を不一致とする。
 * @invariant K番号を親の流れを越えて解釈しない。
 * @boundary 上流定義との構造照合。
 * @security 認可や状態を変更しない。
 * @concurrency 共有状態なし。
 */
function inspectInputAnalysis(
  request: Extract<IaConsistencyRequest, { kind: "ia_input_analysis" }>,
): readonly DocumentIssue[] {
  const { source, identity, template, journey, journeys, outcomes } = request;
  const text = omitMarkdownCommentsAndFencedCode(source.content).replaceAll(
    "\r",
    "",
  );
  if (identity.startsWith("CH-")) {
    const headings = [
      "どの仕事を比較したか",
      "何を共通にし、何を分けるか",
      "他の経路に移るとき何を照合するか",
      "情報設計への反映",
      "未決事項と下流への引き渡し",
    ];
    const checks = [
      "同じチャネルを利用する仕事を横断して比較した",
      "共通条件・固有差・不足の判断を根拠へ戻せる",
      "他経路との照合不能や許可の違いを確認した",
      "定義への反映と未決事項を区別した",
    ];
    const columns = [
      [
        "UC-ID・操作",
        "UX-ID・段階",
        "主体・方式",
        "必要な情報・利用条件",
        "根拠となる分析",
      ],
      [
        "比較した論点",
        "共通に保つ意味",
        "固有の差・開示範囲",
        "判断理由・反例",
      ],
      [
        "相手CH-ID・接点",
        "同じ対象を特定する情報",
        "状態・時点・権限の再確認",
        "確認不能時の扱い",
      ],
      [
        "不足・矛盾・判断",
        "IA-ID／項目",
        "LIF-ID・REL-ID・MAP-ID",
        "反映内容または変更不要の根拠",
      ],
    ];
    const invalid = (field: string) => [
      iaIssue("input-analysis-invalid", source.path, identity, { field }),
    ];
    const reference = `- 分析対象: [${identity}](../../../02_UX/Definitions/${identity}/channel_definition.md)`;
    const intro = text.split("\n## ")[0] ?? "";
    if (
      !text.startsWith("# " + identity + " ") ||
      !intro.includes("成果物種別: CH別IA分析") ||
      text
        .split("\n")
        .filter((l) => l.startsWith("- 分析対象:"))
        .join() !== reference ||
      !intro.includes(reference) ||
      !/^- 入力版・承認範囲・除外: \S/mu.test(intro) ||
      text
        .split("\n")
        .filter((l) => l.startsWith("## "))
        .join("\n") !==
        [...headings, "Checklist"].map((h) => "## " + h).join("\n") ||
      (template
        ? inspectTemplateChecklist(text, checks)
        : inspectEvaluatedChecklist(text, checks))
    )
      return invalid("CH別の対象・版・章・Checklist");
    const sections = headings.map(
      (h) => exactSecondLevelSection(text, h)?.trim() ?? "",
    );
    const tables = columns.map((cols, i) => tableRows(sections[i] ?? "", cols));
    if (
      sections.some((s) => !s || s === "---") ||
      tables.some(
        (rows) =>
          !rows.length ||
          rows.some((r) =>
            r.some((v) => !v.trim() || (!template && v.includes("〈"))),
          ),
      )
    )
      return invalid("CH別の比較・切替・反映");
    if (template) return [];
    for (const [ucCell = "", uxCell = "", , , sources = ""] of tables[0] ??
      []) {
      const uc = ucCell.match(/^\[(UC-\d{6})\]/u)?.[1];
      const ux = uxCell.match(/^\[(UX-\d{6})\]/u)?.[1];
      const keys = [...uxCell.matchAll(/\[(K\d{3})\]/gu)].map(
        (m) => m[1] ?? "",
      );
      if (
        !uc ||
        !ux ||
        !keys.length ||
        (outcomes && !outcomes.has(uc)) ||
        [uc, ux].some((k) => !sources.includes(`(../${k}/ia_analysis.md)`)) ||
        keys.some(
          (k) =>
            !uxCell.includes(
              `[${k}](../../../02_UX/Definitions/${ux}/ux_definition.md#${k.toLowerCase()})`,
            ) ||
            (journeys &&
              !journeys
                .get(ux)
                ?.steps.some(
                  (step) =>
                    step.id === k && [...step.definitionIds].includes(uc),
                )),
        )
      )
        return invalid("CH別の比較元・利用段階");
    }
    const refs = request.designSources?.targets;
    for (const [, types = "", cross = ""] of tables[3] ?? []) {
      if (!/\[IA-\d{6}\]\(/u.test(types)) return invalid("CH別の反映先");
      for (const [, id, path] of (types + " " + cross).matchAll(
        /\[((?:IA|LIF|REL|MAP)-\d{6}(?:\/K\d{3})?)\]\(([^)]+)\)/gu,
      ))
        if (refs && (!id || !path || refs.get(id) !== path))
          return invalid("CH別の反映先の参照");
    }
    return [];
  }
  const flow = identity.startsWith("UX-");
  const headings = flow
    ? [
        "各段階での情報の利用と変化",
        "情報の引き継ぎと連続性",
        "分岐・中断・復帰時の情報",
        "情報設計への反映",
      ]
    : [
        "成果に必要な情報",
        "情報の識別と区別",
        "情報の関係・状態・責任",
        "情報設計への反映",
      ];
  const checks = flow
    ? [
        "同じIDのUX定義と各段階が参照するUC定義を確認した",
        "すべての利用場面と直接開始の前提を確認した",
        "全段階の情報型と成果の対応を確認した",
        "情報の発生元、更新主体、状態の変化を確認した",
        "担当・接点を替えても同じ対象と版を見分けられる",
        "分岐・合流・失敗・取消・中断と終了の条件を確認した",
        "別の流れへの引き継ぎと復帰先で必要な情報を照合した",
        "反映先・処置と関係図で確かめる問いを示した",
      ]
    : [
        "同じIDのUC定義から成果・成立条件・反例を確認した",
        "必要な情報と理由、何を一件とするかを示した",
        "同一性・関係・時点・版を区別した",
        "状態・判定・適用可否を分け、欠損と不明の影響を確認した",
        "責任・判断権限と知る必要のある範囲を分けた",
        "優先度・まとまり・見つけ方を確認した",
        "必要な情報ごとに反映先・処置・理由を照合した",
        "実装を先取りせず後続の義務と検証意図を示した",
      ];
  checks.push("必要な設計への反映と未決事項の解消を確認した");
  const parts = headings.map(
    (h) => exactSecondLevelSection(text, h)?.trim() ?? "",
  );
  const [first = "", , third = "", last = ""] = parts;
  const reference =
    "分析対象: [" +
    identity +
    "](../../../02_UX/Definitions/" +
    identity +
    "/" +
    (flow ? "ux" : "uc") +
    "_definition.md)";
  const lines = text.split("\n");
  const checklist = template
    ? inspectTemplateChecklist(text, checks)
    : inspectEvaluatedChecklist(text, checks);
  const invalid = (field: string) => [
    iaIssue("input-analysis-invalid", source.path, identity, { field }),
  ];
  if (
    !lines.includes("成果物種別: IA分析") ||
    lines.filter((l) => l.startsWith("分析対象:")).join() !== reference ||
    !text.split("\n## ")[0]?.includes(reference) ||
    lines.filter((l) => l.startsWith("## ")).join("\n") !==
      [...headings, "Checklist"].map((h) => "## " + h).join("\n") ||
    parts.some((p) => !p || p === "---") ||
    checklist
  )
    return invalid("対象・章・Checklist");
  const filled = (rows: string[][]) =>
    rows.length > 0 &&
    rows.every((row) =>
      row.every(
        (cell) => cell.trim() && (template || !/^\[[^\]]+\]$/u.test(cell)),
      ),
    );
  const mappings = tableRows(last, [
    "分析対象",
    "反映先",
    "処置",
    "理由・検証意図",
  ]);
  const pending = tableRows(last, [
    "未解決事項",
    "処置状況",
    "判断者・戻り先",
    "影響・再開条件",
  ]);
  const notes = last.split("\n");
  const none = notes.some((line) => line.trim() === "未解決事項：なし");
  const hasPendingTable = notes.some(
    (line) => parseMarkdownTableRow(line)?.[0] === "未解決事項",
  );
  if (!filled(mappings)) return invalid("情報設計への反映");
  if (none ? template || hasPendingTable : !filled(pending))
    return invalid("未解決事項と処置状況");

  const paths = new Map<string, string>();
  if (!template && request.designSources?.targets) {
    for (const [id, path] of request.designSources.targets) paths.set(id, path);
    const maps = last
      .split("\n")
      .filter((line) => line.startsWith("照合する情報マップ："));
    const links = [...(maps[0] ?? "").matchAll(/\[(MAP-\d{6})\]\(([^)]+)\)/gu)];
    if (
      maps.length !== 1 ||
      !links.length ||
      links.some(
        ([, key, target]) => !key || !target || paths.get(key) !== target,
      )
    )
      return invalid("情報マップの識別子・参照");
  } else if (!template && request.designSources) {
    const visible = (content: string) =>
      omitMarkdownCommentsAndFencedCode(content).replaceAll("\r", "");
    const { IA, LIF, REL } = request.designSources;
    for (const [, anchor, id] of visible(IA).matchAll(
      /^<a id="([\w-]+)"><\/a>\n+#### (IA-\d{6})：.+$/gmu,
    )) {
      if (id && anchor)
        paths.set(id, "../../02_Information_Model.md#" + anchor);
    }
    for (const part of visible(LIF).split(/^### /mu).slice(1)) {
      const id = /^(LIF-\d{6})：/u.exec(part)?.[1];
      if (!id) continue;
      for (const [, actual, key] of part.matchAll(
        /^<a id="([\w-]+)"><\/a>\n+#### (K\d{3})：.+$/gmu,
      )) {
        const anchor = (id + "-" + key).toLowerCase();
        if (actual === anchor)
          paths.set(
            id + "/" + key,
            "../../03_Information_Lifecycle.md#" + anchor,
          );
      }
    }
    for (const [, anchor, id] of visible(REL).matchAll(
      /^<a id="([\w-]+)"><\/a>\n+#{2,4} (REL-\d{6})：.+$/gmu,
    ))
      if (id && anchor)
        paths.set(id, "../../04_Information_Relationships.md#" + anchor);
  }
  const kinds = new Set<string>();
  const mappedSteps = new Set<string>();
  const needsWithType = new Set<string>();
  let proposed = false;
  for (const [subject, targets, action] of mappings) {
    if (!/^(?:利用|不要|(?:新設|拡張|変更|統合|分割)案?)$/u.test(action))
      return invalid("反映先の処置");
    if (action.endsWith("案")) proposed = true;
    for (const target of targets.split("<br>")) {
      const link =
        /^\[((?:IA|REL)-\d{6}|LIF-\d{6}\/K\d{3})\]\(([^)]+)\)$/u.exec(target);
      const plan = /^(IA|LIF|REL)（未採番）$/u.exec(target);
      const unused = /^(LIF|REL)（不要）$/u.exec(target);
      let kind: string;
      if (
        template &&
        /^(?:IA-XXXXXX|REL-XXXXXX|LIF-XXXXXX\/K\d{3})$/u.test(target)
      )
        kind = target.slice(0, target.indexOf("-"));
      else if (plan && action === "新設案") kind = plan[1] ?? "";
      else if (unused && action === "不要" && !(flow && unused[1] === "REL"))
        kind = unused[1] ?? "";
      else if (
        link?.[1] &&
        paths.get(link[1]) === link[2] &&
        action !== "不要" &&
        action !== "新設案"
      )
        kind = link[1].slice(0, link[1].indexOf("-"));
      else return invalid("反映先の識別子・参照・処置");
      kinds.add(kind);
      if (kind === "IA") {
        if (flow) {
          for (const step of subject.split("・"))
            mappedSteps.add(step + ":" + target);
        } else needsWithType.add(subject);
      }
    }
  }
  if (kinds.size !== 3) return invalid("情報型・状態・関係図の検討");
  if (
    !template &&
    (proposed || !none) &&
    !/^- (?:OPEN|FAIL): .+ — 必要な設計への反映と未決事項の解消を確認した$/mu.test(
      exactSecondLevelSection(text, "Checklist") ?? "",
    )
  )
    return invalid("未反映・未解決事項と完了評価");
  if (!flow) {
    const needs = tableRows(first, ["情報", "必要な理由", "欠けた場合の誤認"]);
    return filled(needs) &&
      (template || outcomes?.has(identity)) &&
      new Set(needs.map(([name]) => name)).size === needsWithType.size &&
      needs.every(([name]) => needsWithType.has(name))
      ? []
      : invalid("対象成果・情報需要・反映先");
  }
  const starts = tableRows(first, [
    "利用場面",
    "開始段階",
    "開始時に確かめる情報",
  ]);
  const steps = tableRows(first, [
    "段階",
    "必要な情報",
    "情報型",
    "発生元・変化",
    "UC-ID",
  ]);
  const routes = tableRows(third, [
    "対象分岐",
    "保持する情報",
    "再確認する情報",
    "欠落時の誤認",
  ]);
  const stepTypes = new Set(
    steps.flatMap(([key, , types]) =>
      types.split("<br>").map((type) => key + ":" + type),
    ),
  );
  if (
    stepTypes.size !== mappedSteps.size ||
    [...stepTypes].some((pair) => !mappedSteps.has(pair))
  )
    return invalid("段階と情報型ごとの反映先");
  if (
    !filled(starts) ||
    !filled(steps) ||
    (!filled(routes) && !/^非該当：\S.+$/u.test(third.replace(/\s*---$/u, "")))
  )
    return invalid("利用場面・段階・分岐表");
  if (template) return [];
  if (
    !journey ||
    journey.expectedIdentity !== identity ||
    (journey.decisionState !== "採用" && journey.decisionState !== "候補")
  )
    return invalid("候補・採用以外または異なる流れ");
  const same = (a: string[], b: string[]) =>
    JSON.stringify(a.sort()) === JSON.stringify(b.sort());
  if (
    !same(
      starts.map(([s, k]) => k + ":" + s),
      journey.starts.map((s) => s.stepId + ":" + s.situation),
    )
  )
    return invalid("利用場面と開始段階");
  if (
    steps.length !== journey.steps.length ||
    steps.some(([key, , , , ids], i) => {
      const step = journey.steps[i];
      const actual =
        ids === "—" ? [] : ids.split("<br>").map((id) => id.trim());
      return (
        !step ||
        step.id !== key ||
        !same(actual, [...step.definitionIds]) ||
        actual.some((id) => !outcomes?.has(id))
      );
    })
  )
    return invalid("段階の順序・成果の対応");
  const local = new Set(journey.steps.map((s) => s.id));
  const external: string[] = [];
  for (const [pair] of routes) {
    const [from, to, extra] = pair.split("→");
    if (!from || !local.has(from) || !to || extra !== undefined)
      return invalid("分岐元");
    if (local.has(to) || to === "終了" || to === "停止") continue;
    const [id, key] = to.split("/");
    if (!id || !key || !journeys?.get(id)?.steps.some((s) => s.id === key))
      return invalid("移動先・復帰先");
    external.push(from + ":" + to);
  }
  if (
    !same(
      external,
      journey.destinations.map(
        (d) => d.from + ":" + d.journeyId + "/" + d.stepId,
      ),
    )
  )
    return invalid("流れ間の接続");
  return [];
}

/**
 * IA入口の登録集合と実在する定義集合を照合する。
 * @responsibility 取得済みIAモデルの局所不変条件を既存順で照合する。
 * @trace ARCH-000008
 * @input index: 解析済み入口。actualIaIds: 実在確認済み集合。sourcePath: 入口の相対Path。
 * @returns 不一致を表す中立Issue列。
 * @precondition 対象の観測・本文取得は呼出し元が完了している。
 * @postcondition 重複・不足・余剰を成功へ補完しない。
 * @effect N/A: 取得済み入力と局所集合だけを扱う。
 * @failure 例外を伝播し、観測や移行を代行しない。
 * @invariant 現在のIA契約とIssueの順序を維持する。
 * @boundary N/A: 同一Process内のモデル比較。
 * @security 採用・認可・品質全体の成立を発行しない。
 * @concurrency N/A: 呼出し間の共有状態を持たない。
 */
function compareIaIndexCoverage(
  index: IaIndexModel,
  actualIaIds: ReadonlySet<string>,
  sourcePath: string,
): readonly DocumentIssue[] {
  return index.isRowInvalid ||
    index.ids.size !== actualIaIds.size ||
    [...index.ids].some((id) => !actualIaIds.has(id)) ||
    [...actualIaIds].some((id) => !index.ids.has(id))
    ? [iaIssue("definition-index-coverage-mismatch", sourcePath, sourcePath)]
    : [];
}

/**
 * IA入口・分析・定義の関係とObject対応の閉包を照合する。
 * @responsibility 取得済みIAモデルの局所不変条件を既存順で照合する。
 * @trace ARCH-000008
 * @input index、analyses、definitions: 解析済みIAモデル。sourcePath: 入口の相対Path。
 * @returns 不一致を表す中立Issue列。
 * @precondition 対象の観測・本文取得は呼出し元が完了している。
 * @postcondition 重複・不足・余剰を成功へ補完しない。
 * @effect N/A: 取得済み入力と局所集合だけを扱う。
 * @failure 例外を伝播し、観測や移行を代行しない。
 * @invariant 現在のIA契約とIssueの順序を維持する。
 * @boundary N/A: 同一Process内のモデル比較。
 * @security 採用・認可・品質全体の成立を発行しない。
 * @concurrency N/A: 呼出し間の共有状態を持たない。
 */
function compareIaRelations(
  index: IaIndexModel,
  analyses: readonly IaAnalysisModel[],
  definitions: readonly IaDefinitionModel[],
  sourcePath: string,
): readonly DocumentIssue[] {
  const registryPairKeys = index.pairs;
  const registryPairs = new Set(registryPairKeys);
  const analysisPairKeys = analyses.flatMap((item) => [...item.pairs]);
  const analysisPairs = new Set(analysisPairKeys);
  const definitionPairKeys = definitions.flatMap((item) => [...item.pairs]);
  const definitionPairs = new Set(definitionPairKeys);
  const analysisMappingKeys = analyses.flatMap((item) => [...item.mappingKeys]);
  const analysisMappingKeySet = new Set(analysisMappingKeys);
  const definitionMappingKeys = definitions.flatMap((item) => [
    ...item.mappingKeys,
  ]);
  const definitionMappingKeySet = new Set(definitionMappingKeys);
  const issues: DocumentIssue[] = [];
  if (
    registryPairKeys.length !== registryPairs.size ||
    analysisPairKeys.length !== analysisPairs.size ||
    definitionPairKeys.length !== definitionPairs.size ||
    [...registryPairs].some((pair) => !analysisPairs.has(pair)) ||
    [...analysisPairs].some((pair) => !registryPairs.has(pair)) ||
    [...analysisPairs].some((pair) => !definitionPairs.has(pair)) ||
    [...definitionPairs].some((pair) => !analysisPairs.has(pair))
  )
    issues.push(
      iaIssue("analysis-definition-closure-mismatch", sourcePath, sourcePath),
    );
  if (
    analysisMappingKeys.length !== analysisMappingKeySet.size ||
    definitionMappingKeys.length !== definitionMappingKeySet.size ||
    analysisMappingKeySet.size !== definitionMappingKeySet.size ||
    [...analysisMappingKeySet].some(
      (key) => !definitionMappingKeySet.has(key),
    ) ||
    [...definitionMappingKeySet].some((key) => !analysisMappingKeySet.has(key))
  )
    issues.push(
      iaIssue("object-mapping-closure-mismatch", sourcePath, sourcePath),
    );
  return issues;
}

/**
 * IA定義が記載した分析Objectと取得済み分析を比較する。
 * @responsibility 未取得参照とIdentity不一致を区別せず旧拒否条件へ接続し、受理された対応列だけを返す。
 * @trace ARCH-000008
 */
function compareIaDefinitionEvidence(
  definition: IaDefinitionModel,
  analyses: ReadonlyMap<string, IaAnalysisModel>,
) {
  const accepted = definition.mappingEvidence.filter((e) =>
    analyses.get(e.analysisId)?.objects.has(e.sourceObject),
  );
  const invalid =
    accepted.length !== definition.mappingEvidence.length ||
    definition.identityEvidence.some(
      (e) =>
        analyses
          .get(/^UC-[0-9]{6}/u.exec(e.sourceObject)?.[0] ?? "")
          ?.objectIdentities.get(
            e.sourceObject.replace(/^UC-[0-9]{6}: /u, ""),
          ) !== e.identity,
    );
  return { invalid, mappingKeys: accepted.map((e) => e.key) };
}

/** 台帳と受信側で同じ可視行・セル境界を使う。 */
export function readIaRows(content: string) {
  return omitMarkdownCommentsAndFencedCode(content)
    .replaceAll("\r", "")
    .split("\n")
    .flatMap((line) => {
      const row = parseMarkdownTableRow(line);
      return row ? [row] : [];
    });
}

/**
 * 4系列の個別定義・台帳・索引の同一性を検査する。
 * @responsibility 読取り済みのMarkdownから、採否と独立した参照可能範囲を返す。
 * @trace ARCH-000008
 * @input files: IAルートからの相対パスと観測内容。template: ひな型か。
 * @returns 参照先と不整合。人の承認を代行しない。
 * @precondition 参照先の読取りは呼出側で行う。
 * @postcondition 各IDが台帳・一覧・個別定義で一意に一致するかを確認する。
 * @effect 引数の内容を読むだけ。
 * @failure 欠落と矛盾を対象パスとともに返す。
 * @invariant 過去の番号を現行定義として補完しない。
 * @boundary 文書内の構造検査のみ。
 * @security 読み取ったリンクは開かない。
 * @concurrency 受付ごとに独立した結果を返す。
 */
export function inspectIaRegister(
  files: ReadonlyMap<string, string>,
  template = false,
) {
  const checks: Record<string, string[]> = {
    "1": [
      "正式入力と分析の範囲を照合した",
      "各定義の採否と次工程への引き渡しを区別した",
    ],
    "2": [
      "分類案を比較し、所属とモデル間の受け渡しを情報マップで確かめた",
      "情報型の分類と包含元を照合した",
      "参照先と識別条件を個別定義からたどれる",
    ],
    "3": [
      "状態の決まり方と変化する対象を照合した",
      "同一対象の遷移と新しい対象・版の発生を区別した",
    ],
    "4": [
      "利用目的・負担・反例を個別定義からたどれる",
      "候補と実際に確かめた効果を区別した",
    ],
    "5": [
      "構造・状態・情報の伝播・利用目的を区別した",
      "分析と図から根拠の定義をたどれる",
    ],
    IA: [
      "項目の情報型と多重度を示した",
      "識別・参照・制約を単独または包含元と合わせて確認した",
    ],
    LIF: [
      "状態軸ごとに遷移または判定条件を示した",
      "情報モデルとの対応と混同しやすい状態を確認した",
    ],
    REL: [
      "判断に必要な情報と探し直す負担を示した",
      "関連付けの条件・制約と改善を確かめる反例を示した",
    ],
    MAP: [
      "対象範囲と問いに沿って構造・伝播・利用目的を区別した",
      "図の根拠と関連する分析を照合した",
    ],
  };
  const keys = ["IA", "LIF", "REL", "MAP"];
  const names = [
    "01_Information_Architecture.md",
    "02_Information_Model.md",
    "03_Information_Lifecycle.md",
    "04_Information_Relationships.md",
    "05_Information_Map.md",
  ];
  const issues: { file: string; reason: string }[] = [];
  const paths = new Map<string, string>();
  const ledger = names[0] as string;
  const visible = (p: string) =>
    omitMarkdownCommentsAndFencedCode(files.get(p) ?? "").replaceAll("\r", "");
  const listing = visible(ledger);
  const fail = (file: string, reason: string) => issues.push({ file, reason });
  const validate = (p: string, k: string) => {
    const raw = files.get(p);
    if (!raw) return fail(p, "文書なし");
    const list = checks[k] ?? [];
    const problem = template
      ? inspectTemplateChecklist(raw, list)
      : inspectEvaluatedChecklist(raw, list);
    if (problem) fail(p, "Checklist: " + problem);
  };
  const rows = new Map<string, string>();
  for (const row of readIaRows(files.get(ledger) ?? "")) {
    const key = row?.[0]?.match(
      /\[((?:IA|LIF|REL|MAP)-(?:\d{6}|XXXXXX))\]/u,
    )?.[1];
    if (!key || !row) continue;
    if (
      row[0] !==
        '<a id="' +
          key.toLowerCase() +
          '"></a>[' +
          key +
          "](Definitions/" +
          key +
          "/" +
          key.split("-")[0]?.toLowerCase() +
          "_definition.md)" ||
      rows.has(key) ||
      row.length !== 4 ||
      !row[1] ||
      !["候補", "採用", "保留", "棄却"].includes(row[2] ?? "") ||
      !row[3] ||
      (row[3] !== "—" &&
        (row[2] !== "採用" ||
          !/^(?:UI|SPEC|品質分析)(?:、(?:UI|SPEC|品質分析))*$/u.test(row[3]) ||
          (key.startsWith("MAP-") && row[3] !== "UI")))
    )
      fail(ledger, "台帳の重複・採否・移行先: " + key);
    rows.set(key, row[1] ?? "");
  }
  for (const [i, p] of names.entries()) validate(p, String(i + 1));
  for (const [n, k] of keys.entries()) {
    const idx = names[n + 1] as string;
    const index = visible(idx);
    if (k === "IA") {
      const heading = "情報モデルの導出";
      const reason = exactSecondLevelSection(index, heading);
      if (
        index.match(/^## (.+)$/mu)?.[1]?.trim() !== heading ||
        !reason
          ?.split("\n")
          .some(
            (line) =>
              !/^\s*(?:#|\||-{3,}|<|$)/u.test(line) &&
              /[\p{L}\p{N}]/u.test(line),
          )
      )
        fail(idx, "冒頭に情報モデルの導出と分類理由が必要です");
    }
    const listed = new Set<string>();
    for (const [, key] of index.matchAll(
      /^- \[((?:IA|LIF|REL|MAP)-(?:\d{6}|XXXXXX))：/gmu,
    )) {
      if (!key) continue;
      if (!key.startsWith(k + "-") || listed.has(key) || !rows.has(key))
        fail(idx, "分類・重複・未登録: " + key);
      listed.add(key);
    }
    if (!listed.size) fail(idx, "掲載対象なし");
  }
  for (const [key, title] of rows) {
    const k = key.split("-")[0] as string;
    const idx = names[keys.indexOf(k) + 1] as string;
    const p = "Definitions/" + key + "/" + k.toLowerCase() + "_definition.md";
    const label = key + "：" + title;
    if (
      !listing.includes(
        '<a id="' + key.toLowerCase() + '"></a>[' + key + "](" + p + ")",
      ) ||
      key.endsWith("XXXXXX") !== template
    )
      fail(ledger, "ID・参照先: " + key);
    if (
      !visible(idx)
        .split("\n")
        .includes("- [" + label + "](" + p + ")")
    )
      fail(idx, "名称・参照先: " + key);
    validate(p, k);
    const body = visible(p);
    if (!body.startsWith("# " + label + "\n")) fail(p, "定義名: " + key);
    paths.set(key, "../../" + p);
    if (k === "IA" || k === "LIF") {
      const found = new Set<string>();
      for (const [, anchor, item] of body.matchAll(
        /<a id="([\w-]+)"><\/a>(?:\n+### )?(K\d{3})(?:：| \|)/gu,
      )) {
        if (!item || !anchor) continue;
        if (anchor !== (key + "-" + item).toLowerCase() || found.has(item))
          fail(p, "キー: " + item);
        found.add(item);
        paths.set(key + "/" + item, "../../" + p + "#" + anchor);
      }
      if (!found.size) fail(p, "項目または状態軸なし");
      if (k === "IA") {
        const fields = body
          .split("\n")
          .map((l) => parseMarkdownTableRow(l))
          .filter((r) => r?.[0]?.match(/(?<!\/)K\d{3}$/u));
        if (
          fields.length !== found.size ||
          fields.some(
            (r) =>
              r?.length !== 4 ||
              !r[1] ||
              !r[2] ||
              !/^(?:1|0\.\.1|[01]\.\.N)$/u.test(r[3] ?? ""),
          )
        )
          fail(p, "情報項目・多重度");
      }
    }
  }
  for (const [p, source] of files) {
    if (!p.startsWith("Definitions/")) continue;
    const key = p.split("/")[1] ?? "";
    if (paths.get(key) !== "../../" + p) fail(p, "台帳にない定義");
    if (template) continue;
    for (const [, label, ref, anchor] of visible(p).matchAll(
      /\[([^\]\n]*)\]\(\.\.\/((?:IA|LIF|REL|MAP)-\d{6}\/\w+\.md)(?:#([\w-]+))?\)/gu,
    )) {
      const target = ref?.split("/")[0] ?? "";
      const id = label?.match(/(?:IA|LIF|REL|MAP)-\d{6}/u)?.[0];
      if (
        (id && id !== target) ||
        !files.has("Definitions/" + ref) ||
        (anchor &&
          !visible("Definitions/" + ref).includes('id="' + anchor + '"'))
      )
        fail(p, "参照先: " + ref);
    }
    if (key.startsWith("MAP-") && !source.includes("title: " + key))
      fail(p, "図の識別子");
  }
  const projection = projectUsage(files, template, fail);
  return { issues, paths, projection };
}
