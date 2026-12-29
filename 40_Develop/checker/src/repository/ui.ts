/**
 * ui成果物のRepository観測とDomain検査接続を所有する。
 * @responsibility 対象列挙・実在確認・読取り・部分診断の追記を従来順で行う。
 * @trace ARCH-000001
 */

import { transferredIaIds } from "./ia.ts";
import fs from "node:fs";
import path from "node:path";
import {
  type UiDefinition,
  inspectUiConsistency,
  parseUiAnalysis,
  parseUiArea,
  parseUiComponent,
  parseUiDefinition,
  parseUiDetailIndex,
  parseUiHandoff,
  parseUiIndex,
  parseUiScreen,
  parseUiVisualBaseline,
  type UiAnalysis,
} from "@qual-lab/crdd-document-model";
import { mapUiDomainIssueToFinding } from "../report/convert.ts";
import type { DocumentFinding } from "../report/types.ts";
import {
  lstatIfPresent,
  pathContainsSymbolicLink,
} from "../repository/observe.ts";

/**
 * ui成果物を観測し、本文・関係の意味をDomainへ渡す。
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
export function inspectUiRepository(
  root: string,
  repositoryMode: string,
  findings: DocumentFinding[],
  adoptedUx?: ReadonlySet<string>,
): void {
  const add = (severity: string, code: string, file: string, message: string) =>
    findings.push({ severity, code, path: file, message });
  const relative = (file: string) =>
    path.relative(root, file).replaceAll("\\", "/") || ".";
  const read = (file: string) => fs.readFileSync(file, "utf8");

  if (repositoryMode !== "official") return;
  const uxDefinitionsRoot = path.join(root, "02_UX", "Definitions");
  const iaDefinitionsRoot = path.join(root, "03_IA", "Definitions");
  const uiIndexPath = path.join(root, "04_UI", "01_User_Interface.md");
  const uiAnalysisRoot = path.join(root, "04_UI", "Analysis");
  const uiDefinitionsRoot = path.join(root, "04_UI", "Definitions");
  if (!lstatIfPresent(uiIndexPath)?.isFile()) return;

  const requiredTemplates = [
    path.join(
      root,
      "template",
      "04_UI",
      "Analysis",
      "UC-XXXXXX",
      "ui_analysis.md",
    ),
    path.join(
      root,
      "template",
      "04_UI",
      "Analysis",
      "IA-XXXXXX",
      "ui_analysis.md",
    ),
    path.join(
      root,
      "template",
      "04_UI",
      "Definitions",
      "UI-XXXXXX",
      "ui_definition.md",
    ),
    path.join(
      root,
      "template",
      "04_UI",
      "Definitions",
      "UI-XXXXXX",
      "ui_definition_without_screens.md",
    ),
  ];
  const uiProjectionTemplates = [
    path.join(root, "template", "04_UI", "01_User_Interface.md"),
    path.join(root, "template", "04_UI", "02_Surface_and_Region_Model.md"),
    path.join(root, "template", "04_UI", "03_Interaction_and_State_Model.md"),
    path.join(
      root,
      "template",
      "04_UI",
      "04_Visual_and_Accessibility_Direction.md",
    ),
    path.join(root, "template", "04_UI", "05_UI_SPEC_Handoff.md"),
  ];
  const uiDetailTemplates = [
    [
      path.join(root, "template", "04_UI", "Details", "01_UI_Detail.md"),
      "detail_index",
    ],
    [
      path.join(
        root,
        "template",
        "04_UI",
        "Details",
        "Areas",
        "AREA-NAME",
        "area.md",
      ),
      "area",
    ],
    [
      path.join(
        root,
        "template",
        "04_UI",
        "Details",
        "Areas",
        "AREA-NAME",
        "SCR-XXXXXX",
        "screen.md",
      ),
      "screen",
    ],
    [
      path.join(
        root,
        "template",
        "04_UI",
        "Details",
        "Components",
        "CMP-XXXXXX",
        "component.md",
      ),
      "component",
    ],
    [
      path.join(
        root,
        "template",
        "04_UI",
        "Details",
        "Visual",
        "visual_baseline.md",
      ),
      "visual_baseline",
    ],
  ] as const;
  for (const templatePath of uiProjectionTemplates)
    if (!lstatIfPresent(templatePath)?.isFile())
      add(
        "error",
        "ui-projection-template-missing",
        relative(templatePath),
        "The official UI profile must include its root and cross-cutting projection templates.",
      );
  for (const templatePath of requiredTemplates)
    if (!lstatIfPresent(templatePath)?.isFile())
      add(
        "error",
        "ui-reconstruction-template-missing",
        relative(templatePath),
        "The official UI profile must include separate UX-view and IA-view analysis templates plus the integrated UI definition template.",
      );
  for (const [templatePath, checklistKind] of uiDetailTemplates) {
    if (!lstatIfPresent(templatePath)?.isFile()) {
      add(
        "error",
        "ui-detail-template-missing",
        relative(templatePath),
        "The official UI profile must include the complete UI Detail template set.",
      );
      continue;
    }
    const source = {
      path: relative(templatePath),
      content: read(templatePath),
    };
    const error = (
      checklistKind === "detail_index"
        ? parseUiDetailIndex(source, { mode: "template" }).result
        : checklistKind === "area"
          ? parseUiArea(source, { mode: "template" }).result
          : checklistKind === "screen"
            ? parseUiScreen(source, "SCR-XXXXXX", { mode: "template" }).result
            : checklistKind === "component"
              ? parseUiComponent(source, { mode: "template" }).result
              : checklistKind === "visual_baseline"
                ? parseUiVisualBaseline(source, { mode: "template" }).result
                : (() => {
                    throw Error("unknown_ui_checklist_kind");
                  })()
    ).checklistContract.failure;
    if (error)
      add(
        "error",
        "ui-detail-template-checklist-invalid",
        relative(templatePath),
        `Every UI Detail template must expose one exact unevaluated checklist (${error}).`,
      );
  }
  for (const [templatePath, checklistKind] of [
    [requiredTemplates[0], "analysis_ux"],
    [requiredTemplates[1], "analysis_ia"],
    [requiredTemplates[2], "definition"],
    [requiredTemplates[3], "definition"],
  ] as const) {
    if (!lstatIfPresent(templatePath)?.isFile()) continue;
    const source = {
      path: relative(templatePath),
      content: read(templatePath),
    };
    const error = (
      checklistKind === "analysis_ux"
        ? parseUiAnalysis(source, "UC-XXXXXX", { mode: "template" })
        : checklistKind === "analysis_ia"
          ? parseUiAnalysis(source, "IA-XXXXXX", { mode: "template" })
          : parseUiDefinition(source, "UI-XXXXXX", { mode: "template" })
    ).result.checklistContract.failure;
    if (error)
      add(
        "error",
        "ui-template-checklist-invalid",
        relative(templatePath),
        `The UI template must expose one exact unevaluated checklist (${error}).`,
      );
  }
  const uiHandoffPath = path.join(root, "04_UI", "05_UI_SPEC_Handoff.md");
  const uiHandoffTemplatePath = uiProjectionTemplates[4];
  if (lstatIfPresent(uiHandoffPath)?.isFile()) {
    const error = parseUiHandoff(
      { path: relative(uiHandoffPath), content: read(uiHandoffPath) },
      { mode: "evaluated" },
    ).result.checklistContract.failure;
    if (error)
      add(
        "error",
        "ui-spec-handoff-checklist-invalid",
        relative(uiHandoffPath),
        `The UI-side handoff must expose one completed checklist (${error}).`,
      );
  }
  if (lstatIfPresent(uiHandoffTemplatePath)?.isFile()) {
    const error = parseUiHandoff(
      {
        path: relative(uiHandoffTemplatePath),
        content: read(uiHandoffTemplatePath),
      },
      { mode: "template" },
    ).result.checklistContract.failure;
    if (error)
      add(
        "error",
        "ui-spec-handoff-template-checklist-invalid",
        relative(uiHandoffTemplatePath),
        `The UI-side handoff template must expose one exact unevaluated checklist (${error}).`,
      );
  }

  const canonicalIds = (
    definitionsRoot: string,
    prefix: "UC" | "IA",
    file: string,
  ) => {
    const ids = new Set<string>();
    if (!lstatIfPresent(definitionsRoot)?.isDirectory()) return ids;
    for (const entry of fs.readdirSync(definitionsRoot, {
      withFileTypes: true,
    }))
      if (
        entry.isDirectory() &&
        new RegExp(`^${prefix}-[0-9]{6}$`, "u").test(entry.name) &&
        lstatIfPresent(path.join(definitionsRoot, entry.name, file))?.isFile()
      )
        ids.add(entry.name);
    return ids;
  };
  const uxIds =
    adoptedUx ?? canonicalIds(uxDefinitionsRoot, "UC", "uc_definition.md");
  const receivedIa = transferredIaIds(root, "UI");
  const historical = read(uiIndexPath).includes("[再編前のIA番号](");
  if (historical && receivedIa?.size)
    add(
      "error",
      "ui-ia-analysis-coverage-mismatch",
      relative(uiIndexPath),
      "移行済みのIAを旧版の分析で代替できません。",
    );
  const iaIds = historical
    ? canonicalIds(
        path.join(root, "03_IA", "History"),
        "IA",
        "ia_definition.md",
      )
    : (receivedIa ?? canonicalIds(iaDefinitionsRoot, "IA", "ia_definition.md"));

  const uiIndexSource = {
    path: relative(uiIndexPath),
    content: read(uiIndexPath),
  };
  const uiIndexRead = parseUiIndex(uiIndexSource);
  const uiIndexModel = uiIndexRead.result;
  for (const issue of uiIndexRead.issues) {
    const finding = mapUiDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  const uiDetailIndexPath = path.join(
    root,
    "04_UI",
    "Details",
    "01_UI_Detail.md",
  );
  if (!lstatIfPresent(uiDetailIndexPath)?.isFile()) {
    add(
      "error",
      "ui-detail-current-artifact-missing",
      relative(uiDetailIndexPath),
      "The official repository must keep the current UI Detail migration projection.",
    );
  } else {
    for (const issue of inspectUiConsistency({
      kind: "ui_detail_coverage",
      detail: parseUiDetailIndex({
        path: relative(uiDetailIndexPath),
        content: read(uiDetailIndexPath),
      }),
      index: uiIndexModel,
    })) {
      const finding = mapUiDomainIssueToFinding(issue);
      add(finding.severity, finding.code, finding.path, finding.message);
    }
  }

  const analysisUxIds = new Set<string>();
  const analysisIaIds = new Set<string>();
  const uiAnalyses: UiAnalysis[] = [];
  if (lstatIfPresent(uiAnalysisRoot)?.isDirectory())
    for (const entry of fs.readdirSync(uiAnalysisRoot, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory() || !/^(UC|IA)-[0-9]{6}$/u.test(entry.name))
        continue;
      const analysisPath = path.join(
        uiAnalysisRoot,
        entry.name,
        "ui_analysis.md",
      );
      if (!lstatIfPresent(analysisPath)?.isFile()) continue;
      if (
        entry.name.startsWith("IA-") &&
        (historical !== read(analysisPath).includes("/03_IA/History/") ||
          (historical && read(analysisPath).includes("/03_IA/Definitions/")))
      )
        add(
          "error",
          "ui-ia-analysis-contract-invalid",
          relative(analysisPath),
          "IAの参照版が台帳の対象版と一致しません。",
        );
      const model = parseUiAnalysis(
        { path: relative(analysisPath), content: read(analysisPath) },
        entry.name,
      );
      if (model.result) uiAnalyses.push(model.result);
      if (entry.name.startsWith("UC-")) analysisUxIds.add(entry.name);
      else analysisIaIds.add(entry.name);
      for (const issue of model.issues) {
        const finding = mapUiDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }

  for (const issue of inspectUiConsistency({
    kind: "ui_analysis_coverage",
    sourcePath: uiIndexSource.path,
    uxIds: uxIds,
    iaIds: iaIds,
    analysisUxIds: analysisUxIds,
    analysisIaIds: analysisIaIds,
  })) {
    const finding = mapUiDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  const actualUiIds = new Set<string>();
  const uiDefinitions: UiDefinition[] = [];
  if (lstatIfPresent(uiDefinitionsRoot)?.isDirectory())
    for (const entry of fs.readdirSync(uiDefinitionsRoot, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory() || !/^UI-[0-9]{6}$/u.test(entry.name)) continue;
      const definitionPath = path.join(
        uiDefinitionsRoot,
        entry.name,
        "ui_definition.md",
      );
      if (!lstatIfPresent(definitionPath)?.isFile()) continue;
      actualUiIds.add(entry.name);
      if (
        read(definitionPath).includes(
          historical ? "/03_IA/Definitions/" : "/03_IA/History/",
        )
      )
        add(
          "error",
          "ui-definition-contract-invalid",
          relative(definitionPath),
          "IAの参照版が台帳と異なります。",
        );
      const model = parseUiDefinition(
        { path: relative(definitionPath), content: read(definitionPath) },
        entry.name,
      );
      if (model.result) uiDefinitions.push(model.result);
      for (const issue of model.issues) {
        const finding = mapUiDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }

  for (const issue of inspectUiConsistency({
    kind: "ui_index_coverage",
    sourcePath: uiIndexSource.path,
    index: uiIndexModel,
    actualUiIds: actualUiIds,
  })) {
    const finding = mapUiDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }
  for (const issue of inspectUiConsistency({
    kind: "ui_relations",
    sourcePath: uiIndexSource.path,
    index: uiIndexModel,
    analyses: uiAnalyses,
    definitions: uiDefinitions,
  })) {
    const finding = mapUiDomainIssueToFinding(issue);
    add(finding.severity, finding.code, finding.path, finding.message);
  }

  // 通常Detailの存在する本文だけを固定配置から読み、作成必須条件は追加しない。
  const areasRoot = path.join(root, "04_UI", "Details", "Areas");
  if (
    lstatIfPresent(areasRoot)?.isDirectory() &&
    !pathContainsSymbolicLink(root, areasRoot)
  )
    for (const entry of fs.readdirSync(areasRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const file = path.join(areasRoot, entry.name, "area.md");
      if (
        !lstatIfPresent(file)?.isFile() ||
        pathContainsSymbolicLink(root, file)
      )
        continue;
      const parsed = parseUiArea(
        { path: relative(file), content: read(file) },
        { mode: "evaluated" },
      );
      for (const issue of parsed.issues) {
        const finding = mapUiDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }
  const componentsRoot = path.join(root, "04_UI", "Details", "Components");
  if (
    lstatIfPresent(componentsRoot)?.isDirectory() &&
    !pathContainsSymbolicLink(root, componentsRoot)
  )
    for (const entry of fs.readdirSync(componentsRoot, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory() || !/^CMP-[0-9]{6}$/u.test(entry.name)) continue;
      const file = path.join(componentsRoot, entry.name, "component.md");
      if (
        !lstatIfPresent(file)?.isFile() ||
        pathContainsSymbolicLink(root, file)
      )
        continue;
      const parsed = parseUiComponent(
        { path: relative(file), content: read(file) },
        { mode: "evaluated" },
      );
      for (const issue of parsed.issues) {
        const finding = mapUiDomainIssueToFinding(issue);
        add(finding.severity, finding.code, finding.path, finding.message);
      }
    }
  const visualPath = path.join(
    root,
    "04_UI",
    "Details",
    "Visual",
    "visual_baseline.md",
  );
  if (
    lstatIfPresent(visualPath)?.isFile() &&
    !pathContainsSymbolicLink(root, visualPath)
  ) {
    const parsed = parseUiVisualBaseline(
      { path: relative(visualPath), content: read(visualPath) },
      { mode: "evaluated" },
    );
    for (const issue of parsed.issues) {
      const finding = mapUiDomainIssueToFinding(issue);
      add(finding.severity, finding.code, finding.path, finding.message);
    }
  }
}
