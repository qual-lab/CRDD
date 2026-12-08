/**
 * リポジトリの外部送信方針を開始時に確定し、同じ操作に限って照合する。
 * @responsibility 固定コミットの方針と現在の追加Hostを結合する。技術的な通信制限と人間の継続判断は所有しない。
 * @trace ARCH-000015
 * @boundary 同じリポジトリ・操作の外部送信に限り、方針を利用できる。
 */

import { createHash } from "node:crypto";
import {
  EXTERNAL_SEND_POLICY_RELATIVE_PATH,
  readNetworkPolicy,
} from "@qual-lab/crdd-configuration-model";
import {
  getRepository,
  type Repository,
  readCommitFile,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import { createCapabilityKind } from "./capability.ts";
import {
  borrowRepositorySource,
  verifyOwnedOperationManagementCapability,
  verifyRepositoryBindingCapability,
} from "./host.ts";
import {
  parseUnambiguousJsonDocument,
  snapshotPlainArray,
  snapshotPlainRecord,
} from "./validation.ts";

export const EXTERNAL_SEND_POLICY_FILE = EXTERNAL_SEND_POLICY_RELATIVE_PATH;

const EXTERNAL_SEND_POLICY_SCHEMA = "crdd-coordinator/external-send-policy/v3";

const TOP_LEVEL_KEYS = new Set([
  "schema",
  "enabled",
  "policyId",
  "informationClassification",
  "decisionAuthority",
  "destinations",
]);
const DESTINATION_KEYS = new Set([
  "provider",
  "accountTenantBoundary",
  "subscriptionOffering",
  "purposeOperations",
  "retentionDeletion",
  "secondaryUseTraining",
  "onwardTransferSubprocessing",
  "termsPolicyIdentity",
  "boundaryResolution",
]);
const PURPOSES = Object.freeze([
  "task_execution",
  "independent_review",
  "bounded_remediation",
]);
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._/:@+-]{0,255}$/u;

/**
 * external-send-policy-runtimeで使用するProviderの値契約を定義する。
 *
 * @responsibility ProviderのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000015
 * @shape Providerが表すProperty、識別子およびRelationを型として固定する。
 * @invariant Providerで宣言した値と責務の対応を維持する。
 * @boundary N/A: Providerの宣言は外部境界を開かない。
 * @security ProviderはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility Providerの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type Provider = "codex" | "claude";
/**
 * external-send-policy-runtimeで使用するDestinationの値契約を定義する。
 *
 * @responsibility DestinationのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000015
 * @shape Destinationが表すProperty、識別子およびRelationを型として固定する。
 * @invariant Destinationで宣言した値と責務の対応を維持する。
 * @boundary N/A: Destinationの宣言は外部境界を開かない。
 * @security DestinationはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility Destinationの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type Destination = Readonly<{
  provider: Provider;
  accountTenantBoundary: string;
  subscriptionOffering: "chatgpt_subscription_oauth" | "claude_max";
  purposeOperations: readonly string[];
  retentionDeletion: string;
  secondaryUseTraining: string;
  onwardTransferSubprocessing: string;
  termsPolicyIdentity: string;
  boundaryResolution: "authorized_repository_request";
}>;
/**
 * external-send-policy-runtimeで使用するExternal Send Policyの値契約を定義する。
 *
 * @responsibility External Send PolicyのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000015
 * @shape ExternalSendPolicyが表すProperty、識別子およびRelationを型として固定する。
 * @invariant ExternalSendPolicyで宣言した値と責務の対応を維持する。
 * @boundary N/A: ExternalSendPolicyの宣言は外部境界を開かない。
 * @security ExternalSendPolicyはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility ExternalSendPolicyの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type ExternalSendPolicy = Readonly<{
  schema: typeof EXTERNAL_SEND_POLICY_SCHEMA;
  enabled: boolean;
  policyId: string;
  informationClassification: "public" | "internal" | "confidential";
  decisionAuthority: "authenticated_local_user";
  destinations: readonly Destination[];
  policyHash: string;
  sourceRevision: string;
  sourceFileHash: string;
}>;
/**
 * external-send-policy-runtimeで使用するPolicy 記録の値契約を定義する。
 *
 * @responsibility Policy 記録のProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000015
 * @shape PolicyRecordが表すProperty、識別子およびRelationを型として固定する。
 * @invariant PolicyRecordで宣言した値と責務の対応を維持する。
 * @boundary N/A: PolicyRecordの宣言は外部境界を開かない。
 * @security PolicyRecordはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility PolicyRecordの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type PolicyRecord = Readonly<{
  managementCapability: object;
  repositoryBindingCapability: object;
  operationId: string;
  policy: ResolvedExternalSendPolicy;
}>;

/**
 * 同じRepository設定から固定したProvider別通信条件。
 * @responsibility 役割では分けずProvider固有集合だけを分離する。
 * @trace ARCH-000015
 * @shape codexとclaudeの不変Policy。
 * @invariant File Hashを同意の意味へ混入させない。
 * @boundary 設定Readerから既存同意・実行への値搬送。
 * @security 値はAuthorityではなく実行条件。
 * @compatibility loginでは使用しない。
 */

/**
 * Git固定の送信方針と現在通信Snapshotの結合。
 * @responsibility 既存policyHashの意味を変えず別の通信相関を保持する。
 * @trace ARCH-000015
 * @shape ExternalSendPolicyとRepository追加Host。
 * @invariant 同意後に設定を再読しない。
 * @boundary 非公開Policy Recordと同意・Grant。
 * @security 追加Hostだけで実行許可を発行しない。
 * @compatibility 旧送信方針のHash・Revisionは不変更。
 */
export type ResolvedExternalSendPolicy = ExternalSendPolicy &
  Readonly<{ additionalHosts: readonly string[] }>;

/**
 * 選択Repositoryの現在通信先を一回だけ固定する。
 * @responsibility Domain読取りとDI技術構成を同じRootへ接続する。
 * @trace ARCH-000015
 * @input repositoryRoot: 検証済みRepository Root。
 * @returns readyとProvider別Policy、又は固定blocked。
 * @precondition 呼出し元で対象Repositoryへの現在認可を確認する。
 * @postcondition 他Repositoryの設定・Provider Homeを参照しない。
 * @effect Domain Readerによる読取りだけ。書込み・Docker・Networkなし。
 * @failure 読取り不能・不正Hostはblocked。
 * @invariant 同じ追加配列を両Providerへ一回ずつ適用する。
 * @boundary Workbench・Taskの準備と専門Package。
 * @security Path・本文・File Hash・秘密を返さず、許可を発行しない。
 * @concurrency 返却後のFile変更を現在Snapshotへ反映しない。
 */
export function readRepositoryNetworkHosts(repositoryRoot: Repository) {
  const read = readNetworkPolicy(resolveVerifiedRepositoryRoot(repositoryRoot));
  if (read.status !== "ready")
    return Object.freeze({ status: "blocked" as const, reason: read.reason });
  return Object.freeze({
    status: "ready" as const,
    additionalHosts: Object.freeze([...read.policy.allowedHosts]),
  });
}

const policies = createCapabilityKind<PolicyRecord>();

/**
 * Identifierを安全条件の下で処理する。
 *
 * @responsibility Identifierの安全条件、拒否条件、終了結果境界を所有する。
 * @trace ARCH-000015
 * @input value: unknown
 * @returns safeIdentifierの計算結果を返す。
 * @precondition 「value: unknown」がsafeIdentifierの入力契約を満たす。
 * @postcondition safeIdentifierの責務を完了した結果だけを返す。
 * @effect N/A: safeIdentifierは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: safeIdentifierは独自の失敗分岐を所有しない。
 * @invariant safeIdentifierは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: safeIdentifierはProcess内の同一Subsystemで完結する。
 * @security safeIdentifierはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: safeIdentifierは共有非同期状態を持たない同期処理である。
 */
function safeIdentifier(value: unknown) {
  return typeof value === "string" && SAFE_ID.test(value) ? value : null;
}

/**
 * Destinationを固定Schemaへ正規化する。
 *
 * @responsibility Destinationの入力検証、正規化規則、不正値の拒否境界を所有する。
 * @trace ARCH-000015
 * @input raw: unknown
 * @returns Destination | nullを返す。
 * @precondition 「raw: unknown」がnormalizeDestinationの入力契約を満たす。
 * @postcondition normalizeDestinationの責務を完了した結果だけを返す。
 * @effect N/A: normalizeDestinationは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: normalizeDestinationは独自の失敗分岐を所有しない。
 * @invariant normalizeDestinationは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: normalizeDestinationはProcess内の同一Subsystemで完結する。
 * @security normalizeDestinationはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: normalizeDestinationは共有非同期状態を持たない同期処理である。
 */
function normalizeDestination(raw: unknown): Destination | null {
  const value = snapshotPlainRecord(raw, DESTINATION_KEYS);
  const purposes = value
    ? snapshotPlainArray<string>(value.purposeOperations, PURPOSES.length)
    : null;
  const provider = value?.provider;
  const offering = value?.subscriptionOffering;
  const expected =
    provider === "codex"
      ? Object.freeze({
          accountTenantBoundary:
            "selected_user_dedicated_provider_home_session",
          subscriptionOffering: "chatgpt_subscription_oauth",
          retentionDeletion:
            "provider_terms_and_settings_apply_runtime_not_verified",
          secondaryUseTraining:
            "provider_terms_and_settings_apply_runtime_not_verified",
          onwardTransferSubprocessing:
            "provider_terms_and_settings_apply_runtime_not_verified",
          termsPolicyIdentity: "openai-consumer-terms-runtime-not-verified",
        })
      : provider === "claude"
        ? Object.freeze({
            accountTenantBoundary:
              "selected_user_dedicated_provider_home_session",
            subscriptionOffering: "claude_max",
            retentionDeletion:
              "provider_terms_and_settings_apply_runtime_not_verified",
            secondaryUseTraining:
              "provider_terms_and_settings_apply_runtime_not_verified",
            onwardTransferSubprocessing:
              "provider_terms_and_settings_apply_runtime_not_verified",
            termsPolicyIdentity:
              "anthropic-consumer-terms-runtime-not-verified",
          })
        : null;
  if (
    !value ||
    !expected ||
    value.accountTenantBoundary !== expected.accountTenantBoundary ||
    value.subscriptionOffering !== expected.subscriptionOffering ||
    value.retentionDeletion !== expected.retentionDeletion ||
    value.secondaryUseTraining !== expected.secondaryUseTraining ||
    value.onwardTransferSubprocessing !==
      expected.onwardTransferSubprocessing ||
    value.termsPolicyIdentity !== expected.termsPolicyIdentity ||
    value.boundaryResolution !== "authorized_repository_request" ||
    purposes?.status !== "ok" ||
    purposes.value.length !== PURPOSES.length ||
    purposes.value.some((item, index) => item !== PURPOSES[index]) ||
    !safeIdentifier(value.accountTenantBoundary)
  ) {
    return null;
  }
  return Object.freeze({
    provider: provider as Provider,
    accountTenantBoundary: value.accountTenantBoundary as string,
    subscriptionOffering: offering as Destination["subscriptionOffering"],
    purposeOperations: PURPOSES,
    retentionDeletion: value.retentionDeletion as string,
    secondaryUseTraining: value.secondaryUseTraining as string,
    onwardTransferSubprocessing: value.onwardTransferSubprocessing as string,
    termsPolicyIdentity: value.termsPolicyIdentity as string,
    boundaryResolution: "authorized_repository_request",
  });
}

/**
 * canonical Policy Payloadを決定する。
 *
 * @responsibility canonical Policy Payloadの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000015
 * @input policy: Omit<ExternalSendPolicy, "policyHash">
 * @returns canonicalPolicyPayloadの計算結果を返す。
 * @precondition 「policy: Omit<ExternalSendPolicy, "policyHash">」がcanonicalPolicyPayloadの入力契約を満たす。
 * @postcondition canonicalPolicyPayloadの責務を完了した結果だけを返す。
 * @effect N/A: canonicalPolicyPayloadは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: canonicalPolicyPayloadは独自の失敗分岐を所有しない。
 * @invariant canonicalPolicyPayloadは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: canonicalPolicyPayloadはProcess内の同一Subsystemで完結する。
 * @security canonicalPolicyPayloadはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: canonicalPolicyPayloadは共有非同期状態を持たない同期処理である。
 */
function canonicalPolicyPayload(
  policy: Omit<ExternalSendPolicy, "policyHash">,
) {
  return JSON.stringify({
    schema: policy.schema,
    enabled: policy.enabled,
    policyId: policy.policyId,
    informationClassification: policy.informationClassification,
    decisionAuthority: policy.decisionAuthority,
    destinations: policy.destinations.map((destination) => ({
      provider: destination.provider,
      accountTenantBoundary: destination.accountTenantBoundary,
      subscriptionOffering: destination.subscriptionOffering,
      purposeOperations: destination.purposeOperations,
      retentionDeletion: destination.retentionDeletion,
      secondaryUseTraining: destination.secondaryUseTraining,
      onwardTransferSubprocessing: destination.onwardTransferSubprocessing,
      termsPolicyIdentity: destination.termsPolicyIdentity,
      boundaryResolution: destination.boundaryResolution,
    })),
    sourceRevision: policy.sourceRevision,
    sourceFileHash: policy.sourceFileHash,
  });
}

/**
 * External Send Policy 候補を機械利用可能な契約へ変換する。
 *
 * @responsibility External Send Policy 候補の入力Schema、決定論的変換、変換不能時の拒否境界を所有する。
 * @trace ARCH-000015
 * @input raw: unknown、sourceRevision: string、sourceFileHash: string
 * @returns ExternalSendPolicy | nullを返す。
 * @precondition 「raw: unknown、sourceRevision: string、sourceFileHash: string」がcompileExternalSendPolicyCandidateの入力契約を満たす。
 * @postcondition compileExternalSendPolicyCandidateの責務を完了した結果だけを返す。
 * @effect N/A: compileExternalSendPolicyCandidateは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: compileExternalSendPolicyCandidateは独自の失敗分岐を所有しない。
 * @invariant compileExternalSendPolicyCandidateは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: compileExternalSendPolicyCandidateはProcess内の同一Subsystemで完結する。
 * @security compileExternalSendPolicyCandidateはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: compileExternalSendPolicyCandidateは共有非同期状態を持たない同期処理である。
 */
export function compileExternalSendPolicyCandidate(
  raw: unknown,
  sourceRevision: string,
  sourceFileHash: string,
): ExternalSendPolicy | null {
  const value = snapshotPlainRecord(raw, TOP_LEVEL_KEYS);
  const destinationValues = value
    ? snapshotPlainArray(value.destinations, 2)
    : null;
  const destinations =
    destinationValues?.status === "ok"
      ? destinationValues.value.map(normalizeDestination)
      : null;
  if (
    value?.schema !== EXTERNAL_SEND_POLICY_SCHEMA ||
    typeof value.enabled !== "boolean" ||
    !safeIdentifier(value.policyId) ||
    !["public", "internal", "confidential"].includes(
      value.informationClassification as string,
    ) ||
    value.decisionAuthority !== "authenticated_local_user" ||
    !destinations ||
    destinations.length !== 2 ||
    destinations.some((item) => item === null) ||
    destinations[0]?.provider !== "codex" ||
    destinations[1]?.provider !== "claude"
  ) {
    return null;
  }
  const withoutHash = Object.freeze({
    schema: EXTERNAL_SEND_POLICY_SCHEMA,
    enabled: value.enabled,
    policyId: value.policyId as string,
    informationClassification: value.informationClassification as
      | "public"
      | "internal"
      | "confidential",
    decisionAuthority: "authenticated_local_user" as const,
    destinations: Object.freeze(destinations as Destination[]),
    sourceRevision,
    sourceFileHash,
  });
  return Object.freeze({
    ...withoutHash,
    policyHash: createHash("sha256")
      .update("crdd-external-send-policy-v3\0")
      .update(canonicalPolicyPayload(withoutHash))
      .digest("hex"),
  });
}

/**
 * Runtime 所有 External Send Policyを一意に解決する。
 *
 * @responsibility Runtime 所有 External Send Policyの候補集合、解決規則、曖昧時の拒否境界を所有する。
 * @trace ARCH-000015
 * @input managementCapability: unknown、repositoryBindingCapability: unknown
 * @returns resolveExternalSendPolicyの計算結果を返す。
 * @precondition 「managementCapability: unknown、repositoryBindingCapability: unknown」がresolveExternalSendPolicyの入力契約を満たす。
 * @postcondition resolveExternalSendPolicyの責務を完了した結果だけを返す。
 * @effect 固定版の送信方針と現在のRepository通信設定を読み、既存の非公開PolicyRecordへ保持する。
 * @failure resolveExternalSendPolicyは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant resolveExternalSendPolicyは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 固定Git Snapshot、現在Filesystemおよび外部送信前の同意入力。
 * @security resolveExternalSendPolicyはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: resolveExternalSendPolicyは共有非同期状態を持たない同期処理である。
 */
export function resolveExternalSendPolicy(
  managementCapability: unknown,
  repositoryBindingCapability: unknown,
) {
  try {
    if (
      !managementCapability ||
      typeof managementCapability !== "object" ||
      !repositoryBindingCapability ||
      typeof repositoryBindingCapability !== "object"
    ) {
      return null;
    }
    const operation =
      verifyOwnedOperationManagementCapability(managementCapability);
    const source = borrowRepositorySource(
      repositoryBindingCapability,
      managementCapability,
      "external_send",
    );
    if (!source || source.operationId !== operation.operationId) {
      return null;
    }
    const verified = getRepository(source.repositoryRoot);
    if (verified.status !== "completed") return null;
    const file = readCommitFile(verified.capability, {
      commit: source.revision,
      path: EXTERNAL_SEND_POLICY_FILE,
    });
    if (file?.mode !== "100644") return null;
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(
      file.bytes,
    );
    const policy = compileExternalSendPolicyCandidate(
      parseUnambiguousJsonDocument(decoded),
      source.revision,
      file.sha256,
    );
    const network = readRepositoryNetworkHosts(verified.capability);
    const reverified = verifyRepositoryBindingCapability(
      repositoryBindingCapability,
      managementCapability,
      "external_send",
    );
    if (
      !policy ||
      network.status !== "ready" ||
      reverified?.revision !== policy.sourceRevision
    )
      return null;
    if (!policy.enabled) {
      return Object.freeze({
        status: "disabled" as const,
        capability: null,
        policyId: policy.policyId,
        policyHash: policy.policyHash,
        sourceRevision: policy.sourceRevision,
        hostPathReported: false,
        rawPolicyReported: false,
      });
    }
    const capability = Object.freeze({});
    policies.issue(
      capability,
      Object.freeze({
        managementCapability,
        repositoryBindingCapability,
        operationId: operation.operationId,
        policy: Object.freeze({
          ...policy,
          additionalHosts: network.additionalHosts,
        }),
      }),
    );
    return Object.freeze({
      status: "resolved" as const,
      capability,
      policyId: policy.policyId,
      policyHash: policy.policyHash,
      informationClassification: policy.informationClassification,
      sourceRevision: policy.sourceRevision,
      hostPathReported: false,
      rawPolicyReported: false,
    });
  } catch {
    return null;
  }
}

/**
 * Runtime 所有 External Send Policyを検証する。
 *
 * @responsibility Runtime 所有 External Send Policyの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000015
 * @input capability: unknown、managementCapability: unknown、repositoryBindingCapability: unknown
 * @returns verifyExternalSendPolicyの計算結果を返す。
 * @precondition 「capability: unknown、managementCapability: unknown、repositoryBindingCapability: unknown」がverifyExternalSendPolicyの入力契約を満たす。
 * @postcondition verifyExternalSendPolicyの責務を完了した結果だけを返す。
 * @effect N/A: verifyExternalSendPolicyは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure verifyExternalSendPolicyは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifyExternalSendPolicyは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: verifyExternalSendPolicyはProcess内の同一Subsystemで完結する。
 * @security verifyExternalSendPolicyはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: verifyExternalSendPolicyは共有非同期状態を持たない同期処理である。
 */
export function verifyExternalSendPolicy(
  capability: unknown,
  managementCapability: unknown,
  repositoryBindingCapability: unknown,
) {
  try {
    if (!capability || typeof capability !== "object") return null;
    const record = policies.read(capability);
    if (
      !record ||
      record.managementCapability !== managementCapability ||
      record.repositoryBindingCapability !== repositoryBindingCapability
    ) {
      return null;
    }
    const repository = verifyRepositoryBindingCapability(
      repositoryBindingCapability,
      managementCapability,
      "external_send",
    );
    return repository?.revision === record.policy.sourceRevision
      ? record.policy
      : null;
  } catch {
    return null;
  }
}
