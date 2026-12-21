/**
 * discovery-ux成果物のRepository観測とDomain検査接続を所有する。
 * @responsibility 対象列挙・実在確認・読取り・部分診断の追記を従来順で行う。
 * @trace ARCH-000001
 */

import fs from "node:fs";
import path from "node:path";
import {
  inspectDiscoveryCoverage,
  inspectUxConsistency,
  parseDiscoveryAnalysis,
  parseDiscoveryDefinition,
  parseDiscoveryIndex,
  parseUxAnalysis,
  parseUxDefinition,
  type UxDefinitionModel,
  parseUxDomainUnderstanding,
  parseUxJourneyMap,
  parseUxJourneyDefinition,
  type UxJourneyDefinition,
  parseUxIndex,
  parseUxPersonas,
  type UxAnalysisModel,
} from "@qual-lab/crdd-document-model";
import {
  mapDiscoveryDomainIssueToFinding,
  mapUxDomainIssueToFinding,
} from "../report/convert.ts";
import type { DocumentFinding } from "../report/types.ts";
import { lstatIfPresent, samePath } from "../repository/observe.ts";
import type { LocalLinkResolution } from "../repository/types.ts";
import type { createDocumentReferenceReader } from "./references.ts";

/**
 * discovery-ux成果物を観測し、本文・関係の意味をDomainへ渡す。
 * @responsibility 工程固有の観測順・短絡・再読取りと診断の配送を所有する。
 * @trace ARCH-000001
 * @input root: 検査Root。repositoryMode: 既存の適用モード。findings: 呼出し元が所有する追記先。
 * @returns 台帳と定義が一致した採用ID。検査の適用外はundefined。
 * @precondition Rootと適用モードは呼出し元が観測済みである。
 * @postcondition 本文意味を再実装せず、観測済み値をDomainへ渡す。
 * @effect Filesystemを同期読取りし、局所の診断配列へ追記する。保存・外部送信なし。
 * @failure 観測・解析例外は伝播し、それまでの診断を破棄・正常化しない。
 * @invariant 不存在時の省略、途中return、同File再読取り、診断順を維持する。
 * @boundary Repository観測とDomain本文モデルの境界。
 * @security 新しいRoot、Authority、Reader、Snapshot、Registryを作らない。
 * @concurrency 同じ起動内の同期観測。共有Lock・永続状態は持たない。
 */
export function inspectDiscoveryUxRepository(
  root: string,
  repositoryMode: string,
  findings: DocumentFinding[],
  resolveLocalTarget: ReturnType<
    typeof createDocumentReferenceReader
  >["resolveLocalTarget"],
):
  | Readonly<{
      requirements: ReadonlySet<string>;
      outcomes: ReadonlySet<string>;
      journeys: ReadonlyMap<string, UxJourneyDefinition>;
      registeredJourneys: ReadonlyMap<string, UxJourneyDefinition>;
    }>
  | undefined {
  const add = (severity: string, code: string, file: string, message: string) =>
    findings.push({ severity, code, path: file, message });
  const relative = (file: string) =>
    path.relative(root, file).replaceAll("\\", "/") || ".";
  const read = (file: string) => fs.readFileSync(file, "utf8");

  if (repositoryMode !== "official") return;
  const discoveryPath = path.join(
    root,
    "01_Discovery",
    "01_Product_Discovery.md",
  );
  const uxIndexPath = path.join(root, "02_UX", "01_User_Experience.md");
  const discoveryDefinitionsRoot = path.join(
    root,
    "01_Discovery",
    "Definitions",
  );
  const discoveryAnalysisRoot = path.join(root, "01_Discovery", "Analysis");
  const requirementsRoot = path.join(root, "02_UX", "Analysis");
  const uxDefinitionsRoot = path.join(root, "02_UX", "Definitions");
  const personasPath = path.join(root, "02_UX", "02_Personas.md");
  const journeyMapPath = path.join(root, "02_UX", "03_Journey_Map.md");
  for (const [artifactPath, artifactKind] of [
    [uxIndexPath, "index"],
    [path.join(root, "template", "02_UX", "01_User_Experience.md"), "template"],
  ] as const) {
    if (!lstatIfPresent(artifactPath)?.isFile()) continue;
    const source = {
      path: relative(artifactPath),
      content: read(artifactPath),
    };
    const model = parseUxIndex(source, {
      mode: artifactKind === "template" ? "template" : "evaluated",
    }).result;
    if (model.forbiddenDownstream)
      add(
        "error",
        "ux-downstream-handoff-invalid",
        relative(artifactPath),
        "UX must hand off formally to IA, accompany Quality Analysis / UX, and leave UI/SPEC as post-IA contract relations; it must not hand off directly to Architecture or Verification.",
      );
    else if (!model.handoffContract.valid)
      add(
        "error",
        "ux-downstream-handoff-invalid",
        relative(artifactPath),
        "The UX entry must expose IA as its only immediate phase handoff, Quality Analysis / UX as its accompanying analysis, and UI/SPEC as post-IA contract relations without a direct Architecture or Verification target.",
      );
  }
  const hasDiscovery = lstatIfPresent(discoveryPath)?.isFile();
  const hasUx = lstatIfPresent(uxIndexPath)?.isFile();
  if (
    !hasDiscovery &&
    !hasUx &&
    !lstatIfPresent(discoveryDefinitionsRoot) &&
    !lstatIfPresent(discoveryAnalysisRoot) &&
    !lstatIfPresent(uxDefinitionsRoot)
  )
    return;
  if (!hasDiscovery)
    add(
      "error",
      "artifact-decision-state-mismatch",
      relative(discoveryPath),
      "The discovery register is missing; no requirement can be counted as adopted.",
    );
  if (!lstatIfPresent(requirementsRoot)?.isDirectory()) {
    add(
      "error",
      "ux-requirement-analysis-root-missing",
      relative(requirementsRoot),
      "The official UX profile must retain the requirement-analysis root.",
    );
    // 分析の欠落を報告しても、定義と台帳の状態照合を続ける。
  }
  const discoveryRoot = parseDiscoveryIndex({
    path: relative(discoveryPath),
    content: hasDiscovery ? read(discoveryPath) : "",
  });
  for (const issue of discoveryRoot.issues) {
    const finding = mapDiscoveryDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  /** @responsibility 一つの成果に対する台帳と本文の判断を照合する。 @trace ARCH-000001 */
  function matchesState(
    entries: readonly { identity: string; decisionState: string | null }[],
    model: { expectedIdentity: string; decisionState: string | null },
    file: string,
  ): boolean {
    const rows = entries.filter(
      ({ identity }) => identity === model.expectedIdentity,
    );
    if (
      model.decisionState &&
      rows.length === 1 &&
      rows[0]?.decisionState === model.decisionState
    )
      return true;
    add(
      "error",
      "artifact-decision-state-mismatch",
      relative(file),
      `${model.expectedIdentity}: the register and document must each declare the same valid decision state exactly once.`,
    );
    return false;
  }
  const explorations = new Set<string>();
  if (lstatIfPresent(discoveryAnalysisRoot)?.isDirectory()) {
    for (const entry of fs.readdirSync(discoveryAnalysisRoot, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory() || !/^EXP-[0-9]{6}$/u.test(entry.name)) continue;
      const analysisPath = path.join(
        discoveryAnalysisRoot,
        entry.name,
        "exploration.md",
      );
      if (!lstatIfPresent(analysisPath)?.isFile()) continue;
      const analysis = read(analysisPath);
      explorations.add(entry.name);
      const parsed = parseDiscoveryAnalysis(
        { path: relative(analysisPath), content: analysis },
        entry.name,
      );
      matchesState(
        discoveryRoot.result.explorations,
        parsed.result,
        analysisPath,
      );
      for (const issue of parsed.issues) {
        const finding = mapDiscoveryDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }
  }
  for (const { identity } of discoveryRoot.result.explorations) {
    if (!explorations.has(identity))
      add(
        "error",
        "artifact-decision-state-mismatch",
        relative(discoveryPath),
        `${identity}: exploration document missing.`,
      );
  }
  for (const [discoveryTemplatePath, kind] of [
    [
      path.join(root, "template", "01_Discovery", "01_Product_Discovery.md"),
      "index",
    ],
    [
      path.join(
        root,
        "template",
        "01_Discovery",
        "Analysis",
        "EXP-XXXXXX",
        "exploration.md",
      ),
      "analysis",
    ],
    [
      path.join(
        root,
        "template",
        "01_Discovery",
        "Definitions",
        "REQ-XXXXXX",
        "requirement.md",
      ),
      "definition",
    ],
  ] as const) {
    if (!lstatIfPresent(discoveryTemplatePath)?.isFile()) continue;
    const source = {
      path: relative(discoveryTemplatePath),
      content: read(discoveryTemplatePath),
    };
    const parsed =
      kind === "index"
        ? parseDiscoveryIndex(source, { mode: "template" })
        : kind === "analysis"
          ? parseDiscoveryAnalysis(source, "EXP-XXXXXX", { mode: "template" })
          : parseDiscoveryDefinition(source, "REQ-XXXXXX", {
              mode: "template",
            });
    for (const issue of parsed.issues) {
      const finding = mapDiscoveryDomainIssueToFinding(issue);
      add(finding.severity, finding.code, finding.path, finding.message);
    }
  }
  for (const [uxArtifactPath, kind] of [
    [uxIndexPath, "index"],
    [personasPath, "personas"],
    [journeyMapPath, "journey_map"],
    [
      path.join(root, "01_Discovery", "02_Domain_Understanding.md"),
      "domain_understanding",
    ],
  ] as const) {
    if (!lstatIfPresent(uxArtifactPath)?.isFile()) {
      add(
        "error",
        "ux-canonical-projection-missing",
        relative(uxArtifactPath),
        "The official UX profile must retain its index, projections and shared domain analysis.",
      );
      continue;
    }
    const source = {
      path: relative(uxArtifactPath),
      content: read(uxArtifactPath),
    };
    const parsed =
      kind === "index"
        ? parseUxIndex(source, { mode: "evaluated" })
        : kind === "personas"
          ? parseUxPersonas(source, { mode: "evaluated" })
          : kind === "journey_map"
            ? parseUxJourneyMap(source, { mode: "evaluated" })
            : parseUxDomainUnderstanding(source, { mode: "evaluated" });
    const checklistError = parsed.result.checklistContract.failure;
    if (checklistError)
      add(
        "error",
        "ux-checklist-contract-invalid",
        relative(uxArtifactPath),
        `Each canonical UX projection must contain one visible, fully evaluated artifact-specific Checklist (${checklistError}).`,
      );
    if (kind === "domain_understanding" || kind === "journey_map")
      for (const issue of parsed.issues) {
        if (issue.reason.includes("checklist")) continue;
        const finding = mapUxDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
  }
  for (const [uxTemplatePath, kind] of [
    [path.join(root, "template", "02_UX", "01_User_Experience.md"), "index"],
    [path.join(root, "template", "02_UX", "02_Personas.md"), "personas"],
    [path.join(root, "template", "02_UX", "03_Journey_Map.md"), "journey_map"],
    [
      path.join(root, "template", "01_Discovery", "02_Domain_Understanding.md"),
      "domain_understanding",
    ],
    [
      path.join(
        root,
        "template",
        "02_UX",
        "Analysis",
        "REQ-XXXXXX",
        "ux_analysis.md",
      ),
      "analysis",
    ],
    [
      path.join(
        root,
        "template",
        "02_UX",
        "Definitions",
        "UC-XXXXXX",
        "uc_definition.md",
      ),
      "definition",
    ],
    [
      path.join(
        root,
        "template",
        "02_UX",
        "Definitions",
        "UX-XXXXXX",
        "ux_definition.md",
      ),
      "journey_definition",
    ],
  ] as const) {
    if (!lstatIfPresent(uxTemplatePath)?.isFile()) {
      add(
        "error",
        "ux-template-missing",
        relative(uxTemplatePath),
        "The official distribution must retain the required UX templates.",
      );
      continue;
    }
    const source = {
      path: relative(uxTemplatePath),
      content: read(uxTemplatePath),
    };
    const parsed =
      kind === "index"
        ? parseUxIndex(source, { mode: "template" })
        : kind === "personas"
          ? parseUxPersonas(source, { mode: "template" })
          : kind === "journey_map"
            ? parseUxJourneyMap(source, { mode: "template" })
            : kind === "domain_understanding"
              ? parseUxDomainUnderstanding(source, { mode: "template" })
              : kind === "analysis"
                ? parseUxAnalysis(source, "REQ-XXXXXX", {
                    mode: "template",
                  })
                : kind === "journey_definition"
                  ? parseUxJourneyDefinition(source, "UX-XXXXXX", {
                      mode: "template",
                    })
                  : parseUxDefinition(source, "UC-XXXXXX", {
                      mode: "template",
                    });
    const checklistError = parsed.result.checklistContract.failure;
    if (checklistError)
      add(
        "error",
        "ux-checklist-template-invalid",
        relative(uxTemplatePath),
        `Each UX template must expose one visible artifact-specific Checklist with unevaluated items and result guidance (${checklistError}).`,
      );
    if (
      kind === "analysis" ||
      kind === "index" ||
      kind === "domain_understanding" ||
      kind === "journey_map" ||
      kind === "journey_definition" ||
      kind === "definition"
    ) {
      for (const issue of parsed.issues) {
        if (issue.reason.includes("checklist")) continue;
        const finding = mapUxDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }
  }
  const templatePath = path.join(
    root,
    "template",
    "02_UX",
    "Analysis",
    "REQ-XXXXXX",
    "ux_analysis.md",
  );
  if (!lstatIfPresent(templatePath)?.isFile())
    add(
      "error",
      "ux-requirement-analysis-template-missing",
      relative(templatePath),
      "The official distribution must include the UX requirement-analysis template.",
    );
  const discoveryIndex = discoveryRoot.result;
  const adoptedRequirements = new Set<string>();
  const discoveryDefinitionIds = new Set<string>();
  if (lstatIfPresent(discoveryDefinitionsRoot)?.isDirectory()) {
    for (const entry of fs.readdirSync(discoveryDefinitionsRoot, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory() || !/^REQ-[0-9]{6}$/u.test(entry.name)) continue;
      const definitionPath = path.join(
        discoveryDefinitionsRoot,
        entry.name,
        "requirement.md",
      );
      if (!lstatIfPresent(definitionPath)?.isFile()) continue;
      discoveryDefinitionIds.add(entry.name);
      const definition = read(definitionPath);
      const parsed = parseDiscoveryDefinition(
        { path: relative(definitionPath), content: definition },
        entry.name,
      );
      if (
        matchesState(discoveryIndex.entries, parsed.result, definitionPath) &&
        parsed.result.decisionState === "採用"
      ) {
        adoptedRequirements.add(entry.name);
      }
      for (const issue of parsed.issues) {
        const finding = mapDiscoveryDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }
  }
  for (const issue of inspectDiscoveryCoverage(
    discoveryIndex,
    discoveryDefinitionIds,
  )) {
    const finding = mapDiscoveryDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  const actualRequirements = new Set<string>();
  const uxIndex = hasUx ? read(uxIndexPath) : "";
  const uxIndexModel = parseUxIndex({
    path: relative(uxIndexPath),
    content: uxIndex,
  }).result;
  const uxAnalyses: UxAnalysisModel[] = [];
  const journeyMap = lstatIfPresent(journeyMapPath)?.isFile()
    ? parseUxJourneyMap({
        path: relative(journeyMapPath),
        content: read(journeyMapPath),
      }).result
    : null;
  const personas = lstatIfPresent(personasPath)?.isFile()
    ? parseUxPersonas({
        path: relative(personasPath),
        content: read(personasPath),
      }).result
    : undefined;
  const analysisEntries = lstatIfPresent(requirementsRoot)?.isDirectory()
    ? fs.readdirSync(requirementsRoot, { withFileTypes: true })
    : [];
  for (const entry of analysisEntries) {
    if (!entry.isDirectory() || !/^REQ-[0-9]{6}$/u.test(entry.name)) continue;
    const analysisPath = path.join(
      requirementsRoot,
      entry.name,
      "ux_analysis.md",
    );
    if (!lstatIfPresent(analysisPath)?.isFile()) continue;
    actualRequirements.add(entry.name);
    const analysis = read(analysisPath);
    const discoveryDefinitionPath = path.join(
      discoveryDefinitionsRoot,
      entry.name,
      "requirement.md",
    );
    const definition = lstatIfPresent(discoveryDefinitionPath)?.isFile()
      ? read(discoveryDefinitionPath)
      : "";
    const model = parseUxAnalysis(
      { path: relative(analysisPath), content: analysis },
      entry.name,
      { referenceRoot: root },
    );
    const requirementConditionIds = parseDiscoveryDefinition(
      { path: relative(discoveryDefinitionPath), content: definition },
      entry.name,
    ).result.conditionIds;
    const formalInputTargets = model.result.formalInputTargets;
    const analysisTargets = formalInputTargets
      .map(({ target }) => resolveLocalTarget(analysisPath, target))
      .filter(
        (resolved): resolved is LocalLinkResolution => !resolved.external,
      );
    const discoveryDefinitionLinks = analysisTargets.filter((resolved) =>
      /^01_Discovery\/Definitions\/REQ-[0-9]{6}\/requirement\.md$/u.test(
        relative(resolved.target).replaceAll("\\", "/"),
      ),
    );
    const sourceAnalysisLinks = analysisTargets.filter((resolved) =>
      /^01_Discovery\/Analysis\/EXP-[0-9]{6}\/exploration\.md$/u.test(
        relative(resolved.target).replaceAll("\\", "/"),
      ),
    );
    const invalidDiscoveryInputLinks = analysisTargets.filter((resolved) => {
      const normalized = relative(resolved.target).replaceAll("\\", "/");
      return (
        /(?:^|\/)01_Discovery\/(?:Analysis|Definitions)\//u.test(
          resolved.targetText.replaceAll("\\", "/"),
        ) &&
        !/^01_Discovery\/(?:Analysis\/EXP-[0-9]{6}\/exploration\.md|Definitions\/REQ-[0-9]{6}\/requirement\.md)$/u.test(
          normalized,
        )
      );
    });
    for (const issue of inspectUxConsistency({
      kind: "ux_formal_input",
      analysis: model.result,
      observation: {
        definitionHasContent:
          Boolean(definition) && adoptedRequirements.has(entry.name),
        matchingDefinitionOnly:
          discoveryDefinitionLinks.length === 1 &&
          samePath(
            discoveryDefinitionLinks[0]?.target ?? "",
            discoveryDefinitionPath,
          ),
        hasSourceAnalysis: sourceAnalysisLinks.length > 0,
        hasInvalidDiscoveryTarget: invalidDiscoveryInputLinks.length > 0,
        hasInvalidEntity: formalInputTargets.some(
          (target) => target.invalidEntity,
        ),
        hasUnsafeTarget: analysisTargets.some(
          (resolved) =>
            resolved.decodeError ||
            resolved.outsideRoot ||
            resolved.symbolicBoundary,
        ),
        requirementConditionIds,
      },
    })) {
      const finding = mapUxDomainIssueToFinding(issue);
      add(finding.severity, finding.code, finding.path, finding.message);
    }
    for (const issue of inspectUxConsistency({
      kind: "ux_analysis_registration",
      analysis: model,
      index: uxIndexModel,
    })) {
      const finding = mapUxDomainIssueToFinding(issue);
      add(finding.severity, finding.code, finding.path, finding.message);
    }
    uxAnalyses.push(model.result);
  }
  for (const issue of inspectUxConsistency({
    kind: "ux_analysis_coverage",
    index: uxIndexModel,
    expectedRequirementIds: adoptedRequirements,
    actualRequirementIds: actualRequirements,
  })) {
    const finding = mapUxDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  const adoptedOutcomes = new Set<string>();
  const outcomes: UxDefinitionModel[] = [];
  const journeys: UxJourneyDefinition[] = [];
  const uxDefinitionIds = new Set<string>();
  if (lstatIfPresent(uxDefinitionsRoot)?.isDirectory()) {
    for (const entry of fs.readdirSync(uxDefinitionsRoot, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory()) continue;
      if (/^UX-\d{6}$/u.test(entry.name)) {
        const journeyPath = path.join(
          uxDefinitionsRoot,
          entry.name,
          "ux_definition.md",
        );
        if (!lstatIfPresent(journeyPath)?.isFile()) {
          add(
            "error",
            "ux-journey-definition-missing",
            relative(journeyPath),
            "Each UX directory must contain its journey definition.",
          );
          continue;
        }
        const parsed = parseUxJourneyDefinition(
          { path: relative(journeyPath), content: read(journeyPath) },
          entry.name,
        );
        journeys.push(parsed.result);
        for (const issue of parsed.issues) {
          const finding = mapUxDomainIssueToFinding(issue);
          add(finding.severity, finding.code, finding.path, finding.message);
        }
        continue;
      }
      if (!/^UC-[0-9]{6}$/u.test(entry.name)) continue;
      const definitionPath = path.join(
        uxDefinitionsRoot,
        entry.name,
        "uc_definition.md",
      );
      if (!lstatIfPresent(definitionPath)?.isFile()) continue;
      uxDefinitionIds.add(entry.name);
      const definition = read(definitionPath);
      const parsed = parseUxDefinition(
        { path: relative(definitionPath), content: definition },
        entry.name,
      );
      outcomes.push(parsed.result);
      if (
        matchesState(uxIndexModel.entries, parsed.result, definitionPath) &&
        parsed.result.decisionState === "採用"
      )
        adoptedOutcomes.add(entry.name);
      for (const issue of parsed.issues) {
        const finding = mapUxDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }
  }
  for (const issue of inspectUxConsistency({
    kind: "ux_definition_coverage",
    index: uxIndexModel,
    actualIds: uxDefinitionIds,
  })) {
    const finding = mapUxDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  for (const issue of inspectUxConsistency({
    kind: "ux_relations",
    outcomes,
    journeys,
    uxIndexPath: relative(uxIndexPath),
    journeyMapPath: relative(journeyMapPath),
    index: uxIndexModel,
    analyses: uxAnalyses,
    journeyMap,
    ...(personas === undefined ? {} : { personas }),
  })) {
    const finding = mapUxDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  const channelDocs = new Map<string, string>();
  for (const file of [uxIndexPath, journeyMapPath]) {
    if (lstatIfPresent(file)?.isFile())
      channelDocs.set(relative(file), read(file));
  }
  for (const dir of [
    uxDefinitionsRoot,
    requirementsRoot,
    path.join(root, "03_IA", "Analysis"),
  ]) {
    if (
      !lstatIfPresent(path.dirname(dir))?.isDirectory() ||
      !lstatIfPresent(dir)?.isDirectory()
    )
      continue;
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!item.isDirectory()) continue;
      const prefix = item.name.split("-")[0];
      const name =
        dir === requirementsRoot
          ? prefix === "REQ"
            ? "ux_analysis.md"
            : undefined
          : dir === uxDefinitionsRoot
            ? prefix === "CH"
              ? "channel_definition.md"
              : prefix === "UC"
                ? "uc_definition.md"
                : prefix === "UX"
                  ? "ux_definition.md"
                  : undefined
            : ["CH", "UC", "UX"].includes(prefix ?? "")
              ? "ia_analysis.md"
              : undefined;
      if (!name) continue;
      const file = path.join(dir, item.name, name);
      if (lstatIfPresent(file)?.isFile())
        channelDocs.set(relative(file), read(file));
    }
  }
  for (const issue of inspectUxConsistency({
    kind: "ux_channels",
    documents: channelDocs,
  })) {
    const finding = mapUxDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  const adoptedJourneys = new Map<string, UxJourneyDefinition>();
  for (const model of journeys) {
    const rows = uxIndexModel.journeys.filter(
      (row) => row.identity === model.expectedIdentity,
    );
    if (
      model.decisionState === "採用" &&
      rows.length === 1 &&
      rows[0]?.decisionState === "採用"
    )
      adoptedJourneys.set(model.expectedIdentity, model);
  }
  return {
    requirements: adoptedRequirements,
    outcomes: adoptedOutcomes,
    journeys: adoptedJourneys,
    registeredJourneys: new Map(
      journeys.map((item) => [item.expectedIdentity, item]),
    ),
  };
}
