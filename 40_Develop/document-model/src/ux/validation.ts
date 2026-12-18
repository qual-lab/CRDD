/**
 * UXの固定Checklist・局所条件と取得済みモデルの整合を所有する。
 * @responsibility 局所条件・観測事実・被覆と閉包を評価し、実体取得と工程横断の意味比較は行わない。
 * @trace ARCH-000008
 */
import type { DocumentIssue } from "../artifact/types.ts";
import type {
  UxAnalysisModel,
  UxChecklistRequest,
  UxConsistencyRequest,
  UxDocument,
  UxFormalInputObservation,
} from "./types.ts";
/**
 * UXの成果物ごとの期待項目を選択する。
 * @responsibility 旧項目・順序と受付間の独立性を維持する。
 * @trace ARCH-000008
 * @input kind: 明示されたUX文書の種別。
 * @returns 今回の受付が所有する期待項目配列。
 * @precondition Pathから種別を推定しない。
 * @postcondition 固定定義・別呼出しと配列を共有しない。
 * @effect N/A: 固定値の局所構築のみ。
 * @failure 未知kindを拒否する。
 * @invariant 各成果物とひな型で同じ項目文言・順序を使う。
 * @boundary UXの固定条件選択。
 * @security 期待列を品質成立やAuthorityへ変換しない。
 * @concurrency N/A: 共有可変値を持たない。
 */
export function uxChecklistItems(kind: UxChecklistRequest["kind"]): string[] {
  const uxIndexChecklistItemTexts = [
    "誰の何をなぜ良くする製品かを冒頭から短時間で理解できる",
    "全REQに個別分析とUX処置があり全UX定義へ到達できる",
    "UX成果と入力REQの関係および網羅状況を説明できる",
    "個別分析と横断合成の詳細を複製せず関係と現在状態を示した",
    "想定利用者、利用の流れ、提供責務および品質期待の横断成果物へ到達できる",
    "未確認事項、戻り先および工程移行判断を区別した",
    "IAへの正式な引き渡しを明示した",
    "Quality Analysis / UXへの伴走入力を明示した",
    "UIとSPECが後続で保持するUX ContractをIAへの工程移行と区別した",
    "基本図を作成、既存参照、非該当または作成不能として理由付きで処置した",
    "横断成果物が個別Definitionの第二の正本になっていない",
    "補足へ台帳、網羅状況または必須の引き渡しを退避していない",
  ];

  const uxPersonasChecklistItemTexts = [
    "現在の仕事と根拠から利用者像を作り、体験案を見分ける違いを示した",
    "業務ロール、場面ごとの判断および製品の権限を同一視していない",
    "役職だけで分けず、同じ人が複数の場面を担うことを扱った",
    "根拠と未確認を区別し、経験や頻度を推測で埋めていない",
    "個別の利用者と成立条件は要求別分析・UX定義に残し、承認範囲を変えていない",
  ];

  const uxExperienceMapChecklistItemTexts = [
    "利用者像から、その人が使う流れにたどれる",
    "共通の流れは一度だけ示し、担当が変わる箇所では何を誰に渡すかを読み取れる",
    "利用者・人の担当・サービスの役割と、知ることが許される範囲を区別した",
    "結果や根拠を誰に返し、次に何を判断するか、一時的な候補や要約と元の記録の違いを確かめた",
    "画面遷移や内部処理でなく、利用者の目的・判断・結果が順に読める",
    "中断・失敗・引き継ぎのうち、次の行動が変わる分岐を示した",
    "個別UX定義から共通の品質と優先判断を整理し、図の下にはその場面に固有の品質だけを示した",
    "同じ場面で期待を満たす例と反例を比べ、品質分析で確かめる違いを個別UX定義の検証意図に照らした",
    "品質の目安で下流の数値や実現方式を決めず、期待を実利用での達成と混同していない",
    "個別定義を写さずに関係するUX定義へ戻れ、UX台帳と分析からの接続を照合した",
    "確認できていないことを確定した流れにせず、個別の承認範囲を広げていない",
  ];

  const uxServiceBlueprintChecklistItemTexts = [
    "個別UX分析の利用者接点、提供責務、失敗および回復を横断合成した",
    "全UX IDについてサービス提供の流れの適用を処置した",
    "利用者成果とサービス側の責任の対応を追跡できる",
    "利用者、接点、提供側、運用・根拠の責任と可視境界を区別した",
    "人間、AIおよびシステムの責任を必要な範囲で区別した",
    "完了時と失敗時に誰へ何が返るかを示した",
    "返却後に誰が何を判断できるかを示した",
    "Architecture Componentへ提供責務を固定していない",
    "UI部品、Protocol、Class等の下流方式を先取りしていない",
    "未確認の責任境界を確定した提供責務へ混ぜていない",
    "補足へ主要な責任境界を退避していない",
  ];

  const uxQualityExpectationsChecklistItemTexts = [
    "個別UXの品質から共通して守る条件を横断合成した",
    "個別の品質条件は各UX定義に置き、横断の判断に必要な箇所だけを参照した",
    "共通の品質条件を利用者や運用者に現れる状態・重要場面・反例で示した",
    "体験品質の両立が難しい場面と優先判断を示した",
    "品質分析で確かめる共通条件と反例が分かる",
    "未確認の適用や個別の承認を、共通条件が成立した根拠にしていない",
    "数値条件、状態の構造、通信方式および実現方式を先取りしていない",
  ];

  const uxAnalysisChecklistItemTexts = [
    "対象とする利用者・場面と、含める理由を示した",
    "必要な判断・情報・次の行動と、場面に固有の失敗を示した",
    "成立条件・制約・反証を、その意味を扱う箇所へ結び付けた",
    "有力な案を比べ、選ぶ理由と人・提供側の役割を示した",
    "利用者成果ごとに、統合または分割する理由を示した",
    "未確認事項・影響・確かめ方を示し、他工程の結論を先取りしていない",
  ];

  const uxDefinitionChecklistItemTexts = [
    "利用者・場面・独立した成果と、選んだ理由を示した",
    "利用の流れと、成立・失敗・回復を見分ける条件を示した",
    "成果に効く品質と、判断に必要な情報を示した",
    "人と提供側の責任、制約・対象外、下流へ残す判断を分けた",
    "検証意図と、未確認事項の影響・確認先・戻り条件を示した",
    "IAへの正式入力、品質の伴走、UI・SPECの後続条件を区別した",
    "要求別分析と、判断に使った共通の根拠をたどれる",
    "定義だけで体験条件が分かり、下流の結論や実装を先取りしていない",
  ];
  const items = {
    index: uxIndexChecklistItemTexts,
    personas: uxPersonasChecklistItemTexts,
    experience_map: uxExperienceMapChecklistItemTexts,
    service_blueprint: uxServiceBlueprintChecklistItemTexts,
    quality_expectations: uxQualityExpectationsChecklistItemTexts,
    domain_understanding: [
      "対象と範囲外を示した",
      "関係者、概念、現在の仕事の流れを区別した",
      "根拠、説明用の例、仮説、未確認を区別した",
      "提供する体験や製品の情報構造を決めていない",
      "UXとIAでの使い方と不足時の戻り先を示した",
    ],
    analysis: uxAnalysisChecklistItemTexts,
    definition: uxDefinitionChecklistItemTexts,
  };
  if (!Object.hasOwn(items, kind)) throw new Error("unknown_ux_checklist_kind");
  return items[kind];
}
/**
 * UxのChecklist不備を文書別診断へ変換する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace ARCH-000008
 */
export function uxChecklistIssues(
  document: UxDocument,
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
      kind: `artifact.ux.${reason}`,
      reason,
      targetIdentity,
      location: { path: document.source.path },
      details: { checklistFailure: failure },
    },
  ];
}

/**
 * UX内部の投影・入力・被覆・関係閉包を比較する。
 * @responsibility 解析済みIssueと取得済み値の比較結果を既存順で返す。
 * @trace ARCH-000008
 * @input request: 呼出し元が既存取得位置で確定したモデル・集合・観測事実。
 * @returns 局所Issueの継承と整合Issue。全品質Passは意味しない。
 * @precondition 観測と取得範囲は呼出し元が所有する。
 * @postcondition 入力を変更せず、本文・Filesystemを再取得しない。
 * @effect N/A: 同期的な値比較。
 * @failure 未対応種別は拒否し、比較例外を伝播する。
 * @invariant 局所Issue優先・重複抑止・出現順と既存Map条件を保持する。
 * @boundary 同一Process内のUX意味検査。
 * @security 認可・実在・工程完成を発行しない。
 * @concurrency N/A: 共有可変状態なし。
 */
export function inspectUxConsistency(
  request: UxConsistencyRequest,
): readonly DocumentIssue[] {
  switch (request.kind) {
    case "ux_analysis_coverage": {
      const { index, expectedRequirementIds, actualRequirementIds } = request;
      return expectedRequirementIds.size !== actualRequirementIds.size ||
        [...expectedRequirementIds].some((id) => !actualRequirementIds.has(id))
        ? [
            {
              kind: "artifact.ux.analysis-coverage-mismatch",
              targetIdentity: index.source.path,
              location: { path: index.source.path },
              reason: "analysis-coverage-mismatch",
              details: {},
            },
          ]
        : [];
    }
    case "ux_definition_coverage": {
      const { index, actualIds } = request;
      return index.ids.size !== actualIds.size ||
        [...index.ids].some((id) => !actualIds.has(id))
        ? [
            {
              kind: "artifact.ux.definition-coverage-mismatch",
              targetIdentity: index.source.path,
              location: { path: index.source.path },
              reason: "definition-coverage-mismatch",
              details: {},
            },
          ]
        : [];
    }
    case "ux_projection": {
      const p = request.projection;
      return p.selectedSection === null ||
        p.projectedKeys.length !== p.projectedIds.size ||
        p.projectedIds.size !== request.canonicalIds.size ||
        [...request.canonicalIds].some((id) => !p.projectedIds.has(id))
        ? [
            {
              kind: "artifact.ux.cross-projection-incomplete",
              targetIdentity: p.source.path,
              location: { path: p.source.path },
              reason: "cross-projection-incomplete",
              details: {},
            },
          ]
        : [];
    }
    case "ux_formal_input": {
      const issues = compareUxFormalInput(
        request.analysis,
        request.observation,
      );
      const known = request.observation.requirementConditionIds;
      const used = request.analysis.conditionIds;
      if (
        issues.length > 0 ||
        known === undefined ||
        (known.size === used.size && [...known].every((id) => used.has(id)))
      )
        return issues;
      return [
        {
          kind: "artifact.ux.analysis-condition-coverage-mismatch",
          targetIdentity: request.analysis.expectedIdentity,
          location: { path: request.analysis.source.path },
          reason: "analysis-condition-coverage-mismatch",
          details: {},
        },
      ];
    }
    case "ux_analysis_registration": {
      const issues = [...request.analysis.issues];
      const registryLinkCount =
        request.index.source.content.split(
          `Analysis/${request.analysis.result.expectedIdentity}/ux_analysis.md`,
        ).length - 1;
      if (
        registryLinkCount !== 1 &&
        !issues.some((i) => i.kind === "artifact.ux.analysis-contract-invalid")
      )
        issues.unshift({
          kind: "artifact.ux.analysis-contract-invalid",
          targetIdentity: request.analysis.result.expectedIdentity,
          location: { path: request.analysis.result.source.path },
          reason: "analysis-contract-invalid",
          details: {},
        });
      return issues;
    }
    case "ux_relations":
      return compareUxRelations(request);
    default:
      throw new TypeError("ux_consistency_kind_invalid");
  }
}

/**
 * UXとJourneyの関係集合の閉包を検査する。
 * @responsibility 用途ごとに異なる非空条件と双方向包含を既存順で照合する。
 * @trace ARCH-000008
 * @input request: 二成果物の位置、入口・分析・Journeyモデル。
 * @returns UX、Journeyの順序付き中立Issue列。
 * @precondition 呼出し元が本文解析と旧Root観測を完了している。
 * @postcondition UXはID非空、Journeyは関係非空を要求し、既存のSet比較を維持する。
 * @effect N/A: 取得済み集合と局所配列だけを扱う同期検査。
 * @failure 集合操作の例外を伝播し不足を補完しない。
 * @invariant 両用途の空条件を一つへ丸めず、Issue順と位置を維持する。
 * @boundary N/A: 同一Process内の意味集合検査。
 * @security 集合一致を品質全体の成立・認可へ昇格しない。
 * @concurrency N/A: 共有状態を変更しない。
 */
function compareUxRelations(
  request: Extract<UxConsistencyRequest, { kind: "ux_relations" }>,
): readonly DocumentIssue[] {
  const { uxIndexPath, experienceMapPath } = request;
  const canonicalUxIds = request.index.ids;
  const canonicalRelationPairs = request.index.requirementRelations;
  const analysisRelationPairs = new Set(
    request.analyses.flatMap((model) => [...model.requirementRelations]),
  );
  const canonicalJourneyPairs =
    request.experienceMap?.requirementRelations ?? new Set<string>();
  const analysisJourneyPairs = new Set(
    request.analyses.flatMap((model) => [...model.journeyRelations]),
  );
  const mapHeadings = request.experienceMap?.journeyHeadings;
  const scenes = request.experienceMap?.scenes;
  const lacksJourneyHeading = request.analyses.some((analysis) =>
    [...analysis.journeyRelations].some(
      (pair) =>
        !mapHeadings?.has(pair.slice(analysis.expectedIdentity.length + 1)),
    ),
  );
  const issues: DocumentIssue[] = [];
  if (
    canonicalUxIds.size === 0 ||
    [...canonicalRelationPairs].some(
      (pair) => !analysisRelationPairs.has(pair),
    ) ||
    [...analysisRelationPairs].some((pair) => !canonicalRelationPairs.has(pair))
  )
    issues.push({
      kind: "artifact.ux.outcome-relation-closure-mismatch",
      targetIdentity: uxIndexPath,
      location: { path: uxIndexPath },
      reason: "outcome-relation-closure-mismatch",
      details: {},
    });
  const invalidJourneys =
    scenes || request.format === "current"
      ? !scenes ||
        scenes.length === 0 ||
        new Set(scenes.map(({ anchor }) => anchor)).size !== scenes.length ||
        scenes.some(({ linkedSceneAnchors }) =>
          linkedSceneAnchors.some(
            (anchor) => !scenes.some((scene) => scene.anchor === anchor),
          ),
        ) ||
        request.analyses.some((analysis) => {
          const prefix = `${analysis.expectedIdentity}|`;
          const reachable = new Set<string>();
          const unknown = [...analysis.journeyRelations].some((pair) => {
            const matching = scenes.filter(
              ({ title }) => `${prefix}${title}` === pair,
            );
            const scene = matching[0];
            if (matching.length !== 1 || !scene) return true;
            const ids = [
              ...scene.definitionIds,
              ...scenes.flatMap((candidate) =>
                scene.linkedSceneAnchors.includes(candidate.anchor)
                  ? candidate.definitionIds
                  : [],
              ),
            ];
            for (const id of ids) reachable.add(`${prefix}${id}`);
            return (
              analysis.requirementRelations.size > 0 &&
              !ids.some((id) =>
                analysis.requirementRelations.has(`${prefix}${id}`),
              )
            );
          });
          return (
            unknown ||
            [...analysis.requirementRelations].some(
              (pair) => !reachable.has(pair),
            )
          );
        })
      : canonicalJourneyPairs.size === 0 ||
        lacksJourneyHeading ||
        [...canonicalJourneyPairs].some(
          (pair) => !analysisJourneyPairs.has(pair),
        ) ||
        [...analysisJourneyPairs].some(
          (pair) => !canonicalJourneyPairs.has(pair),
        );
  if (invalidJourneys)
    issues.push({
      kind: "artifact.ux.journey-relation-closure-mismatch",
      targetIdentity: experienceMapPath,
      location: { path: experienceMapPath },
      reason: "journey-relation-closure-mismatch",
      details:
        scenes === undefined && request.format !== "current"
          ? {}
          : { source: "scene_links" },
    });
  if (request.format === "current" && request.experienceMap)
    issues.push(
      ...compareUxSceneCoverage(
        request.experienceMap,
        canonicalUxIds,
        request.personas?.personaIds,
      ),
    );
  return issues;
}

/**
 * 体験マップの場面にある既存のリンクから定義・利用者像の網羅と両方向の接続を照合する。
 * @trace ARCH-000008
 */
function compareUxSceneCoverage(
  map: NonNullable<
    Extract<UxConsistencyRequest, { kind: "ux_relations" }>["experienceMap"]
  >,
  registered: ReadonlySet<string>,
  personaIds: readonly string[] | undefined,
): DocumentIssue[] {
  const scenes = map.scenes ?? [];
  const issues: DocumentIssue[] = [];
  const ids = new Set(scenes.flatMap(({ definitionIds }) => definitionIds));
  if (
    scenes.length === 0 ||
    scenes.some(({ definitionIds }) => definitionIds.length === 0) ||
    ids.size !== registered.size ||
    [...ids].some((id) => !registered.has(id))
  )
    issues.push({
      kind: "artifact.ux.cross-projection-incomplete",
      targetIdentity: map.source.path,
      location: { path: map.source.path },
      reason: "cross-projection-incomplete",
      details: { source: "scene_links" },
    });
  if (personaIds === undefined) return issues;
  const personaIndex = map.personaIndex ?? [];
  const declared = new Set(personaIds);
  const indexed = new Set(personaIndex.map(({ personaId }) => personaId));
  const indexPairs = personaIndex.flatMap(({ personaId, sceneAnchors }) =>
    sceneAnchors.map((anchor) => `${personaId}|${anchor}`),
  );
  const scenePairs = scenes.flatMap(({ anchor, personaIds }) =>
    personaIds.map((id) => `${id}|${anchor}`),
  );
  const listed = new Set(indexPairs);
  const actual = new Set(scenePairs);
  if (
    declared.size === 0 ||
    declared.has("") ||
    declared.size !== personaIds.length ||
    indexed.size !== personaIndex.length ||
    indexed.size !== declared.size ||
    [...indexed].some((id) => !declared.has(id)) ||
    personaIndex.some(({ sceneAnchors }) => sceneAnchors.length === 0) ||
    scenePairs.length === 0 ||
    scenes.some(({ personaIds }) => personaIds.length === 0) ||
    listed.size !== indexPairs.length ||
    actual.size !== scenePairs.length ||
    listed.size !== actual.size ||
    [...listed].some((pair) => !actual.has(pair))
  )
    issues.push({
      kind: "artifact.ux.persona-scene-coverage-mismatch",
      targetIdentity: map.source.path,
      location: { path: map.source.path },
      reason: "persona-scene-coverage-mismatch",
      details: {},
    });
  return issues;
}

/**
 * UX分析の正式入力Headerと観測済み事実を照合する。
 * @responsibility 可視Header・期待リンク・生本文の補完禁止を限定Issueへ変換する。
 * @trace ARCH-000008
 * @input model: Parserが捕捉したUX分析モデル。observation: 呼出し元による既存参照観測の六事実。
 * @returns 正式入力不正の中立Issue、または空列。
 * @precondition 呼出し元が定義read・参照解決・境界確認を完了している。
 * @postcondition ParserがFence除去→Comment除去と生本文禁止条件から捕捉した結果を評価し、本文を再解析しない。
 * @effect N/A: 既読本文と局所値だけを扱う同期検査。
 * @failure 解析例外を伝播し観測不足を補完しない。
 * @invariant Path実在や認可を再判定せず、正式入力診断を本文診断と分離する。
 * @boundary 参照観測の事実と本文意味の境界。
 * @security Boolean(definition)をtrim等で強化せず、確認不能を安全と扱わない。
 * @concurrency N/A: 共有状態を持たない。
 */
function compareUxFormalInput(
  model: UxAnalysisModel,
  observation: UxFormalInputObservation,
): readonly DocumentIssue[] {
  const source = model.source;
  const requirementId = model.expectedIdentity;
  if (
    !observation.definitionHasContent ||
    model.formalInput.headers.length !== 1 ||
    !model.formalInput.expectedLinkMatches ||
    !observation.matchingDefinitionOnly ||
    observation.hasSourceAnalysis ||
    observation.hasInvalidDiscoveryTarget ||
    observation.hasInvalidEntity ||
    observation.hasUnsafeTarget ||
    model.formalInput.forbiddenDeclaration
  )
    return [
      {
        kind: "artifact.ux.requirement-formal-input-invalid",
        targetIdentity: requirementId,
        location: { path: source.path },
        reason: "requirement-formal-input-invalid",
        details: {},
      },
    ];
  return [];
}
