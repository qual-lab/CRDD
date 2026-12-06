/**
 * 試験段階の値契約・計画・結果集約を所有する。
 * @responsibility 入力から順序と未実施の区別を導き、Git操作や試験起動を行わない。
 * @trace ARCH-000003
 */
export const regressionStageOrder = [
  "static",
  "unit",
  "integration",
  "system",
  "acceptance",
] as const;

/**
 * regression-executionで使用するRegression Stageの値契約を定義する。
 *
 * @responsibility Regression StageのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000003
 * @shape RegressionStageが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RegressionStageで宣言した値と責務の対応を維持する。
 * @boundary N/A: RegressionStageの宣言は外部境界を開かない。
 * @security N/A: RegressionStageはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RegressionStageの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type RegressionStage = (typeof regressionStageOrder)[number];
/**
 * regression-executionで使用するRegression Execution Stepの値契約を定義する。
 *
 * @responsibility Regression Execution StepのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000003
 * @shape RegressionExecutionStepが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RegressionExecutionStepで宣言した値と責務の対応を維持する。
 * @boundary N/A: RegressionExecutionStepの宣言は外部境界を開かない。
 * @security N/A: RegressionExecutionStepはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RegressionExecutionStepの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type RegressionExecutionStep =
  | RegressionStage
  | "windows_process_control";
/**
 * regression-executionで使用するRegression Plan Entryの値契約を定義する。
 *
 * @responsibility Regression Plan EntryのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000003
 * @shape RegressionPlanEntryが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RegressionPlanEntryで宣言した値と責務の対応を維持する。
 * @boundary N/A: RegressionPlanEntryの宣言は外部境界を開かない。
 * @security N/A: RegressionPlanEntryはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RegressionPlanEntryの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type RegressionPlanEntry = Readonly<{
  owner: string;
  level: string;
  path: string;
  humanInput?: boolean;
  executionProfiles?: readonly string[];
}>;

/**
 * regression-executionで使用するRegression Stage Planの値契約を定義する。
 *
 * @responsibility Regression Stage PlanのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000003
 * @shape RegressionStagePlanが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RegressionStagePlanで宣言した値と責務の対応を維持する。
 * @boundary N/A: RegressionStagePlanの宣言は外部境界を開かない。
 * @security N/A: RegressionStagePlanはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RegressionStagePlanの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type RegressionStagePlan = Readonly<{
  stage: RegressionExecutionStep;
  owners: readonly string[];
  selected: readonly string[];
  selectionReason: string;
  execution: "automatic" | "human_input_required";
}>;

/**
 * Regression Stage Planを構築する。
 *
 * @responsibility Regression Stage Planの構築入力、生成結果、不正入力の拒否境界を所有する。
 * @trace ARCH-000003
 * @input selectedEntries: readonly RegressionPlanEntry[]、changedPaths: readonly string[]、windowsProcessControlRequired: boolean、staticOwners: readonly string[]
 * @returns readonly RegressionStagePlan[]を返す。
 * @precondition 「selectedEntries: readonly RegressionPlanEntry[]、changedPaths: readonly string[]、windowsProcessControlRequired: boolean、staticOwners: readonly string[]」がbuildRegressionStagePlanの入力契約を満たす。
 * @postcondition buildRegressionStagePlanの責務を完了した結果だけを返す。
 * @effect N/A: buildRegressionStagePlanは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: buildRegressionStagePlanは独自の失敗分岐を所有しない。
 * @invariant buildRegressionStagePlanは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: buildRegressionStagePlanはProcess内の同一Subsystemで完結する。
 * @security N/A: buildRegressionStagePlanはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: buildRegressionStagePlanは共有非同期状態を持たない同期処理である。
 */
export function buildRegressionStagePlan(
  selectedEntries: readonly RegressionPlanEntry[],
  changedPaths: readonly string[],
  windowsProcessControlRequired: boolean,
  staticOwners?: readonly string[],
): readonly RegressionStagePlan[] {
  const selectedOwners = [
    ...new Set(selectedEntries.map((entry) => entry.owner)),
  ].sort();
  const plannedStaticOwners = [
    ...new Set(staticOwners ?? selectedOwners),
  ].sort();
  const levelPlans = regressionStageOrder.map((stage) => ({
    stage,
    owners:
      stage === "static"
        ? plannedStaticOwners
        : [
            ...new Set(
              selectedEntries
                .filter((entry) => entry.level === stage)
                .map((entry) => entry.owner),
            ),
          ].sort(),
    selected:
      stage === "static"
        ? []
        : selectedEntries
            .filter((entry) => entry.level === stage)
            .map((entry) => entry.path),
    selectionReason:
      stage === "static"
        ? changedPaths.some((entry) => entry.toLowerCase().endsWith(".md"))
          ? "owner_static_checks_and_repository_check"
          : "owner_static_checks"
        : "conservative_owner_closure_or_direct_test_change",
    execution:
      stage === "acceptance" &&
      selectedEntries.some(
        (entry) => entry.level === "acceptance" && entry.humanInput === true,
      )
        ? ("human_input_required" as const)
        : ("automatic" as const),
  }));
  const windowsEntries = selectedEntries.filter(
    (entry) =>
      (entry.level === "integration" || entry.level === "system") &&
      entry.humanInput !== true &&
      entry.executionProfiles?.includes("windows_process_control"),
  );
  if (!windowsProcessControlRequired || windowsEntries.length === 0)
    return levelPlans;
  const integrationIndex = levelPlans.findIndex(
    (entry) => entry.stage === "integration",
  );
  return [
    ...levelPlans.slice(0, integrationIndex + 1),
    {
      stage: "windows_process_control",
      owners: [...new Set(windowsEntries.map((entry) => entry.owner))].sort(),
      selected: windowsEntries.map((entry) => entry.path),
      selectionReason: "required_execution_profile",
      execution: "automatic",
    },
    ...levelPlans.slice(integrationIndex + 1),
  ];
}

/**
 * Explicit Changed Pathsを固定Schemaへ正規化する。
 *
 * @responsibility Explicit Changed Pathsの入力検証、正規化規則、不正値の拒否境界を所有する。
 * @trace ARCH-000003
 * @input changedPaths: readonly string[]
 * @returns readonly string[]を返す。
 * @precondition 「changedPaths: readonly string[]」がnormalizeExplicitChangedPathsの入力契約を満たす。
 * @postcondition normalizeExplicitChangedPathsの責務を完了した結果だけを返す。
 * @effect N/A: normalizeExplicitChangedPathsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure normalizeExplicitChangedPathsは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant normalizeExplicitChangedPathsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: normalizeExplicitChangedPathsはProcess内の同一Subsystemで完結する。
 * @security N/A: normalizeExplicitChangedPathsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: normalizeExplicitChangedPathsは共有非同期状態を持たない同期処理である。
 */
export function normalizeExplicitChangedPaths(
  changedPaths: readonly string[],
): readonly string[] {
  const normalizedPaths = new Set<string>();
  for (const changedPath of changedPaths) {
    if (
      changedPath.length === 0 ||
      changedPath.includes("\\") ||
      changedPath.startsWith("./") ||
      changedPath.includes("//") ||
      /[\u0000-\u001f\u007f]/u.test(changedPath) ||
      pathIsAbsolute(changedPath) ||
      changedPath
        .split("/")
        .some(
          (segment) => segment === "" || segment === "." || segment === "..",
        )
    )
      throw new Error("regression_runner_changed_path_invalid");
    normalizedPaths.add(changedPath);
  }
  return [...normalizedPaths];
}

/**
 * path Is Absoluteを決定する。
 *
 * @responsibility path Is Absoluteの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000003
 * @input value: string
 * @returns booleanを返す。
 * @precondition 「value: string」がpathIsAbsoluteの入力契約を満たす。
 * @postcondition pathIsAbsoluteの責務を完了した結果だけを返す。
 * @effect N/A: pathIsAbsoluteは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: pathIsAbsoluteは独自の失敗分岐を所有しない。
 * @invariant pathIsAbsoluteは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: pathIsAbsoluteはProcess内の同一Subsystemで完結する。
 * @security N/A: pathIsAbsoluteはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: pathIsAbsoluteは共有非同期状態を持たない同期処理である。
 */
function pathIsAbsolute(value: string): boolean {
  return /^(?:[A-Za-z]:|\/)/u.test(value);
}
