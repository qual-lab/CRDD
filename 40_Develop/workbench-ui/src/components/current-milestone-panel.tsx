/**
 * Workbenchの現在のマイルストーン表示。
 *
 * @packageDocumentation
 * @responsibility ロードマップのマイルストーンと補足リリース計画を表示する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @boundary Project Operation Read ModelとBrowser DOMの境界。
 * @effect Navigation以外の外部Effectを発行しない。
 * @security ReactのText escapingを使用し、Catalog内固定PathだけをLinkへ使う。
 */
import { createElement, type ReactElement } from "react";

import type {
  CurrentMilestoneObservation,
  OwnerArtifactCatalog,
} from "../api/response.ts";

/**
 * マイルストーンを補足リリース計画の有無にかかわらず表示する。
 *
 * @responsibility 計画の結論を先に示し、Scopeと依存を原文Relation付きで表示する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @input 同じリポジトリの成果物一覧と、共有時は選択中のリポジトリIDを受け取る。
 * @returns Browserが描画するReact要素を返す。
 * @precondition ロードマップで現在に指定された項目を受け取る。
 * @postcondition マイルストーンの目的、前提、対象外を表示し、対象が同じ補足計画があれば併記する。
 * @effect N/A: React要素の構築だけを行う。
 * @failure 未構成と観測不能を別の表示で保持する。
 * @invariant RoadmapにないMilestone、判断または期限を推測しない。
 * @boundary Project Plan Read ModelとBrowser DOMの境界。
 * @security 全表示TextにReactのText escapingを使用し、原文LinkはCatalog内固定Pathだけから生成する。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
export function CurrentMilestonePanel({
  observation,
  ownerArtifacts,
  selectedRepositoryId,
}: {
  observation: CurrentMilestoneObservation;
  ownerArtifacts: OwnerArtifactCatalog;
  selectedRepositoryId: string | null;
}): ReactElement {
  if (observation.state !== "available") {
    const notConfigured = observation.state === "not_configured";
    const message = notConfigured
      ? "ロードマップに現在のマイルストーンが指定されていません。"
      : "現在のマイルストーンを確認できません。";
    return createElement(
      "article",
      { className: "panel wide", id: "project-plan" },
      createElement(
        "header",
        null,
        createElement("h2", null, "現在のマイルストーン"),
        createElement("span", null, notConfigured ? "未指定" : "確認不能"),
      ),
      createElement("p", { className: "empty-state" }, message),
    );
  }
  const { milestone, releasePlan: projection } = observation;
  const source = ownerArtifacts.artifacts.find(
    (artifact) => artifact.category === "release_projection",
  );
  const detail = ownerArtifacts.artifacts.find(
    (artifact) => artifact.category === "project_plan",
  );
  const link = (
    artifact: typeof source,
    label: string,
  ): ReactElement | null => {
    if (artifact === undefined) return null;
    const query = new URLSearchParams({ path: artifact.relativePath });
    if (selectedRepositoryId !== null)
      query.set("repositoryId", selectedRepositoryId);
    return createElement(
      "a",
      { className: "page-link", href: `/owner-artifact?${query}` },
      label,
    );
  };
  return createElement(
    "article",
    { className: "panel wide project-plan-panel", id: "project-plan" },
    createElement(
      "header",
      null,
      createElement("h2", null, "現在のマイルストーン"),
      createElement(
        "span",
        { id: "current-milestone-id" },
        milestone.milestoneId,
      ),
    ),
    createElement("p", { className: "scene-summary" }, milestone.outcome),
    createElement(
      "dl",
      { className: "plan-facts" },
      createElement(
        "div",
        null,
        createElement("dt", null, "前提"),
        createElement("dd", null, milestone.foundations),
      ),
      createElement(
        "div",
        null,
        createElement("dt", null, "対象外"),
        createElement("dd", null, milestone.outOfScope),
      ),
    ),
    projection === null
      ? null
      : createElement(
          "section",
          null,
          createElement("h3", null, "リリース計画"),
          createElement(
            "p",
            { className: "scene-summary" },
            createElement(
              "strong",
              null,
              `${projection.publishedBaseline} → ${projection.targetVersion}`,
            ),
            `。現在は${projection.workState}で、リリース判断は${projection.releaseDecision}です。日程リスク: `,
            createElement("strong", null, projection.scheduleRisk),
          ),
          createElement(
            "div",
            { className: "plan-facts" },
            createElement(
              "div",
              null,
              createElement("span", null, "Target date"),
              createElement(
                "strong",
                null,
                projection.targetReleaseDate ?? "未設定",
              ),
            ),
            createElement(
              "div",
              null,
              createElement("span", null, "Schedule risk"),
              createElement("strong", null, projection.scheduleRisk),
            ),
          ),
          createElement("h3", null, "Scope and milestones"),
          createElement(
            "div",
            { className: "table-scroll" },
            createElement(
              "table",
              null,
              createElement(
                "thead",
                null,
                createElement(
                  "tr",
                  null,
                  ...["段階", "範囲", "現在状態", "正本"].map((value) =>
                    createElement("th", { key: value }, value),
                  ),
                ),
              ),
              createElement(
                "tbody",
                null,
                ...projection.scope.map((item, index) =>
                  createElement(
                    "tr",
                    { key: `${item.stage}-${index}` },
                    createElement("td", null, item.stage),
                    createElement("td", null, item.scope),
                    createElement("td", null, item.state),
                    createElement("td", null, item.owner),
                  ),
                ),
              ),
            ),
          ),
          createElement("h3", null, "Dependencies and decisions"),
          createElement(
            "div",
            { className: "table-scroll" },
            createElement(
              "table",
              null,
              createElement(
                "thead",
                null,
                createElement(
                  "tr",
                  null,
                  ...["項目", "現在状態", "次の処置／判断"].map((value) =>
                    createElement("th", { key: value }, value),
                  ),
                ),
              ),
              createElement(
                "tbody",
                null,
                ...projection.dependencies.map((item, index) =>
                  createElement(
                    "tr",
                    { key: `${item.item}-${index}` },
                    createElement("td", null, item.item),
                    createElement("td", null, item.state),
                    createElement("td", null, item.next),
                  ),
                ),
              ),
            ),
          ),
          createElement(
            "div",
            { className: "plan-links" },
            link(source, "リリース計画の原文を開く"),
          ),
        ),
    createElement(
      "div",
      { className: "plan-links" },
      link(detail, "ロードマップ詳細を開く"),
    ),
  );
}
