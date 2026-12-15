/**
 * 基本計画検査用の合成値を構築する。
 * @responsibility 実Path・Image・認証情報を使用しない固定計画を試験へ渡す。
 * @trace ERB-IT-004
 * @level UT
 * @scope 値だけのfixture。実Command成立は主張しない。
 * @boundary Executor局所試験。
 */
import { PURPOSES } from "../../src/lifecycle/attempt.ts";
import { planExecution } from "@qual-lab/crdd-ai-adapter";
import type { AttemptPlan } from "../../src/lifecycle/types.ts";

/** 書込み可能な実行役に必須の`.git`・`.crdd`読取り専用保護。実所在を読まない合成値。 */
export const SYNTHETIC_WORKSPACE_PROTECTION = Object.freeze({
  gitKind: "directory",
});

/** 合成Taskの作業量。実Repositoryを読まない合成値。 */
export const SYNTHETIC_TASK_WORKLOAD = Object.freeze({
  readPathCount: 1,
  allowedPathCount: 1,
  acceptanceCriterionCount: 1,
  remediationFindingCount: 0,
});

/**
 * 共通の拒否反例へ使う有効な基本計画を返す。
 * @responsibility 元Capabilityと各Identityを合成値へ固定する。
 * @trace ERB-IT-004
 * @precondition N/A: 外部入力なし。
 * @stimulus 新しい計画値を生成する。
 * @observation 呼出し側が正例・変異の返値を確認する。
 * @oracle 基本検査は通るが、実Docker要求の成立とは区別する。
 * @cleanup N/A: 外部資源なし。
 * @boundary Executorの型付き合成入力。
 */
export function attemptPlan(): AttemptPlan {
  const suffix = "0101010101010101";
  return {
    provider: "claude",
    providerPlan: planExecution({
      provider: "claude",
      purpose: "task",
      modelSelection: {
        provider: "claude",
        modelIdentifier: "opus",
        identifierKind: "alias",
        reasoningEffort: "low",
      },
      input: {
        provider: "claude",
        mode: "isolated_task",
        taskRole: "executor",
        effort: "low",
        taskWorkload: SYNTHETIC_TASK_WORKLOAD,
      },
    }),
    operationId: "OP-123456",
    executionSelection: {
      provider: "claude",
      modelIdentifier: "opus",
      identifierKind: "alias",
      reasoningEffort: "low",
      purpose: "task",
    },
    providerHomeSourcePath: "C:/synthetic-not-accessed/home",
    providerHomeIdentityHash: "a".repeat(64),
    stableLogicalHomeBindingHash: "d".repeat(64),
    authContainerName: `crdd-auth-${suffix}`,
    providerContainerName: `crdd-claude-${suffix}`,
    proxyContainerName: `crdd-proxy-${suffix}`,
    internalNetworkName: `crdd-internal-${suffix}`,
    egressNetworkName: `crdd-egress-${suffix}`,
    ownershipLabel: `crdd.executor.runtime=${suffix}`,
    providerImageDigest: `sha256:${"1".repeat(64)}`,
    proxyImageDigest: `sha256:${"2".repeat(64)}`,
    subscriptionOffering: "claude_max",
    operationMode: "isolated_task",
    taskRole: "executor",
    taskWorkload: SYNTHETIC_TASK_WORKLOAD,
    providerInput: "Edit the synthetic candidate.",
    workspaceSourcePath: "C:/synthetic-not-accessed/work",
    workspaceMountMode: "read_write",
    workspaceProtection: SYNTHETIC_WORKSPACE_PROTECTION,
    additionalHosts: null,
    isolationRequest: {
      resources: [
        "create_provider",
        "create_proxy",
        "create_subscription_auth_probe",
        "create_internal_network",
        "create_egress_network",
      ].map((key) => ({
        kind: "network" as const,
        key,
        name: "crdd-synthetic",
        ownershipLabel: "crdd.executor.runtime=0101010101010101",
        internal: true,
      })),
      steps: PURPOSES.map((key) => ({
        action: "create" as const,
        key,
        resource: "create_provider",
        timeoutMs: 10000,
      })),
      cleanupOrder: [],
      setupTimeoutMs: 10000,
      unreceiptedAbsence: "retain",
      verifyLabelAbsence: false,
    },
  };
}
/** 製品Requestが受け取る所在・Home相関だけを合成Planから明示投影する。 @trace ERB-IT-004 */
export function attemptTarget(
  plan: AttemptPlan,
  workspaceSourcePath: string,
  temporarySourcePath: string,
) {
  return {
    operationId: plan.operationId,
    provider: plan.provider,
    workspaceSourcePath,
    temporarySourcePath,
    providerHomeSourcePath: plan.providerHomeSourcePath,
    providerHomeIdentityHash: plan.providerHomeIdentityHash,
    stableLogicalHomeBindingHash: plan.stableLogicalHomeBindingHash,
  };
}
