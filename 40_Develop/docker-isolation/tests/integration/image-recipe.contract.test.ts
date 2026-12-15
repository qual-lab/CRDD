/**
 * 隔離Imageのレシピとビルド入力の期待値を検証する。
 * @packageDocumentation
 * @responsibility DockerfileのCOPY・ENTRYPOINT、実行構成の版・実行Path、収録資産と公式実行物の期待値の相関を確認する。
 * @trace ERB-IT-004
 * @trace ERB-IT-001
 * @level IT
 * @scope 同Packageの`images/`と実行構成の値だけ。Build・Docker要求・取得なし。
 * @boundary AI Adapterが所有する収録資産の期待Hashだけを確認する。資産本文はビルド準備で照合する。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import buildInputs from "../../images/build-inputs.json" with { type: "json" };
import * as imageAssets from "../../src/image/assets.ts";

/**
 * AI Adapterが供給する収録資産（Image内のbasename別）と、本Packageのビルド入力が宣言する期待Hash。
 * 期待Hashと実資産の一致は、ビルド入力を準備するときに照合する。
 */
const PROVIDER_ASSET_SHA256: Readonly<Record<string, string>> = Object.freeze({
  "claude-managed-settings.json": buildInputs.claude.managedSettingsSha256,
  "claude-task-settings.json": buildInputs.claude.taskSettingsSha256,
  "claude-bash-isolation-hook.py": buildInputs.claude.bashIsolationHookSha256,
  "claude-bash-isolation-shell.sh": buildInputs.claude.bashIsolationShellSha256,
  "codex-executor-result-schema.json":
    buildInputs.codex.identity.executorSchemaSha256,
  "codex-reviewer-result-schema.json":
    buildInputs.codex.identity.reviewerSchemaSha256,
});

/**
 * 同Packageの対象Fileを読取る。
 * @responsibility 複製fixtureや過去Sourceを現在実装の根拠にしない。
 * @trace ERB-IT-004
 * @precondition 対象はPackage相対の固定Pathに限定する。
 * @stimulus 現在のFileをUTF-8で読取る。
 * @observation 本文を返す。
 * @oracle 現在の実Ownerの資産相関を確認できる。
 * @cleanup N/A: 読取りだけ。
 * @boundary 同Packageの固定資産。
 */
function source(relative: string) {
  return fs.readFileSync(new URL(`../../${relative}`, import.meta.url), "utf8");
}

/**
 * レシピの版・実行先をProvider正本へ照合する。
 * @responsibility Docker側とAI Adapter側の同値を独立した固定値だけで確認しない。
 * @trace ERB-IT-004
 * @precondition descriptorはAI Adapterの公開APIから取得する。
 * @stimulus レシピのCOPY先・ENTRYPOINTと版・実行Pathを比較する。
 * @observation 片側だけの変更によるassertion失敗。
 * @oracle Provider版と実行物配置が同一の宣言に属する。
 * @cleanup N/A: メモリ内の比較だけ。
 * @boundary ERB-IT-004=Integration: AI Adapter宣言→隔離レシピ。
 */
function assertProviderRecipe(
  recipe: string,
  identity: { exactVersion: string; executablePath: string },
  extraExecutables: readonly string[] = [],
) {
  assert.ok(identity.executablePath.includes(`/${identity.exactVersion}/`));
  assert.ok(
    recipe.includes(`ENTRYPOINT ${JSON.stringify([identity.executablePath])}`),
  );
  for (const target of [identity.executablePath, ...extraExecutables]) {
    assert.ok(target.includes(`/${identity.exactVersion}/`));
    assert.ok(
      recipe
        .split(/\r?\n/u)
        .some(
          (line) => line.startsWith("COPY ") && line.endsWith(` ${target}`),
        ),
    );
  }
}

/**
 * DockerfileのCOPY契約と各資産Ownerを照合する。
 * @responsibility レシピ所在を暗黙のビルドcontextとして扱う配置回帰を拒否する。
 * @trace ERB-IT-004
 * @precondition 公式CLI本体は起動・取得せずレシピを読む。
 * @stimulus 全COPYのbasename、mode、Container内Pathを抽出する。
 * @observation 固定入力の完全一致と収録対象の期待Hashの有無を観測する。
 * @oracle 旧basenameと権限を維持し、Provider設定はAI Adapterが供給する収録対象に限る。
 * @cleanup N/A: Build・Docker要求・ファイル作成なし。
 * @boundary ERB-IT-004=Integration: 隔離レシピ→Provider資産。
 */
test("Dockerビルド入力は隔離レシピとProvider設定を明示的に組み合わせる", () => {
  const expected: Record<string, readonly string[]> = {
    "codex-provider.Dockerfile": [
      "0:0 0555 codex /opt/crdd/providers/codex/0.164.0/codex",
      "0:0 0555 codex-code-mode-host /opt/crdd/providers/codex/0.164.0/codex-code-mode-host",
      "0:0 0555 bwrap /opt/crdd/providers/codex/0.164.0/codex-resources/bwrap",
      "0:0 0444 codex-executor-result-schema.json /etc/crdd/codex-executor-result-schema.json",
      "0:0 0444 codex-reviewer-result-schema.json /etc/crdd/codex-reviewer-result-schema.json",
    ],
    "claude-provider.Dockerfile": [
      "0:0 0555 claude /opt/crdd/providers/claude/2.1.332/claude",
      "0:0 0555 bwrap /opt/crdd/sandbox/bwrap",
      "0:0 0555 claude-bash-isolation-shell.sh /opt/crdd/sandbox/claude-shell",
      "0:0 0444 claude-managed-settings.json /etc/claude-code/managed-settings.json",
      "0:0 0444 claude-task-settings.json /etc/crdd/claude-task-settings.json",
      "0:0 0444 claude-bash-isolation-hook.py /etc/crdd/claude-bash-isolation-hook.py",
    ],
    "codex-advice-provider.Dockerfile": [
      "0:0 0555 codex /opt/crdd/providers/codex/0.164.0/codex",
      "0:0 0555 codex-code-mode-host /opt/crdd/providers/codex/0.164.0/codex-code-mode-host",
      "0:0 0555 bwrap /opt/crdd/providers/codex/0.164.0/codex-resources/bwrap",
    ],
    "provider-egress-proxy.Dockerfile": [
      "65534:65534 0444 provider-egress-proxy.py /opt/crdd/provider-egress-proxy.py",
    ],
  };
  for (const [recipe, inputs] of Object.entries(expected)) {
    const text = source(`images/${recipe}`);
    const copies = Array.from(
      text.matchAll(/^COPY --chown=(\S+) --chmod=(\S+) (\S+) (\S+)\r?$/gmu),
      (match) => match.slice(1).join(" "),
    );
    assert.deepEqual(copies, inputs, recipe);
    const imageCopies = text.match(/^COPY --from=.*$/gmu) ?? [];
    assert.deepEqual(imageCopies, []);
    // AI Adapterが供給する設定・Schemaは期待Hashを持つ収録対象に限る。内容の構文と同値は同Packageの試験が所有する。
    for (const input of inputs) {
      const basename = input.split(" ")[2];
      if (basename?.endsWith(".json"))
        assert.ok(Object.hasOwn(PROVIDER_ASSET_SHA256, basename), basename);
    }
  }
});

/**
 * 公開Provider宣言と移管資産を相関させる。
 * @responsibility 版、レシピ所在、実行Pathと収録資産の期待Hashを同じOwnerへ結合する。
 * @trace ERB-IT-004
 * @precondition 固定構成の取得は外部Effectを持たない。
 * @stimulus 正常相関とレシピ側・descriptor側だけの版／Path変異を比較する。
 * @observation 正常の受理と各変異の拒否、収録資産の期待Hashと所在。
 * @oracle 新しい宣言fieldを作らず、既存のProvider正本との一致を要求する。
 * @cleanup N/A: Source・資産を書き換えない。
 * @boundary ERB-IT-004=Integration: 実行構成→隔離レシピ→収録資産の期待値。
 */
test("隔離レシピはDocker Isolationの実行物とAI設定へ結合する", () => {
  const codex = {
    ...buildInputs.codex.identity,
    ...imageAssets.describeDockerProviderAssets("codex").identity,
  };
  const advice = {
    ...buildInputs.codex.identity,
    ...buildInputs.codex.adviceIdentity,
    ...imageAssets.describeDockerProviderAssets("codex").alternateIdentity,
  };
  const claude = imageAssets.describeDockerProviderAssets("claude");
  const declarations = [
    {
      recipe: codex.imageBuildDefinition,
      name: "codex-provider.Dockerfile",
      identity: codex,
      extra: [codex.hostExecutablePath, codex.bwrapBinaryPath],
    },
    {
      recipe: advice.imageBuildDefinition,
      name: "codex-advice-provider.Dockerfile",
      identity: advice,
      extra: [advice.hostExecutablePath, advice.bwrapBinaryPath],
    },
    {
      recipe: "40_Develop/docker-isolation/images/claude-provider.Dockerfile",
      name: "claude-provider.Dockerfile",
      identity: claude.identity,
      extra: [],
    },
  ];
  for (const declaration of declarations) {
    assert.equal(
      declaration.recipe,
      `40_Develop/docker-isolation/images/${declaration.name}`,
    );
    const recipe = source(
      declaration.recipe.replace("40_Develop/docker-isolation/", ""),
    );
    const identity = declaration.identity;
    assertProviderRecipe(recipe, identity, declaration.extra);
    assert.throws(
      () =>
        assertProviderRecipe(
          recipe.replaceAll(`/${identity.exactVersion}/`, "/0.0.0-invalid/"),
          identity,
          declaration.extra,
        ),
      assert.AssertionError,
    );
    assert.throws(
      () =>
        assertProviderRecipe(
          recipe,
          { ...identity, exactVersion: "0.0.0-invalid" },
          declaration.extra,
        ),
      assert.AssertionError,
    );
    assert.throws(
      () =>
        assertProviderRecipe(
          recipe,
          { ...identity, executablePath: `${identity.executablePath}-other` },
          declaration.extra,
        ),
      assert.AssertionError,
    );
  }
  assert.equal(
    imageAssets.describeDockerProviderExecutionLocations("claude", "primary")
      .commandPath,
    claude.identity.executablePath,
  );
  // AI Adapter資産の期待Hashは本Packageのビルド入力が宣言する。実資産との一致はCheckerのリポジトリ検査が照合する。
  for (const [basename, sha256] of Object.entries(PROVIDER_ASSET_SHA256))
    assert.match(sha256, /^[0-9a-f]{64}$/u, basename);
  // ClaudeのBash隔離はCodex公式配布と同じbwrapを使い、固定の隔離シェルから起動する。
  assert.equal(
    buildInputs.claude.bwrapBinarySha256,
    buildInputs.codex.identity.bwrapBinarySha256,
  );
  const claudeRecipeLines = source("images/claude-provider.Dockerfile").split(
    /\r?\n/u,
  );
  for (const [basename, target] of [
    ["bwrap", buildInputs.claude.bwrapBinaryPath],
    [
      "claude-bash-isolation-shell.sh",
      buildInputs.claude.bashIsolationShellPath,
    ],
  ] as const)
    assert.ok(
      claudeRecipeLines.some(
        (line) =>
          line.startsWith("COPY ") && line.endsWith(` ${basename} ${target}`),
      ),
      basename,
    );
  // 隔離シェルが起動するbwrapと、実行計画が指定する隔離シェルの所在はAI Adapterの試験が同じ固定値で確認する。
  assert.equal(buildInputs.claude.bwrapBinaryPath, "/opt/crdd/sandbox/bwrap");
  assert.equal(
    buildInputs.claude.bashIsolationShellPath,
    "/opt/crdd/sandbox/claude-shell",
  );
  // Managed Settingsのhookが指す所在へhookを収録する。
  assert.ok(
    claudeRecipeLines.some(
      (line) =>
        line.startsWith("COPY ") &&
        line.endsWith(
          " claude-bash-isolation-hook.py /etc/crdd/claude-bash-isolation-hook.py",
        ),
    ),
  );
});

/**
 * ビルド手順が参照する固定レシピと公式実行物の期待値を照合する。
 * @trace ERB-IT-004
 * @stimulus 実Dockerfileのbytesと、両Providerの入力定義を読み取る。
 * @oracle Codexの両レシピが期待Hashと一致し、公式実行物のサイズ・HashとClaude Manifestの対象が一致する。
 * @cleanup N/A: 固定資産の読取りだけを行う。
 * @boundary 公式配布物を取得せず、実Buildや手動作業の成功は証明しない。
 */
test("Providerイメージのビルド入力は固定レシピと期待値を持つ", () => {
  const codex = buildInputs.codex.identity;
  const claude = buildInputs.claude.identity;
  const claudeVersion =
    imageAssets.describeDockerProviderAssets("claude").identity.exactVersion;
  assert.equal(claude.targetPlatform, "linux-x64");
  assert.equal(
    claude.manifestUrl,
    `https://downloads.claude.ai/claude-code-releases/${claudeVersion}/manifest.json`,
  );
  for (const recipe of [codex, buildInputs.codex.adviceIdentity]) {
    const bytes = fs.readFileSync(
      new URL(`../../../../${recipe.imageBuildDefinition}`, import.meta.url),
    );
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      recipe.imageBuildDefinitionSha256,
      recipe.imageBuildDefinition,
    );
  }
  for (const [name, size, hash] of [
    ["codex", codex.binaryBytes, codex.binarySha256],
    ["codex-code-mode-host", codex.hostBinaryBytes, codex.hostBinarySha256],
    ["bwrap", codex.bwrapBinaryBytes, codex.bwrapBinarySha256],
    ["claude", claude.binaryBytes, claude.binarySha256],
  ] as const) {
    assert.ok(Number.isSafeInteger(size) && size > 0, name);
    assert.match(hash, /^[a-f0-9]{64}$/u, name);
  }
});

/**
 * 固定Codex imageはbwrapとExecutor用の限定seccomp境界を固定するを検証する。
 *
 * @responsibility Coordinator試験から移管した、bwrapの取得期待値・レシピ収録とSeccompの照合値を確認する。
 * @trace ERB-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 固定Codex imageはbwrapとExecutor用の限定seccomp境界を固定するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-001=Direct Boundary: Docker Isolationの収録期待値→固定レシピ
 */
test("固定Codex imageはbwrapとExecutor用の限定seccomp境界を固定する", () => {
  assert.deepEqual(
    {
      archiveSha256: buildInputs.codex.identity.bwrapArchiveSha256,
      archiveBytes: buildInputs.codex.identity.bwrapArchiveBytes,
      binaryPath: buildInputs.codex.identity.bwrapBinaryPath,
      binarySha256: buildInputs.codex.identity.bwrapBinarySha256,
      binaryBytes: buildInputs.codex.identity.bwrapBinaryBytes,
      bundleSha256: buildInputs.codex.identity.bwrapSigstoreBundleSha256,
      identity: buildInputs.codex.identity.bwrapSigstoreIdentity,
      issuer: buildInputs.codex.identity.bwrapSigstoreIssuer,
    },
    {
      archiveSha256:
        "60cd1c139823eabac2e4544cc75081d02af5100cfd276efa378dd48a123e109d",
      archiveBytes: 254_551,
      binaryPath: "/opt/crdd/providers/codex/0.164.0/codex-resources/bwrap",
      binarySha256:
        "3a81c19ad10a70436529c58e77898e2a447abe80167f813fc20ec34bd9eafdeb",
      binaryBytes: 513_520,
      bundleSha256:
        "b570206b836642f7299e9735792452de8eb162a155f942e0c839899dd38d6aba",
      identity:
        "https://github.com/openai/codex/.github/workflows/rust-release.yml@refs/tags/rust-v0.164.0",
      issuer: "https://token.actions.githubusercontent.com",
    },
  );
  const dockerfile = source("images/codex-provider.Dockerfile");
  assert.equal(
    dockerfile.includes(
      "COPY --chown=0:0 --chmod=0555 bwrap /opt/crdd/providers/codex/0.164.0/codex-resources/bwrap",
    ),
    true,
  );
  assert.equal(dockerfile.includes("dangerously-bypass"), false);
  assert.equal(dockerfile.includes("codex-code-mode-host"), true);
  for (const provider of ["codex", "claude"] as const)
    assert.equal(
      imageAssets.describeIsolationConfiguration(provider).taskSeccompProfile
        .sha256,
      "72269c8e9f5ff07b88f2239dc864491d90560d39d49fecb18f3c36a33f1f3e45",
    );
  assert.equal(
    buildInputs.codex.identity.executorSeccompBaselineCommit,
    "c3065211177705ada59a9ccf8b5c182f286f8c97",
  );
  // 実行計画が承認・sandboxの全解除を要求しないことはCoordinatorの
  // codex-execution-plan.contract.test.ts「一般Taskはroot denyとRole別workspace権限をstdin計画へ固定する」で確認する。
});

/**
 * Executor計画が宣言するSeccomp identityは実配布資産と一致するを検証する。
 *
 * @responsibility Coordinator試験から移管した、実行構成が宣言するSeccompの期待Hash・bytesと同Packageの実物の一致を確認する。
 * @trace ERB-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Executor計画が宣言するSeccomp identityは実配布資産と一致するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-001=Direct Boundary: Docker Isolationの固定Seccomp実物→実行構成の期待値
 */
test("Executor計画が宣言するSeccomp identityは実配布資産と一致する", () => {
  const bytes = fs.readFileSync(
    new URL("../../src/execution/provider-task-seccomp.json", import.meta.url),
  );
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    imageAssets.describeIsolationConfiguration("codex").taskSeccompProfile
      .sha256,
  );
  assert.equal(
    bytes.length,
    imageAssets.describeIsolationConfiguration("codex").taskSeccompProfile
      .bytes,
  );
});
