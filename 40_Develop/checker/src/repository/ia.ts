/**
 * ia成果物のRepository観測とDomain検査接続を所有する。
 * @responsibility 対象列挙・実在確認・読取り・部分診断の追記を従来順で行う。
 * @trace ARCH-000001
 */

import fs from "node:fs";
import path from "node:path";
import {
  type IaAnalysisModel,
  type UxJourneyDefinition,
  type IaDefinitionModel,
  inspectIaConsistency,
  inspectIaRegister,
  readIaRows,
  parseIaAnalysis,
  parseIaDefinition,
  parseIaIndex,
  parseIaObjectRelation,
  parseIaStateVisibility,
  parseIaStructureNavigation,
} from "@qual-lab/crdd-document-model";
import { mapIaDomainIssueToFinding } from "../report/convert.ts";
import type { DocumentFinding } from "../report/types.ts";
import { lstatIfPresent } from "../repository/observe.ts";
/**
 * IAの登録と受信先ごとの移行を区別する。
 * @responsibility 新台帳では採用と移行の両方があるIDだけを受信側の分母にする。
 * @trace ARCH-000001
 * @input root: リポジトリ、receiver: 引き渡し先。
 * @returns 移行済み集合。再編前の形式は未指定。
 * @precondition リポジトリの境界は呼出側が確認済み。
 * @postcondition 履歴を現行の分母に加えない。
 * @effect 台帳を同期読取りする。
 * @failure 読取りエラーは伝播する。
 * @invariant 個別定義の存在から移行を推定しない。
 * @boundary 工程入口の版選択。
 * @security 文書内のリンクを開かない。
 * @concurrency 読取りごとに集合を返す。
 */
export function transferredIaIds(root: string, receiver: "UI" | "SPEC") {
  const file = path.join(root, "03_IA", "01_Information_Architecture.md");
  if (!lstatIfPresent(file)?.isFile()) return undefined;
  const source = fs.readFileSync(file, "utf8");
  if (
    !source.includes("移行先（承認済み）") &&
    !lstatIfPresent(path.join(root, "03_IA", "05_Information_Map.md"))?.isFile()
  )
    return undefined;
  const ids = new Set<string>();
  const seen = new Set<string>();
  for (const row of readIaRows(source)) {
    const key = row[0]?.match(/\[(IA-\d{6})\]/u)?.[1];
    if (!key) continue;
    if (seen.has(key)) {
      ids.delete(key);
      continue;
    }
    seen.add(key);
    if (
      row.length === 4 &&
      row[1] &&
      row[2] === "採用" &&
      row[0] ===
        '<a id="' +
          key.toLowerCase() +
          '"></a>[' +
          key +
          "](Definitions/" +
          key +
          "/ia_definition.md)" &&
      /^(?:UI|SPEC|品質分析)(?:、(?:UI|SPEC|品質分析))*$/u.test(row[3] ?? "") &&
      row[3]?.split("、").includes(receiver)
    )
      ids.add(key);
  }
  return ids;
}

/**
 * ia成果物を観測し、本文・関係の意味をDomainへ渡す。
 * @responsibility 工程固有の観測順・短絡・再読取りと診断の配送を所有する。
 * @trace ARCH-000001
 * @input root: 検査Root。repositoryMode: 既存の適用モード。findings: 呼出し元が所有する追記先。
 * @returns N/A: 診断をfindingsへ出現順に追記する。
 * @precondition Rootと適用モードは呼出し元が観測済みである。
 * @postcondition 本文意味を再実装せず、観測済み値をDomainへ渡す。
 * @effect Filesystemを同期読取りし、局所の診断配列へ追記する。保存・外部送信なし。
 * @failure 観測・解析例外は伝播し、それまでの診断を破棄・正常化しない。
 * @invariant 不存在時の省略、途中return、同File再読取り、診断順を維持する。
 * @boundary Repository観測とDomain本文モデルの境界。
 * @security 新しいRoot、Authority、Reader、Snapshot、Registryを作らない。
 * @concurrency 同じ起動内の同期観測。共有Lock・永続状態は持たない。
 */
export function inspectIaRepository(
  root: string,
  repositoryMode: string,
  findings: DocumentFinding[],
  adoptedUx?: ReadonlySet<string>,
  journeys: ReadonlyMap<string, UxJourneyDefinition> = new Map(),
  registeredJourneys: ReadonlyMap<string, UxJourneyDefinition> = journeys,
): void {
  const add = (severity: string, code: string, file: string, message: string) =>
    findings.push({ severity, code, path: file, message });
  const relative = (file: string) =>
    path.relative(root, file).replaceAll("\\", "/") || ".";
  const read = (file: string) => fs.readFileSync(file, "utf8");

  if (repositoryMode !== "official") return;
  const uxDefinitionsRoot = path.join(root, "02_UX", "Definitions");
  const iaIndexPath = path.join(
    root,
    "03_IA",
    "01_Information_Architecture.md",
  );
  const iaAnalysisRoot = path.join(root, "03_IA", "Analysis");
  const iaDefinitionsRoot = path.join(root, "03_IA", "Definitions");
  if (!lstatIfPresent(iaIndexPath)?.isFile()) return;

  const sections = [
    "01_Information_Architecture.md",
    "02_Information_Model.md",
    "03_Information_Lifecycle.md",
    "04_Information_Relationships.md",
    "05_Information_Map.md",
  ];
  const separate =
    sections
      .slice(4)
      .some((name) =>
        lstatIfPresent(path.join(root, "03_IA", name))?.isFile(),
      ) ||
    lstatIfPresent(
      path.join(root, "template", "03_IA", "05_Information_Map.md"),
    )?.isFile() ||
    read(iaIndexPath).includes("移行先（承認済み）");
  let targets: ReadonlyMap<string, string> | undefined;
  if (separate) {
    for (const template of [false, true]) {
      const base = path.join(root, template ? "template" : "", "03_IA");
      const files = new Map<string, string>();
      const collect = (file: string) => {
        const full = path.join(base, file);
        if (lstatIfPresent(full)?.isFile()) files.set(file, read(full));
      };
      for (const name of sections) collect(name);
      const dir = path.join(base, "Definitions");
      if (lstatIfPresent(dir)?.isDirectory())
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (
            !entry.isDirectory() ||
            !/^(IA|LIF|REL|MAP)-(?:\d{6}|XXXXXX)$/u.test(entry.name)
          )
            continue;
          const prefix = entry.name.split("-")[0]?.toLowerCase();
          const file =
            "Definitions/" + entry.name + "/" + prefix + "_definition.md";
          collect(file);
          if (!files.has(file))
            add(
              "error",
              "ia-cross-artifact-missing",
              relative(path.join(base, file)),
              "個別定義がありません。",
            );
        }
      if (!template && lstatIfPresent(uxDefinitionsRoot)?.isDirectory()) {
        for (const entry of fs.readdirSync(uxDefinitionsRoot, {
          withFileTypes: true,
        })) {
          if (!entry.isDirectory() || !/^(UC|UX|CH)-\d{6}$/u.test(entry.name))
            continue;
          const kind = entry.name.startsWith("CH-")
            ? "channel"
            : entry.name.slice(0, 2).toLowerCase();
          collect(
            "../02_UX/Definitions/" +
              entry.name +
              "/" +
              kind +
              "_definition.md",
          );
        }
      }
      const registry = inspectIaRegister(files, template);
      if (!template) targets = registry.paths;
      for (const { file, reason } of registry.issues)
        add(
          "error",
          !files.has(file)
            ? "ia-cross-artifact-missing"
            : template
              ? "ia-template-checklist-invalid"
              : reason.startsWith("Checklist")
                ? "ia-artifact-checklist-invalid"
                : "ia-definition-contract-invalid",
          relative(path.join(base, file)),
          reason,
        );
    }
    for (const k of ["UC", "UX", "CH"]) {
      const identity = k + "-XXXXXX";
      const file = path.join(
        root,
        "template",
        "03_IA",
        "Analysis",
        identity,
        "ia_analysis.md",
      );
      if (!lstatIfPresent(file)?.isFile()) {
        add(
          "error",
          "ia-reconstruction-template-missing",
          relative(file),
          "分析ひな型がありません。",
        );
        continue;
      }
      for (const issue of inspectIaConsistency({
        kind: "ia_input_analysis",
        identity,
        template: true,
        source: { path: relative(file), content: read(file) },
      }))
        findings.push(mapIaDomainIssueToFinding(issue));
    }
  }
  const iaCrossArtifacts = [
    [iaIndexPath, "index"],
    [
      path.join(root, "03_IA", "02_Object_and_Relation_Model.md"),
      "object_relation",
    ],
    [
      path.join(root, "03_IA", "03_Information_Structure_and_Navigation.md"),
      "structure_navigation",
    ],
    [
      path.join(root, "03_IA", "04_State_Visibility_and_Responsibility.md"),
      "state_visibility",
    ],
  ] as const;
  if (!separate) {
    const requiredTemplates = [
      path.join(root, "template", "03_IA", "01_Information_Architecture.md"),
      path.join(root, "template", "03_IA", "02_Object_and_Relation_Model.md"),
      path.join(
        root,
        "template",
        "03_IA",
        "03_Information_Structure_and_Navigation.md",
      ),
      path.join(
        root,
        "template",
        "03_IA",
        "04_State_Visibility_and_Responsibility.md",
      ),
      path.join(
        root,
        "template",
        "03_IA",
        "Analysis",
        "UC-XXXXXX",
        "ia_analysis.md",
      ),
      path.join(
        root,
        "template",
        "03_IA",
        "Analysis",
        "UX-XXXXXX",
        "ia_analysis.md",
      ),
      path.join(
        root,
        "template",
        "03_IA",
        "Definitions",
        "IA-XXXXXX",
        "ia_definition.md",
      ),
    ];
    for (const templatePath of requiredTemplates)
      if (!lstatIfPresent(templatePath)?.isFile())
        add(
          "error",
          "ia-reconstruction-template-missing",
          relative(templatePath),
          "The official IA profile must include root, cross-cutting, analysis, and definition templates.",
        );
    const templateChecklistContracts = [
      [requiredTemplates[0], "index"],
      [requiredTemplates[1], "object_relation"],
      [requiredTemplates[2], "structure_navigation"],
      [requiredTemplates[3], "state_visibility"],
      [requiredTemplates[4], "ux_input"],
      [requiredTemplates[5], "journey_input"],
      [requiredTemplates[6], "definition"],
    ] as const;
    for (const [templatePath, kind] of templateChecklistContracts) {
      if (!lstatIfPresent(templatePath)?.isFile()) continue;
      const source = {
        path: relative(templatePath),
        content: read(templatePath),
      };
      if (kind === "ux_input" || kind === "journey_input") {
        for (const issue of inspectIaConsistency({
          kind: "ia_input_analysis",
          identity: kind === "ux_input" ? "UC-XXXXXX" : "UX-XXXXXX",
          source,
          template: true,
        }))
          findings.push(mapIaDomainIssueToFinding(issue));
        continue;
      }
      const parsed =
        kind === "index"
          ? parseIaIndex(source, { mode: "template" })
          : kind === "object_relation"
            ? parseIaObjectRelation(source, { mode: "template" })
            : kind === "structure_navigation"
              ? parseIaStructureNavigation(source, { mode: "template" })
              : kind === "state_visibility"
                ? parseIaStateVisibility(source, { mode: "template" })
                : parseIaDefinition(source, "IA-XXXXXX", { mode: "template" });
      const checklistError = parsed.result.checklistContract.failure;
      if (checklistError)
        add(
          "error",
          "ia-template-checklist-invalid",
          relative(templatePath),
          `The IA template must provide the exact visible unevaluated checklist (${checklistError}).`,
        );
    }

    for (const [artifactPath, kind] of iaCrossArtifacts) {
      if (!lstatIfPresent(artifactPath)?.isFile()) {
        add(
          "error",
          "ia-cross-artifact-missing",
          relative(artifactPath),
          "The official IA profile must keep the index and three cross-cutting projections.",
        );
        continue;
      }
      const source = {
        path: relative(artifactPath),
        content: read(artifactPath),
      };
      const parsed =
        kind === "index"
          ? parseIaIndex(source, { mode: "evaluated" })
          : kind === "object_relation"
            ? parseIaObjectRelation(source, { mode: "evaluated" })
            : kind === "structure_navigation"
              ? parseIaStructureNavigation(source, { mode: "evaluated" })
              : parseIaStateVisibility(source, { mode: "evaluated" });
      const checklistError = parsed.result.checklistContract.failure;
      if (checklistError)
        add(
          "error",
          "ia-artifact-checklist-invalid",
          relative(artifactPath),
          `The current IA artifact must record the exact assessed checklist (${checklistError}).`,
        );
    }
  }
  for (const sharedEvidenceRoot of [
    path.join(root, "05_SPEC", "Evidence"),
    path.join(root, "template", "05_SPEC", "Evidence"),
  ])
    if (lstatIfPresent(sharedEvidenceRoot)?.isDirectory())
      add(
        "error",
        "spec-shared-evidence-root-forbidden",
        relative(sharedEvidenceRoot),
        "SPEC-specific evidence belongs under its SPEC ID; cross-SPEC execution evidence belongs to Change or Release.",
      );

  const uxIds = new Set<string>();
  const registeredOutcomes = new Set<string>();
  if (lstatIfPresent(uxDefinitionsRoot)?.isDirectory())
    for (const entry of fs.readdirSync(uxDefinitionsRoot, {
      withFileTypes: true,
    }))
      if (
        entry.isDirectory() &&
        /^UC-[0-9]{6}$/u.test(entry.name) &&
        lstatIfPresent(
          path.join(uxDefinitionsRoot, entry.name, "uc_definition.md"),
        )?.isFile()
      ) {
        registeredOutcomes.add(entry.name);
        if (!adoptedUx || adoptedUx.has(entry.name)) uxIds.add(entry.name);
      }

  const iaIndexModel = parseIaIndex({
    path: relative(iaIndexPath),
    content: read(iaIndexPath),
  }).result;
  const readDesign = (name: string) => {
    const file = path.join(root, "03_IA", name);
    return lstatIfPresent(file)?.isFile() ? read(file) : "";
  };
  const designSources = {
    targets,
    IA: readDesign("02_Information_Model.md"),
    LIF: readDesign("03_Information_Lifecycle.md"),
    REL: readDesign("04_Information_Relationships.md"),
  };
  const iaAnalyses = new Map<string, IaAnalysisModel>();
  const actualAnalysisIds = new Set<string>();
  const actualJourneys = new Set<string>();
  if (lstatIfPresent(iaAnalysisRoot)?.isDirectory()) {
    for (const entry of fs.readdirSync(iaAnalysisRoot, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory() || !/^(?:UC|UX|CH)-[0-9]{6}$/u.test(entry.name))
        continue;
      const analysisPath = path.join(
        iaAnalysisRoot,
        entry.name,
        "ia_analysis.md",
      );
      if (!lstatIfPresent(analysisPath)?.isFile()) continue;
      const source = {
        path: relative(analysisPath),
        content: read(analysisPath),
      };
      const id = entry.name;
      let analysisModel = id.startsWith("UC-")
        ? parseIaAnalysis(source, id)
        : null;
      if (separate || !analysisModel?.result.receivedMeaning.length) {
        const issues = inspectIaConsistency({
          kind: "ia_input_analysis",
          identity: id,
          source,
          outcomes: registeredOutcomes,
          designSources,
          journeys: registeredJourneys,
          journey: registeredJourneys.get(id),
        });
        for (const issue of issues)
          findings.push(mapIaDomainIssueToFinding(issue));
        // 候補の分析も本文を検査する。移行の網羅性には採用した入力だけを数える。
        if (!issues.length && journeys.has(id)) actualJourneys.add(id);
        if (!issues.length && uxIds.has(id)) actualAnalysisIds.add(id);
        // 現行の網羅性には含めず、旧個別定義との対応だけを同じUXで検査する。
        if (separate || !analysisModel?.result.referencesFixedAnalysis)
          continue;
        const fixed = path.join(iaAnalysisRoot, id, "ia_analysis.fixed.md");
        if (!lstatIfPresent(fixed)?.isFile()) {
          add(
            "error",
            "ia-cross-artifact-missing",
            relative(fixed),
            "旧個別定義が参照する分析がありません。",
          );
          continue;
        }
        analysisModel = parseIaAnalysis(
          { path: relative(fixed), content: read(fixed) },
          id,
        );
      }
      iaAnalyses.set(id, analysisModel.result);
      for (const issue of analysisModel.issues) {
        const finding = mapIaDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }
  }
  for (const issue of inspectIaConsistency({
    kind: "ia_analysis_coverage",
    expectedIds: uxIds,
    actualIds: actualAnalysisIds,
    sourcePath: relative(iaIndexPath),
  })) {
    const finding = mapIaDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  for (const issue of inspectIaConsistency({
    kind: "ia_journey_coverage",
    expectedIds: new Set(journeys.keys()),
    actualIds: actualJourneys,
    sourcePath: relative(iaIndexPath),
  }))
    findings.push(mapIaDomainIssueToFinding(issue));
  if (separate) return;
  const actualIaIds = new Set<string>();
  const iaDefinitions: IaDefinitionModel[] = [];
  if (lstatIfPresent(iaDefinitionsRoot)?.isDirectory()) {
    for (const entry of fs.readdirSync(iaDefinitionsRoot, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory() || !/^IA-[0-9]{6}$/u.test(entry.name)) continue;
      const definitionPath = path.join(
        iaDefinitionsRoot,
        entry.name,
        "ia_definition.md",
      );
      if (!lstatIfPresent(definitionPath)?.isFile()) continue;
      actualIaIds.add(entry.name);
      const definitionModel = parseIaDefinition(
        { path: relative(definitionPath), content: read(definitionPath) },
        entry.name,
      );
      iaDefinitions.push(definitionModel.result);
      for (const issue of inspectIaConsistency({
        kind: "ia_definition",
        definition: definitionModel,
        analyses: iaAnalyses,
      })) {
        const finding = mapIaDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }
  }
  for (const issue of inspectIaConsistency({
    kind: "ia_index_coverage",
    index: iaIndexModel,
    actualIds: actualIaIds,
    sourcePath: relative(iaIndexPath),
  })) {
    const finding = mapIaDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  for (const [crossPath] of iaCrossArtifacts.slice(1)) {
    if (!lstatIfPresent(crossPath)?.isFile()) continue;
    for (const issue of inspectIaConsistency({
      kind: "ia_projection",
      projection: parseIaObjectRelation({
        path: relative(crossPath),
        content: read(crossPath),
      }).result.projection,
      actualIds: actualIaIds,
    })) {
      const finding = mapIaDomainIssueToFinding(issue);
      add(finding.severity, finding.code, finding.path, finding.message);
    }
  }
  for (const issue of inspectIaConsistency({
    kind: "ia_relations",
    index: iaIndexModel,
    analyses: [...iaAnalyses.values()],
    definitions: iaDefinitions,
    sourcePath: relative(iaIndexPath),
  })) {
    const finding = mapIaDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
}
