/**
 * configuration-model:unit:contractの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility configuration-model:unit:contractが所有する検証責務を実行する。
 * @trace RCM-UT-002
 * @level UT
 * @scope runtime-data、manifest
 * @boundary RCM-UT-002=N/A: Path分類、保持、清掃、回復判定規則は外部実行境界を持たない。
 */
import assert from "node:assert/strict";
import test from "node:test";

import { inspectRepositoryManifest } from "../../../src/manifest/validation.ts";

/**
 * Repository ManifestはIdentityと宣言だけを受理するを検証する。
 *
 * @responsibility Repository ManifestはIdentityと宣言だけを受理するの合否判定を所有する。
 * @trace RCM-UT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Repository ManifestはIdentityと宣言だけを受理するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-002=Direct Boundary: runtime-data Test Source→対象契約
 */
test("Repository ManifestはIdentityと宣言だけを受理する", () => {
  const manifest = inspectRepositoryManifest({
    projectId: "qual-lab.crdd",
    repositoryId: "qual-lab.crdd-standard",
    repositoryRole: "crdd-standard",
  });
  assert.deepEqual(manifest, {
    projectId: "qual-lab.crdd",
    repositoryId: "qual-lab.crdd-standard",
    repositoryRole: "crdd-standard",
  });
  // 撤去した表示名・能力・文脈・送信方針の欄は、旧形式の未知欄として拒否する。
  for (const removed of [
    { displayName: "CRDD" },
    { capabilities: ["coordinator"] },
    { contextSurfaces: ["crdd-context"] },
    { externalSendPolicy: "config/external-send-policy.json" },
  ])
    assert.equal(inspectRepositoryManifest({ ...manifest, ...removed }), null);
  assert.equal(
    inspectRepositoryManifest({ ...manifest, repositoryRoot: "C:\\secret" }),
    null,
  );
  assert.equal(
    inspectRepositoryManifest({ ...manifest, repositoryRole: "../bad" }),
    null,
  );
});

/**
 * Repository ManifestはProject IDとRepository IDの混同を拒否することを検証する。
 *
 * @responsibility ManifestのIdentity分離と、版の欄を含む旧形式の拒否の合否判定を所有する。
 * @trace RCM-UT-002
 * @precondition 版の欄を含む旧形式、Repository ID欠落および同値Identityの入力を使用する。
 * @stimulus 各入力をinspectRepositoryManifestへ渡す。
 * @observation Manifestの受理または拒否結果を観測する。
 * @oracle 版の欄を含む旧形式、欠落および同値Identityをすべて拒否する。
 * @cleanup N/A: 永続資源を作成しない。
 * @boundary RCM-UT-002=Direct Boundary: runtime-data Test Source→対象契約
 */
test("Repository ManifestはProject IDとRepository IDの混同を拒否する", () => {
  const base = {
    projectId: "qual-lab.crdd",
    repositoryId: "qual-lab.crdd-standard",
    repositoryRole: "crdd-standard",
  };
  assert.notEqual(inspectRepositoryManifest(base), null);
  for (const schema of [
    "crdd/repository-manifest/v1",
    "crdd/repository-manifest/v2",
  ])
    assert.equal(inspectRepositoryManifest({ ...base, schema }), null);
  assert.equal(
    inspectRepositoryManifest({
      projectId: base.projectId,
      repositoryRole: base.repositoryRole,
    }),
    null,
  );
  assert.equal(
    inspectRepositoryManifest({
      ...base,
      repositoryId: base.projectId,
    }),
    null,
  );
});
