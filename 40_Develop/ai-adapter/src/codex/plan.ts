/**
 * CodexのTask・読取り助言の固定CLI計画と構成診断を所有する。
 *
 * @responsibility Codex固有の引数・配布要件・制約と非秘密の構成分類を生成し、実起動・認可・回収を所有しない。
 * @trace ARCH-000010
 */

import { type BillingPolicy, getBillingPolicy } from "../billing/policy.ts";

import { snapshotPlainArray, snapshotPlainRecord } from "../provider/input.ts";

import { getModelCatalog, resolveModelSelection } from "../catalog/resolve.ts";

import type {
  ProviderModelSelection,
  ProviderAdvicePlan,
} from "../provider/plan.ts";

import type { ProviderExecutionLocations } from "../provider/types.ts";

/** Codex計画で受理できない入力の固定拒否結果。 */
type ProviderPlanRejection<R extends string> = Readonly<{
  status: "blocked";
  reason: R;
  spawnAllowed: false;
  providerEffectAllowed: false;
  apiKeyAllowed: false;
  paidApiFallbackAllowed: false;
}>;

/** Provider固有の明示契約。実装の返却値を型検査する。 */
export type CodexTaskPlanResult =
  | ProviderPlanRejection<
      | "codex_task_execution_plan_effort_invalid"
      | "codex_task_execution_plan_mode_not_supported"
      | "codex_task_execution_plan_provider_mismatch"
      | "codex_task_execution_plan_role_invalid"
      | "codex_task_execution_plan_selection_invalid"
      | "codex_task_execution_plan_shape_invalid"
    >
  | Readonly<{
      status: "candidate";
      reason: "task_packet_and_authority_required";
      spawnAllowed: false;
      providerEffectAllowed: false;
      provider: "codex";
      mode: "isolated_task";
      taskRole: "executor" | "reviewer";
      command: string;
      exactModel: string;
      effort: "high" | "low" | "medium";
      speedMode: "normal";
      argv: readonly string[];
      environment: Readonly<{
        CODEX_HOME?: string;
        CODEX_DISABLE_AUTO_UPDATE: "1";
      }>;
      explicitSandboxOption:
        | "approve_for_me_executor_reviewer_read_only"
        | "workspace_reviewer_read_only_permissions";
      approvalMode: "automatic_review_workspace_write" | "never_read_only";
      taskPromptTransport: "stdin_only";
      structuredEventTransport: "fixed_cli_jsonl_v0_164_0";
      taskPromptInArgvAllowed: false;
      reviewerFilesystemOrShellToolAllowed: boolean;
      reviewerInput: "read_only_workspace";
      commandNetworkAccessAllowed: false;
      webSearchAllowed: false;
      mcpAllowed: false;
      pluginAllowed: false;
      subagentAllowed: false;
      memoryAllowed: false;
      projectInstructionsLoaded: false;
      userConfigLoaded: false;
      providerHomeCommandReadAllowed: false;
      sessionPersistenceAllowed: false;
      loginPolicy: "existing_chatgpt_subscription_oauth";
      billingPolicy: BillingPolicy;
      apiKeyAllowed: false;
      paidApiFallbackAllowed: false;
      additionalCreditPurchaseAllowed: false;
      automaticPlanSwitchAllowed: false;
    }>;

export const CODEX_FORBIDDEN_ENVIRONMENT_NAMES = Object.freeze([
  "OPENAI_API_KEY",
  "CODEX_API_KEY",
  "OPENAI_BASE_URL",
  "OPENAI_ORG_ID",
  "OPENAI_PROJECT_ID",
  "HTTPS_PROXY",
  "HTTP_PROXY",
  "ALL_PROXY",
  "NO_PROXY",
]);

const TASK_PLAN_KEYS = new Set(["provider", "mode", "effort", "taskRole"]);

const WORKSPACE_REVIEW_PROFILE = "crdd-workspace-reviewer";

const EFFORTS = new Set(["low", "medium", "high"]);

const EXECUTOR_SCHEMA_PATH = "codex-executor-result-schema.json";

const REVIEWER_SCHEMA_PATH = "codex-reviewer-result-schema.json";

const billingPolicy = getBillingPolicy();

/**
 * Codexの起動引数から非秘密の構成分類だけを投影する。
 * @responsibility Codex固有の承認・sandbox optionの意味を所有する。
 * @trace ARCH-000010
 * @input candidate: Docker包装を除いたCodex引数。
 * @returns 承認方式とsandbox方式の固定分類。
 * @precondition 呼出し元が包装とpayloadを分離している。
 * @postcondition 生引数を返さず、既存の承認優先順と最初のsandbox値を維持する。
 * @effect N/A: 局所値の投影だけ。
 * @failure 不正配列は空引数相当のother／implicitへ閉じる。
 * @invariant 構成分類を実行許可・隔離成立へ昇格しない。
 * @boundary Codex CLI構成と非秘密の診断分類。
 * @security 引数本文・秘密値・Docker設定を公開しない。
 * @concurrency N/A: 同期で入力不変。
 */
export function projectCodexExecutionBoundary(candidate: unknown) {
  const snapshot = snapshotPlainArray(candidate, 256);
  const argv =
    snapshot.status === "ok" &&
    snapshot.value.every((value) => typeof value === "string")
      ? (snapshot.value as readonly string[])
      : [];
  const approvalModeConfigured = argv.includes("--approve-for-me")
    ? ("approve_for_me" as const)
    : argv.includes('approval_policy="never"')
      ? ("never" as const)
      : ("other" as const);
  const index = argv.indexOf("--sandbox");
  const sandbox = index < 0 ? undefined : argv[index + 1];
  const sandboxModeConfigured =
    sandbox === "read-only" ||
    (sandbox === undefined &&
      argv.includes(`default_permissions="${WORKSPACE_REVIEW_PROFILE}"`))
      ? ("read_only" as const)
      : sandbox === undefined
        ? ("implicit" as const)
        : ("other" as const);
  return Object.freeze({ approvalModeConfigured, sandboxModeConfigured });
}

/**
 * Codex計画の拒否値を生成する。
 *
 * @responsibility 入力拒否理由と起動・Effect禁止を所有する。
 * @trace ARCH-000010
 * @input reason: string
 * @returns 固定理由付きblocked。
 * @precondition reasonは計画検査が選んだ固定拒否理由である。
 * @postcondition 返却値を現在の認証、実行成功又は資源回収の証明としない。
 * @effect N/A: 停止結果の値だけを構築し、Process・Filesystem・外部送信を開始しない。
 * @failure N/A: 拒否値を構築する。
 * @invariant 計画・解析・宣言の範囲に限り、起動・送信同意・Authorityを代行しない。
 * @boundary Provider固有条件と共通AI Adapter APIの内部境界。
 * @security blockedはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: blockedは共有非同期状態を持たない同期処理である。
 */
function blocked<R extends string>(reason: R) {
  return Object.freeze({
    status: "blocked" as const,
    reason,
    spawnAllowed: false,
    providerEffectAllowed: false,
    apiKeyAllowed: false,
    paidApiFallbackAllowed: false,
  });
}

/**
 * Codex Taskを役割別に計画する。
 *
 * @responsibility executor／reviewerの固定CLIとTool・書込み条件を所有する。
 * @trace ARCH-000010
 * @input candidate: 閉じたTask入力、selection: 同じ用途の明示Model選定、locations: 信頼した配置。
 * @returns 選定Modelをそのまま保持するcandidate計画又はblocked。
 * @precondition 入力・役割・推論強度と選定のProvider・識別方式・技術対応を関数内で再照合する。
 * @postcondition 返却値を現在の認証、実行成功又は資源回収の証明としない。
 * @effect N/A: Taskの起動計画を構築するだけで、Process・Filesystem・外部送信を開始しない。
 * @failure 不正shape・役割・選定不一致を拒否する。
 * @invariant 計画・解析・宣言の範囲に限り、起動・送信同意・Authorityを代行しない。
 * @boundary Provider固有条件と共通AI Adapter APIの内部境界。
 * @security planCodexIsolatedTaskはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: planCodexIsolatedTaskは共有非同期状態を持たない同期処理である。
 */
export function planCodexIsolatedTask(
  candidate: unknown,
  selection: ProviderModelSelection,
  locations: ProviderExecutionLocations = {},
): CodexTaskPlanResult {
  const value = snapshotPlainRecord(candidate, TASK_PLAN_KEYS);
  if (!value) return blocked("codex_task_execution_plan_shape_invalid");
  if (value.provider !== "codex")
    return blocked("codex_task_execution_plan_provider_mismatch");
  if (value.mode !== "isolated_task")
    return blocked("codex_task_execution_plan_mode_not_supported");
  if (typeof value.effort !== "string" || !EFFORTS.has(value.effort))
    return blocked("codex_task_execution_plan_effort_invalid");
  if (value.taskRole !== "executor" && value.taskRole !== "reviewer")
    return blocked("codex_task_execution_plan_role_invalid");
  const selected = snapshotPlainRecord(
    selection,
    new Set([
      "provider",
      "modelIdentifier",
      "identifierKind",
      "reasoningEffort",
    ]),
  );
  const resolved = resolveModelSelection({
    provider: selected?.provider,
    modelIdentifier: selected?.modelIdentifier,
    reasoningEffort: selected?.reasoningEffort,
    purpose: "task",
  });
  if (
    !selected ||
    resolved.status !== "resolved" ||
    resolved.value.provider !== "codex" ||
    selected.identifierKind !== "exact" ||
    selected.reasoningEffort !== value.effort
  )
    return blocked("codex_task_execution_plan_selection_invalid");
  const model = resolved.value.modelIdentifier;
  // Taskへの対応とcode modeの要否はCatalogのModel定義だけが所有する。
  const codeMode =
    getModelCatalog()
      .catalog.models.find(
        (entry) =>
          entry.provider === "codex" && entry.modelIdentifier === model,
      )
      ?.executionFeatures.includes("codex_code_mode") === true;

  const effort = value.effort as "low" | "medium" | "high";
  const taskRole = value.taskRole as "executor" | "reviewer";
  const reviewer = taskRole === "reviewer";
  const permissionProfile = reviewer
    ? WORKSPACE_REVIEW_PROFILE
    : "crdd-executor";
  const workspaceAccess = taskRole === "executor" ? "write" : "read";
  const homeDeny = reviewer ? ',"/provider-home"="deny"' : "";
  return Object.freeze({
    status: "candidate" as const,
    reason: "task_packet_and_authority_required",
    spawnAllowed: false,
    providerEffectAllowed: false,
    provider: "codex" as const,
    mode: "isolated_task" as const,
    taskRole,
    command: locations.commandPath ?? "codex",
    exactModel: model,
    effort,
    speedMode: "normal" as const,
    argv: Object.freeze([
      "exec",
      "--ephemeral",
      ...(taskRole === "executor" ? ["--approve-for-me"] : []),
      "--ignore-user-config",
      "--ignore-rules",
      "--strict-config",
      "--model",
      model,
      "--config",
      `model_reasoning_effort="${effort}"`,
      "--config",
      "features.respect_system_proxy=true",
      "--config",
      `features.code_mode=${codeMode ? "true" : "false"}`,
      "--config",
      codeMode
        ? "features.code_mode_host={enabled=true,disable_in_process_fallback=true}"
        : "features.code_mode_host=false",
      ...(codeMode ? ["--config", "features.code_mode_only=true"] : []),
      "--config",
      "features.shell_tool=true",
      "--config",
      `features.unified_exec=${taskRole === "executor" ? "true" : "false"}`,
      ...(taskRole === "reviewer"
        ? ["--config", 'approval_policy="never"']
        : []),
      "--config",
      'web_search="disabled"',
      "--config",
      "features.plugins=false",
      "--config",
      "features.memories=false",
      "--config",
      "features.multi_agent=false",
      "--config",
      "features.multi_agent_v2=false",
      "--config",
      "memories.generate_memories=false",
      "--config",
      "memories.use_memories=false",
      "--config",
      "project_doc_max_bytes=0",
      "--config",
      `default_permissions="${permissionProfile}"`,
      "--config",
      // コンテナの/tmpは操作ごとの一時領域で、Codex本体と同じ実体をコマンドからも読み書きさせる。
      `permissions.${permissionProfile}.filesystem={":root"="deny",":minimal"="read",":workspace_roots"={"."="${workspaceAccess}"},"${locations.commandPath ?? "codex"}"="read"${homeDeny},"/tmp"="write"}`,
      "--config",
      `permissions.${permissionProfile}.network.enabled=false`,
      // コマンドの一時Fileも同じ/tmpへ置き、作業領域を汚さない。
      "--config",
      'shell_environment_policy.set={TMPDIR="/tmp"}',
      // --sandbox は名前付き権限を上書きするため併用しない。
      "--skip-git-repo-check",
      "--cd",
      locations.workingDirectory ?? ".",
      "--json",
      "--output-schema",
      taskRole === "executor"
        ? (locations.executorSchemaPath ?? EXECUTOR_SCHEMA_PATH)
        : (locations.reviewerSchemaPath ?? REVIEWER_SCHEMA_PATH),
      "--color",
      "never",
      "-",
    ]),
    environment: Object.freeze({
      ...(locations.providerHomeDirectory
        ? { CODEX_HOME: locations.providerHomeDirectory }
        : {}),
      CODEX_DISABLE_AUTO_UPDATE: "1",
    }),
    explicitSandboxOption: reviewer
      ? "workspace_reviewer_read_only_permissions"
      : "approve_for_me_executor_reviewer_read_only",
    approvalMode:
      taskRole === "executor"
        ? "automatic_review_workspace_write"
        : "never_read_only",
    taskPromptTransport: "stdin_only" as const,
    structuredEventTransport: "fixed_cli_jsonl_v0_164_0" as const,
    taskPromptInArgvAllowed: false,
    reviewerFilesystemOrShellToolAllowed: reviewer,
    reviewerInput: "read_only_workspace",
    commandNetworkAccessAllowed: false,
    webSearchAllowed: false,
    mcpAllowed: false,
    pluginAllowed: false,
    subagentAllowed: false,
    memoryAllowed: false,
    projectInstructionsLoaded: false,
    userConfigLoaded: false,
    providerHomeCommandReadAllowed: false,
    sessionPersistenceAllowed: false,
    loginPolicy: "existing_chatgpt_subscription_oauth" as const,
    billingPolicy: billingPolicy,
    apiKeyAllowed: false,
    paidApiFallbackAllowed: false,
    additionalCreditPurchaseAllowed: false,
    automaticPlanSwitchAllowed: false,
  });
}

/**
 * Codex向け助言コマンドを生成する。
 *
 * @responsibility 固定Codex配布物へToolなし・標準入力・JSONL出力の一回助言を割り当てる。
 * @trace ARCH-000010
 * @trace ARCH-000015
 * @input input: 検証済みProvider Model選定（識別子・識別種別・推論強度）。
 * @returns Codex助言コマンド計画。
 * @precondition input.providerはcodexである。
 * @postcondition argv末尾は標準入力を示す`-`で、Prompt本文を含まない。
 * @effect N/A: コマンド計画を生成するだけである。
 * @failure N/A: 共通計画入口で技術対応を検証済みの入力だけを受け取る。
 * @invariant 配置は信頼した構成側の値だけを使い、Catalogや外部要求から受け付けない。
 * @boundary 助言の起動計画とCodex CLIの間。
 * @security Filesystem Tool、Web、MCP、Plugin、MemoryおよびSubagentを無効化する。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
export function planCodexAdviceCommand(
  input: ProviderModelSelection,
  locations: ProviderExecutionLocations = {},
): Omit<ProviderAdvicePlan, "catalogIdentity"> {
  return Object.freeze({
    provider: "codex" as const,
    command: locations.commandPath ?? "codex",
    argv: Object.freeze([
      "exec",
      "--ephemeral",
      "--ignore-user-config",
      "--ignore-rules",
      "--strict-config",
      "--model",
      input.modelIdentifier,
      "--config",
      `model_reasoning_effort="${input.reasoningEffort}"`,
      "--config",
      "suppress_unstable_features_warning=true",
      "--config",
      "features.respect_system_proxy=true",
      "--config",
      "features.code_mode=true",
      "--config",
      "features.code_mode_host={enabled=true,disable_in_process_fallback=true}",
      "--config",
      "features.code_mode_interrupt=true",
      "--config",
      "features.code_mode_only=true",
      "--config",
      "features.shell_tool=false",
      "--config",
      "features.unified_exec=false",
      "--config",
      'approval_policy="never"',
      "--config",
      'web_search="disabled"',
      "--config",
      "features.plugins=false",
      "--config",
      "features.memories=false",
      "--config",
      "features.multi_agent=false",
      "--config",
      "features.multi_agent_v2=false",
      "--config",
      "memories.generate_memories=false",
      "--config",
      "memories.use_memories=false",
      "--config",
      "project_doc_max_bytes=0",
      "--sandbox",
      "read-only",
      "--skip-git-repo-check",
      "--json",
      "--color",
      "never",
      "-",
    ]),
    environment: Object.freeze({
      ...(locations.providerHomeDirectory
        ? { CODEX_HOME: locations.providerHomeDirectory }
        : {}),
      CODEX_DISABLE_AUTO_UPDATE: "1",
    }),
    modelIdentifier: input.modelIdentifier,
    identifierKind: input.identifierKind,
    reasoningEffort: input.reasoningEffort,
    promptTransport: "stdin_only" as const,
    resultTransport: "codex_cli_jsonl" as const,
    toolsAllowed: false as const,
    sessionPersistenceAllowed: false as const,
  });
}
