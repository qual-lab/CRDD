/**
 * 保存・実行契約試験が共有する合成AI選択値を構築する。
 * @responsibility 技術Catalog内の値だけから新形式の不変選定を作る。
 * @trace RCM-UT-001
 * @boundary 試験用の純粋値。設定保存・認証・AI・Dockerを呼ばない。
 */

import { resolveModelSelection } from "@qual-lab/crdd-ai-adapter";
import type { ExecutionSelection } from "@qual-lab/crdd-execution-model";
import { issueRepositoryEnvironment } from "../../src/lifecycle/capability.ts";
import {
  type ExecutionSelectionResult,
  resolveCheckedExecutionSelection,
  resolveRepositoryTaskSelections,
} from "../../src/lifecycle/selection.ts";
import type {
  AiSelectionChoice,
  AiSelectionRead,
  AiSelectionSnapshot,
} from "../../src/lifecycle/types.ts";
import { checkTestAiSelectionConfig } from "../support/ai-selection-config.ts";

/** 合成設定を試験用の設定検査へ通し、本番選定が受け取る断面を作る。 @trace RCM-UT-001 */
export function resolveFixtureExecutionSelection(
  config: unknown,
  request: unknown,
): ExecutionSelectionResult {
  const checked = checkTestAiSelectionConfig(config);
  return checked.status === "valid"
    ? resolveCheckedExecutionSelection(checked.value, request)
    : Object.freeze({ status: "blocked", value: null, reason: checked.reason });
}

const FIXTURE_ROOT = "fixture-repository";

/**
 * 試行の受付と同じ入口で、合成のリポジトリ環境から二役を選定する。
 * @responsibility 本番の選定入口へ、Rootと設定読取りだけを持つ環境を渡す。
 * @trace RCM-UT-001
 * @input read: 設定読取りの結果またはその都度の読取り。observeRoot: 現在Rootの観測（既定は固定Root）。
 * @returns 本番の選定入口の結果。
 * @boundary 環境の参照表→試行の二役選定。保存・AI・Dockerなし。
 */
export function resolveFixtureTaskSelections(
  read: AiSelectionRead | ((root: string | null) => AiSelectionRead),
  request: Readonly<{ workType?: string; choice?: unknown }>,
  observeRoot: () => string | null = () => FIXTURE_ROOT,
) {
  const unused = () => {
    throw Error("fixture_operation_unused");
  };
  // Host所在を渡さないため取込み関数は呼ばれない。実行モデルの代役と衝突しないよう参照表を直接使う。
  const environment = issueRepositoryEnvironment(
    {
      directory: FIXTURE_ROOT,
      observeRoot,
      observePlacement: unused,
      readRevision: unused,
      readSnapshot: unused,
      readLocation: unused,
      workspaceTreeDirectory: unused,
      assessWorkspace: unused,
      readManifest: unused,
      readNetworkPolicy: unused,
      readAiSelection: typeof read === "function" ? read : () => read,
      readExecutionIntelligenceConfig: unused,
      readCoordinatorConfig: unused,
    },
    unused,
  );
  return resolveRepositoryTaskSelections(environment, FIXTURE_ROOT, request);
}

/** 検査済みの設定断面を、利用可能な設定読取りの結果として渡す。 @trace RCM-UT-001 */
export function availableAiSelection(
  snapshot: AiSelectionSnapshot,
): AiSelectionRead {
  return Object.freeze({ status: "available", snapshot, reason: null });
}

/**
 * 完全選定から下位Executorに必要な技術五項目だけを投影する。
 * @responsibility 上位の役割・保存相関と技術入力を分離し、選定Hashを生成しない。
 * @trace ERB-UT-023
 * @precondition 合成選定だけを使用する。
 * @stimulus 確定済みの完全選定を渡す。
 * @observation roleを含まない技術選定。
 * @oracle 技術選定の五項目だけを返す。
 * @cleanup N/A: 値の生成だけ。
 * @boundary 上位fixtureとExecutor。
 */
export function attemptSelection(value: ExecutionSelection) {
  return {
    executionSelection: Object.freeze({
      provider: value.provider,
      modelIdentifier: value.modelIdentifier,
      identifierKind: value.identifierKind,
      reasoningEffort: value.reasoningEffort,
      purpose: value.purpose,
    }),
  };
}

/**
 * 二役割と分類の試験専用設定を返す。
 * @responsibility 既存Profile IDからの互換変換を作らない。
 * @trace RCM-UT-001
 * @precondition 本体設定へ保存しない。
 * @stimulus 新形式のcodec・保存・選定試験。
 * @observation 技術Catalogに対応した新しい値。
 * @oracle 役割別の希望と技術用途が一致する。
 * @cleanup N/A: 局所値だけ。
 * @boundary 合成設定。
 */
export function selectionConfig() {
  const executor = {
    provider: "codex",
    model: "gpt-5.5",
    effort: "medium",
  } as const;
  const reviewer = {
    provider: "claude",
    model: "opus",
    effort: "high",
  } as const;
  return {
    roleDefaults: {
      executor,
      independent_reviewer: reviewer,
    },
    workTypes: { coding: { label: "コード" } },
    overrides: {},
  };
}

/**
 * 指定した役割の合成選定を生成する。
 * @responsibility 保存fixtureへ完全な十項目を渡す。
 * @trace RCM-UT-001
 * @precondition choiceを指定する場合は既存技術Catalogの値。
 * @stimulus codec・Writer・実行相関試験。
 * @observation 不変の選定結果。
 * @oracle 不正fixtureは例外で試験を止める。
 * @cleanup N/A: 純粋な値。
 * @boundary 合成選定と試験入力。
 */
export function executionSelection(
  role: ExecutionSelection["role"] = "executor",
  choice?: AiSelectionChoice,
) {
  // 相談は設定の役割を持たない。編集担当の選定を、相談の技術用途で解き直して合成する。
  const result = resolveFixtureExecutionSelection(selectionConfig(), {
    role: role === "advice" ? "executor" : role,
    workType: null,
    ...(choice ? { choice } : {}),
  });
  if (!result.value) throw Error("fixture_execution_selection_invalid");
  if (role !== "advice") return result.value;
  const advice = resolveModelSelection({
    provider: result.value.provider,
    modelIdentifier: result.value.modelIdentifier,
    reasoningEffort: result.value.reasoningEffort,
    purpose: "advice",
  });
  if (advice.status !== "resolved")
    throw Error("fixture_execution_selection_invalid");
  return Object.freeze({ ...result.value, ...advice.value, role });
}

/**
 * 一つの設定に属する二役割を合成する。
 * @responsibility Project状態とOperation fixtureの選定相関を揃える。
 * @trace RCM-UT-001
 * @precondition 設定は同じ純粋生成器から作る。
 * @stimulus 二役割を必要とする保存・進行試験。
 * @observation 不変の選定組。
 * @oracle 片方の欠測や相関不正なら試験を停止する。
 * @cleanup N/A: 純粋な値。
 * @boundary 合成状態と実行fixture。
 */
export function taskExecutionSelections(
  executor: "codex" | "claude" = "codex",
) {
  const config = selectionConfig();
  const selectedConfig =
    executor === "codex"
      ? config
      : {
          ...config,
          roleDefaults: {
            ...config.roleDefaults,
            executor: { provider: "claude", model: "opus", effort: "high" },
            independent_reviewer: {
              provider: "codex",
              model: "gpt-5.5",
              effort: "medium",
            },
          },
        };
  const checked = checkTestAiSelectionConfig(selectedConfig);
  if (checked.status !== "valid")
    throw Error("fixture_task_selections_invalid");
  const result = resolveFixtureTaskSelections(
    availableAiSelection(checked.value),
    {},
  );
  if (!result.value) throw Error("fixture_task_selections_invalid");
  return result.value;
}
