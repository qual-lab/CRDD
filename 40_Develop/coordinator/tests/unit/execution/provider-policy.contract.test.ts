/**
 * Doctorが表示するProviderの認証・課金・専用Homeの方針を確認する。
 *
 * @packageDocumentation
 * @responsibility 方針の説明が実行許可やProbeの観測と混同されないことを検査する。
 * @trace PRL-UT-006
 * @level UT
 * @scope provider、lifecycle
 * @boundary PRL-UT-006=N/A: Task状態遷移とAuthority判定は外部実行境界を持たない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { describeProviderPolicy } from "../../../src/lifecycle/environment.ts";

/**
 * Provider認証方針は標準Profileをsubscription OAuthへ限定するを検証する。
 *
 * @responsibility Provider認証方針は標準Profileをsubscription OAuthへ限定するの合否判定を所有する。
 * @trace PRL-UT-006
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Provider認証方針は標準Profileをsubscription OAuthへ限定するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-006=Direct Boundary: coordinator Test Source→対象契約
 */
test("Provider認証方針は標準Profileをsubscription OAuthへ限定する", () => {
  const contract = describeProviderPolicy();
  assert.equal(
    contract.authPolicies.codex.loginPolicy,
    "existing_chatgpt_plan_subscription_oauth",
  );
  assert.equal(
    contract.authPolicies.claude.loginPolicy,
    "existing_subscription_oauth",
  );
  assert.equal(contract.apiKeyAllowed, false);
  assert.equal(contract.additionalCreditPurchaseAllowed, false);
  assert.equal(contract.billingPolicy.defaultProfile, "subscription_only");
  assert.equal(
    contract.billingPolicy.defaultPaidApiDisposition,
    "prohibited_and_unsupported",
  );
  assert.equal(contract.billingPolicy.implicitFallbackAllowed, false);
  assert.equal(contract.billingPolicy.quotaExhaustionFallbackAllowed, false);
  assert.equal(contract.oauthTokenReadByRuntime, false);
  assert.equal(contract.rawAuthOutputRecorded, false);
  assert.equal(contract.authPolicies.codex.accountCardinality, 1);
  assert.equal(contract.authPolicies.codex.billingMode, "subscription_only");
  assert.equal(contract.authPolicies.codex.automaticPlanSwitchAllowed, false);
  assert.equal(contract.authPolicies.codex.paidApiProfileSelected, false);
  assert.equal(contract.authPolicies.codex.exactCliVersionRequired, true);
  assert.equal(contract.authPolicies.codex.exactCliVersionConfigured, false);
  assert.equal(
    contract.authPolicies.codex.usageSource,
    "selected_chatgpt_plan_included_usage",
  );
  assert.equal(
    contract.authPolicies.claude.usageSource,
    "selected_subscription_included_usage",
  );
  assert.equal(
    contract.authPolicies.claude.selectedAccountOfferingObserved,
    false,
  );
  assert.equal(
    contract.authPolicies.claude.authenticatedServiceTermsIdentity,
    "unresolved",
  );
  assert.equal(
    contract.authPolicies.claude.automatedSubscriptionUsePermission,
    "unresolved",
  );
  assert.equal(
    contract.authPolicies.claude.humanAccountAuthorityConfirmed,
    false,
  );
  assert.equal(
    contract.authPolicies.claude.accountAuthorityBinding,
    "not_implemented",
  );
  assert.equal(contract.authPolicies.claude.quotaProbe, "not_implemented");
  assert.equal(contract.authPolicies.claude.paidApiProfileSelected, false);
});

/**
 * 専用Provider HomeはProvider単位で永続しOperation cleanupへ含めないを検証する。
 *
 * @responsibility 専用Provider HomeはProvider単位で永続しOperation cleanupへ含めないの合否判定を所有する。
 * @trace PRL-UT-006
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 専用Provider HomeはProvider単位で永続しOperation cleanupへ含めないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-006=Direct Boundary: coordinator Test Source→対象契約
 */
test("専用Provider HomeはProvider単位で永続しOperation cleanupへ含めない", () => {
  const home = describeProviderPolicy().dedicatedProviderHome;
  assert.equal(home.scope, "canonical_provider_home_resource");
  assert.equal(home.persistentAcrossOperations, true);
  assert.equal(home.sharedAcrossRepositoriesForSameHome, true);
  assert.equal(home.hostDefaultHomeImportAllowed, false);
  assert.equal(home.otherProviderHomeSharingAllowed, false);
  assert.equal(home.operationCleanupOwned, false);
  assert.equal(
    home.protectionObservation,
    "node_physical_directory_observation_no_acl_verification",
  );
  assert.equal(home.selectedLocalUserBinder, "not_performed");
});

/**
 * 方針の表示に、今回の起動・回収・準備状況を示す項目を持たせない。
 * @trace PRL-UT-006
 * @boundary 診断の表示用の値。実行と隔離の観測は診断の別項目で確認する。
 */
test("DoctorのProvider方針は既知の方針だけを返し、実行権限を発行しない", () => {
  const policy = describeProviderPolicy();
  assert.deepEqual(Object.keys(policy).sort(), [
    "additionalCreditPurchaseAllowed",
    "apiKeyAllowed",
    "authPolicies",
    "authenticationPolicyState",
    "billingPolicy",
    "dedicatedProviderHome",
    "fixedDigestImageRequired",
    "modes",
    "oauthTokenReadByRuntime",
    "operationCapabilityIssued",
    "providerAutoUpdateAllowed",
    "providerSessionResumeAllowed",
    "providers",
    "rawAuthOutputRecorded",
  ]);
  assert.equal(policy.operationCapabilityIssued, false);
  assert.equal(policy.fixedDigestImageRequired, true);
});
