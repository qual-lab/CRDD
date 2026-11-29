/**
 * coordinator:integration:external-send-policy-runtimeの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:external-send-policy-runtimeが所有する検証責務を実行する。
 * @trace EST-IT-004
 * @level IT
 * @scope external、send、policy、runtime
 * @boundary EST-IT-004=Related 2 Blocks: Application要求→Policy→Provider Adapter
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { deflateSync } from "node:zlib";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import { prepareFixtureRecovery } from "../support/recovery-repository.ts";
import { readState } from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";

import { parseUnambiguousJsonDocument } from "../../src/lifecycle/validation.ts";
import {
  compileExternalSendPolicyCandidate,
  resolveExternalSendPolicy,
} from "../../src/lifecycle/decision.ts";
import {
  cleanupOwnedOperationDirectories,
  createOwnedMountCapability,
  createOwnedOperationContextCapability,
  createOwnedOperationDirectories,
  createOwnedOperationManagementCapability,
} from "../../src/lifecycle/host.ts";
import { bindRepositoryOperation } from "../../src/lifecycle/host.ts";

const revision = "1".repeat(40);
const fileHash = "2".repeat(64);

/**
 * policyのTest準備責務を実行する。
 *
 * @responsibility policyがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace EST-IT-004
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus policyを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary EST-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
function policy() {
  const example = parseUnambiguousJsonDocument(
    fs.readFileSync(
      new URL(
        "../../../../template/.crdd/config/external-send-policy.example.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  assert.ok(example && typeof example === "object" && "enabled" in example);
  assert.equal(example.enabled, false);
  assert.equal(
    compileExternalSendPolicyCandidate(example, revision, fileHash)?.enabled,
    false,
  );
  return {
    ...example,
    policyId: "fixture-policy",
    informationClassification: "public",
    enabled: true,
  };
}

/**
 * writeObjectのTest準備責務を実行する。
 *
 * @responsibility writeObjectがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace EST-IT-004
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus writeObjectを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary EST-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
function writeObject(commonDirectory: string, type: string, bytes: Buffer) {
  const framed = Buffer.concat([
    Buffer.from(`${type} ${bytes.byteLength}\0`),
    bytes,
  ]);
  const id = createHash("sha1").update(framed).digest("hex");
  const target = path.join(
    commonDirectory,
    "objects",
    id.slice(0, 2),
    id.slice(2),
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, deflateSync(framed));
  return id;
}

/**
 * repositoryのTest準備責務を実行する。
 *
 * @responsibility repositoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace EST-IT-004
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus repositoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary EST-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
function repository(
  t: TestContext,
  policyText: string | null,
  options: Readonly<{
    includeUnrelatedGitlink?: boolean;
    policyMode?: "100644" | "160000";
  }> = {},
) {
  const { path: root, cleanup } =
    createRepositoryTestDirectory("crdd-policy-repo-");
  t.after(cleanup);
  const git = path.join(root, ".git");
  fs.mkdirSync(path.join(git, "refs", "heads"), { recursive: true });
  fs.writeFileSync(path.join(git, "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(
    path.join(git, "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n",
  );
  const treeBytes = policyText
    ? (() => {
        const policyObject =
          options.policyMode === "160000"
            ? writeObject(
                git,
                "commit",
                Buffer.from(
                  "tree 0000000000000000000000000000000000000000\n\npolicy gitlink\n",
                ),
              )
            : writeObject(git, "blob", Buffer.from(policyText));
        const configTree = writeObject(
          git,
          "tree",
          Buffer.concat([
            Buffer.from(
              `${options.policyMode ?? "100644"} external-send-policy.json\0`,
            ),
            Buffer.from(policyObject, "hex"),
          ]),
        );
        const crddTree = writeObject(
          git,
          "tree",
          Buffer.concat([
            Buffer.from("40000 config\0"),
            Buffer.from(configTree, "hex"),
          ]),
        );
        const entries = [
          Buffer.from("40000 .crdd\0"),
          Buffer.from(crddTree, "hex"),
        ];
        if (options.includeUnrelatedGitlink) {
          const submoduleCommit = writeObject(
            git,
            "commit",
            Buffer.from(
              "tree 0000000000000000000000000000000000000000\n\nsubmodule\n",
            ),
          );
          entries.push(
            Buffer.from("160000 00_CRDD\0"),
            Buffer.from(submoduleCommit, "hex"),
          );
        }
        return Buffer.concat(entries);
      })()
    : Buffer.alloc(0);
  const tree = writeObject(git, "tree", treeBytes);
  const commit = writeObject(
    git,
    "commit",
    Buffer.from(`tree ${tree}\n\nfixture\n`),
  );
  fs.writeFileSync(path.join(git, "refs", "heads", "main"), `${commit}\n`);
  return root;
}

/**
 * resolveのTest準備責務を実行する。
 *
 * @responsibility resolveがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace EST-IT-004
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus resolveを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary EST-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
function resolve(t: TestContext, root: string) {
  const hostDirectory = createRepositoryTestDirectory("crdd-policy-host-");
  const hostRoot = hostDirectory.path;
  fs.mkdirSync(path.join(hostRoot, ".git", "refs", "heads"), {
    recursive: true,
  });
  fs.mkdirSync(path.join(hostRoot, ".git", "info"));
  fs.writeFileSync(
    path.join(hostRoot, ".git", "HEAD"),
    "ref: refs/heads/main\n",
  );
  fs.writeFileSync(
    path.join(hostRoot, ".git", "refs", "heads", "main"),
    `${"1".repeat(40)}\n`,
  );
  fs.writeFileSync(
    path.join(hostRoot, ".git", "config"),
    "[core]\nrepositoryformatversion = 0\nbare = false\n",
  );
  fs.writeFileSync(path.join(hostRoot, ".git", "info", "exclude"), ".crdd/\n");
  const hostRepository = getRepository(hostRoot);
  assert.equal(hostRepository.status, "completed");
  let owned: ReturnType<typeof createOwnedOperationDirectories> | null = null;
  t.after(() => {
    assert.ok(owned, "Host生成未確定時は親Rootを保持する");
    const currentOwned = owned;
    assert.ok(currentOwned.directories);
    const operationRoot = currentOwned.directories.root;
    cleanupOwnedOperationDirectories(currentOwned);
    assert.throws(() => fs.lstatSync(operationRoot), {
      code: "ENOENT",
    });
    const state = readState(prepareFixtureRecovery(hostRepository.capability), {
      scope: "recovery",
    });
    assert.equal(state.status, "completed");
    assert.equal(state.lockReleased, true);
    const host = state.value?.snapshot.operations.find(
      (item) => item.kind === "host_operation",
    );
    assert.equal(host?.phase, "terminal");
    assert.equal(host?.cleanup, "confirmed");
    hostDirectory.cleanup();
  });
  assert.equal(path.dirname(hostDirectory.path), path.dirname(root));
  owned = createOwnedOperationDirectories({
    root: hostRepository.capability,
    purpose: "task",
    recordingCurrent: () =>
      resolveVerifiedRepositoryRoot(hostRepository.capability) === hostRoot,
  });
  assert.ok(owned.directories);
  assert.equal(
    path.dirname(owned.directories.root),
    path.join(hostRoot, ".crdd", "coordinator"),
  );
  const management = createOwnedOperationManagementCapability(
    createOwnedOperationContextCapability(owned),
    createOwnedMountCapability(owned),
  );
  const bound = bindRepositoryOperation(management, root);
  assert.ok(bound);
  return resolveExternalSendPolicy(
    management,
    bound.repositoryBindingCapability,
  );
}

/**
 * Repository所有Policy v3の分類・Provider別処理境界を検証する。
 *
 * @responsibility Repository所有Policyの閉形式とHashの合否判定を所有する。
 * @trace EST-IT-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 合成Policyと固定Revision／File Hashを渡す。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("Repository所有Policy v3の分類・Provider別処理境界を固定する", () => {
  const compiled = compileExternalSendPolicyCandidate(
    policy(),
    revision,
    fileHash,
  );
  assert.ok(compiled);
  assert.equal(compiled.sourceRevision, revision);
  assert.equal(compiled.sourceFileHash, fileHash);
  assert.equal(compiled.schema, "crdd-coordinator/external-send-policy/v3");
  assert.equal(compiled.informationClassification, "public");
  assert.equal(compiled.decisionAuthority, "authenticated_local_user");
  assert.equal(compiled.enabled, true);
  assert.equal(compiled.destinations.length, 2);
  assert.deepEqual(
    compiled.destinations.map((destination) => destination.boundaryResolution),
    ["authorized_repository_request", "authorized_repository_request"],
  );
  assert.deepEqual(
    compiled.destinations.map((destination) => destination.retentionDeletion),
    [
      "provider_terms_and_settings_apply_runtime_not_verified",
      "provider_terms_and_settings_apply_runtime_not_verified",
    ],
  );
  assert.match(compiled.policyHash, /^[0-9a-f]{64}$/u);
});

/**
 * Policy版と入力起点をHashへ結合し、旧形式を認可に読み替えない。
 * @responsibility 旧版の閉拒否、新版のHash、旧Hashの非互換を確認する。
 * @trace EST-IT-004
 * @precondition 同梱設定から合成したPolicyだけを利用する。
 * @stimulus v2の本文とHash、v3、Revision差・File Hash差を与える。
 * @observation Policyの受理可否とHash値。
 * @oracle v2は拒否、v3は版・Revision・入力Fileへ結合する別Hashを返す。
 * @cleanup N/A: メモリ内の合成値だけを利用する。
 * @boundary Policyコンパイル。外部通信と送信権限の付与を行わない。
 */
test("v2と旧Hashをv3へ読み替えず、現行Hashを固定Revisionと入力へ結合する", () => {
  const raw = policy();
  const compiled = compileExternalSendPolicyCandidate(raw, revision, fileHash);
  assert.ok(compiled);
  const { policyHash, ...canonicalV3 } = compiled;
  assert.equal(
    policyHash,
    createHash("sha256")
      .update("crdd-external-send-policy-v3\0")
      .update(JSON.stringify(canonicalV3))
      .digest("hex"),
  );
  const { destinations, sourceRevision, sourceFileHash, ...v3Base } =
    canonicalV3;
  const legacy = {
    ...v3Base,
    schema: "crdd-coordinator/external-send-policy/v2",
    candidatePersistenceAllowed: true,
    candidateRetentionHours: 24,
    candidatePhysicalDeletion:
      "next_safe_runtime_entry_after_expiry_or_explicit_discard",
    destinations,
  };
  const legacyHash = createHash("sha256")
    .update("crdd-external-send-policy-v2\0")
    .update(JSON.stringify({ ...legacy, sourceRevision, sourceFileHash }))
    .digest("hex");
  assert.notEqual(policyHash, legacyHash);
  assert.equal(
    compileExternalSendPolicyCandidate(legacy, revision, fileHash),
    null,
  );
  assert.equal(
    compileExternalSendPolicyCandidate(
      { ...raw, schema: legacy.schema },
      revision,
      fileHash,
    ),
    null,
  );
  assert.equal(
    compileExternalSendPolicyCandidate(
      { ...raw, policyHash: legacyHash },
      revision,
      fileHash,
    ),
    null,
  );
  for (const [start, hash] of [
    ["3".repeat(40), fileHash],
    [revision, "4".repeat(64)],
  ] as const) {
    const changed = compileExternalSendPolicyCandidate(raw, start, hash);
    assert.ok(changed);
    assert.notEqual(changed.policyHash, policyHash);
  }
});

/**
 * 廃止した対話確認の設定を現行の認可として読み替えない。
 * @responsibility フロントAIによる明示移行と製品の互換拒否を区別する。
 * @trace EST-IT-004
 * @precondition 新形式の合成Policyだけを使用する。
 * @stimulus 両Providerの確認方式又は規約識別を旧値へ一軸ずつ戻す。
 * @observation Policyのコンパイル結果。
 * @oracle 旧値は拒否し、新値は元のenabledを保って受理する。
 * @cleanup N/A: 局所値だけで外部資源を作らない。
 * @boundary 設定値の検査。実際の認可・通信・規約検証ではない。
 */
test("旧対話確認のPolicy値を暗黙移行しない", () => {
  for (const index of [0, 1]) {
    for (const field of [
      "boundaryResolution",
      "termsPolicyIdentity",
    ] as const) {
      const legacy = policy();
      assert.ok(
        legacy && typeof legacy === "object" && "destinations" in legacy,
      );
      assert.ok(Array.isArray(legacy.destinations));
      const destination = legacy.destinations[index];
      assert.ok(destination);
      destination[field] =
        field === "boundaryResolution"
          ? "interactive_local_user_confirmation_required"
          : `${index === 0 ? "openai" : "anthropic"}-consumer-terms-current-at-interactive-confirmation`;
      assert.equal(
        compileExternalSendPolicyCandidate(legacy, revision, fileHash),
        null,
      );
    }
  }
  const current = policy();
  assert.ok(current && typeof current === "object" && "enabled" in current);
  current.enabled = false;
  assert.equal(
    compileExternalSendPolicyCandidate(current, revision, fileHash)?.enabled,
    false,
  );
});

/**
 * 未知field・Provider欠落・不正保持期間・順序差をPolicyへ昇格しないを検証する。
 *
 * @responsibility 未知field・Provider欠落・不正保持期間・順序差をPolicyへ昇格しないの合否判定を所有する。
 * @trace EST-IT-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 未知field・Provider欠落・不正保持期間・順序差をPolicyへ昇格しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("未知field・Provider欠落・不正保持期間・順序差をPolicyへ昇格しない", () => {
  const valid = policy() as Record<string, unknown>;
  for (const invalid of [
    { ...valid, unknown: true },
    { ...valid, candidatePersistenceAllowed: false },
    { ...valid, candidateRetentionHours: 24 },
    {
      ...valid,
      candidatePhysicalDeletion:
        "next_safe_runtime_entry_after_expiry_or_explicit_discard",
    },
    {
      ...valid,
      destinations: (valid.destinations as Record<string, unknown>[]).map(
        (destination, index) =>
          index === 0
            ? { ...destination, retentionDeletion: "unknown" }
            : destination,
      ),
    },
    {
      ...valid,
      destinations: [
        ...(valid.destinations as unknown[]).slice(1),
        (valid.destinations as unknown[])[0],
      ],
    },
    { ...valid, destinations: (valid.destinations as unknown[]).slice(0, 1) },
  ]) {
    assert.equal(
      compileExternalSendPolicyCandidate(invalid, revision, fileHash),
      null,
    );
  }
});

/**
 * 別RepositoryのPolicy欠落・不正・disabled・承認済みを開始Commitから区別するを検証する。
 *
 * @responsibility 別RepositoryのPolicy欠落・不正・disabled・承認済みを開始Commitから区別するの合否判定を所有する。
 * @trace EST-IT-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 別RepositoryのPolicy欠落・不正・disabled・承認済みを開始Commitから区別するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("別RepositoryのPolicy欠落・不正・disabled・承認済みを開始Commitから区別する", (t) => {
  assert.equal(resolve(t, repository(t, null)), null);
  assert.equal(resolve(t, repository(t, "{}\n")), null);
  assert.equal(
    resolve(
      t,
      repository(
        t,
        JSON.stringify({
          ...policy(),
          schema: "crdd-coordinator/external-send-policy/v2",
          candidatePersistenceAllowed: true,
          candidateRetentionHours: 24,
          candidatePhysicalDeletion:
            "next_safe_runtime_entry_after_expiry_or_explicit_discard",
        }),
      ),
    ),
    null,
  );
  const disabled = { ...(policy() as Record<string, unknown>), enabled: false };
  assert.equal(
    resolve(t, repository(t, `${JSON.stringify(disabled)}\n`))?.status,
    "disabled",
  );
  assert.equal(
    resolve(t, repository(t, `${JSON.stringify(policy())}\n`))?.status,
    "resolved",
  );
  const parentWithSubmodule = resolve(
    t,
    repository(t, `${JSON.stringify(policy())}\n`, {
      includeUnrelatedGitlink: true,
    }),
  );
  assert.equal(parentWithSubmodule?.status, "resolved");
  assert.ok(parentWithSubmodule?.capability);
  assert.match(parentWithSubmodule?.sourceRevision ?? "", /^[0-9a-f]{40}$/u);
  assert.match(parentWithSubmodule?.policyHash ?? "", /^[0-9a-f]{64}$/u);
  assert.equal(
    resolve(
      t,
      repository(t, `${JSON.stringify(policy())}\n`, {
        policyMode: "160000",
      }),
    ),
    null,
  );
});
