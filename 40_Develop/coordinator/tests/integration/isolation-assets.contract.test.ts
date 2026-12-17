/**
 * 現行隔離資産とAI Adapter構成の相関を確認する。
 *
 * @packageDocumentation
 * @responsibility unknown gate試験の前提となる、公開計画と隔離構成の配置相関だけを検証する。
 * @trace ERB-IT-004
 * @level IT
 * @scope AI Adapterの公開計画と、Docker Isolationの公開構成照会の値。レシピ・ビルド入力・資産Hashは各Owner Packageの試験が所有する。
 * @boundary REQ-000044由来の構成前提。Local Item全体の成立は主張しない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { planExecution } from "@qual-lab/crdd-ai-adapter";
import {
  describeDockerProviderAssets,
  describeDockerProviderExecutionLocations,
} from "../support/isolation-configuration.ts";

/**
 * CLI位置の注入と固定資産の対応を外部実行なしで反証する。
 * @responsibility 既定CLI名を固定バイナリ依存とせず、Docker構成時の実行位置を一貫させる。
 * @trace ERB-IT-004
 * @precondition 現在Sourceの純粋な計画APIと配置APIを使う。
 * @stimulus Codex両Roleの既定・注入計画、Provider三用途と未知入力を比較する。
 * @observation argv内の実行Path・cd・Schema、Home、固定資産と凍結を確認する。
 * @oracle Pathの片側置換や過去検証の固定値で一致を補完しない。
 * @cleanup N/A: 値生成のみでファイル・Process・Dockerを作成しない。
 * @boundary ERB-IT-004=Integration: AIの引数生成とDocker配置の値境界。
 */
test("CLI計画は配置を外から受け、Docker固定資産とは上位で結合する", () => {
  for (const taskRole of ["executor", "reviewer"] as const) {
    const request = {
      provider: "codex",
      purpose: "task",
      modelSelection: {
        provider: "codex",
        modelIdentifier: "gpt-5.5",
        identifierKind: "exact",
        reasoningEffort: "low",
      },
      input: {
        provider: "codex",
        mode: "isolated_task",
        taskRole,
        effort: "low",
      },
    } as const;
    const neutral = planExecution(request);
    assert.equal(neutral.plan?.command, "codex");
    const locations = {
      commandPath: "/configured/codex",
      workingDirectory: "/configured/work",
      providerHomeDirectory: "/configured/home",
      executorSchemaPath: "/configured/executor.json",
      reviewerSchemaPath: "/configured/reviewer.json",
    };
    const bound = planExecution(request, locations);
    assert.equal(bound.status, "ready");
    if (bound.status !== "ready") assert.fail("location_plan_rejected");
    const plan = bound.plan;
    assert.equal(plan.command, locations.commandPath);
    assert.ok(
      plan.argv.some((value) => value.includes('"/configured/codex"="read"')),
    );
    assert.equal(
      plan.argv[plan.argv.indexOf("--cd") + 1],
      locations.workingDirectory,
    );
    assert.equal(
      plan.argv[plan.argv.indexOf("--output-schema") + 1],
      taskRole === "executor"
        ? locations.executorSchemaPath
        : locations.reviewerSchemaPath,
    );
    assert.equal(plan.environment.CODEX_HOME, locations.providerHomeDirectory);
    for (const key of [
      "fixedImageDigest",
      "distributionBinding",
      "workspaceMountMode",
    ])
      assert.equal(key in plan, false, key);
  }
  for (const provider of ["codex", "claude"] as const) {
    const assets = describeDockerProviderAssets(provider);
    assert.equal(Object.isFrozen(assets), true);
    assert.equal(Object.isFrozen(assets.identity), true);
    assert.deepEqual(
      Object.keys(assets).sort(),
      provider === "codex"
        ? [
            "alternateIdentity",
            "autoUpdateAllowed",
            "fixedDigestImageRequired",
            "fixedImageDigest",
            "identity",
            "proxy",
            "runtimePullAllowed",
          ]
        : [
            "autoUpdateAllowed",
            "fixedDigestImageRequired",
            "fixedImageDigest",
            "identity",
            "proxy",
            "runtimePullAllowed",
          ],
    );
    assert.equal(assets.runtimePullAllowed, false);
    assert.equal(assets.autoUpdateAllowed, false);
    assert.equal(Object.isFrozen(assets.proxy), true);
    assert.equal(assets.proxy.runtimePullAllowed, false);
    assert.equal(assets.proxy.autoUpdateAllowed, false);
    assert.equal(assets.proxy, describeDockerProviderAssets("codex").proxy);
    assert.equal("binarySha256" in assets.identity, false);
    assert.equal("archiveSha256" in assets.identity, false);
    assert.equal("sigstoreBundleSha256" in assets.identity, false);
    assert.equal("fixedImageDigest" in assets.identity, false);
    assert.equal("manifestSignatureVerified" in assets, false);
    for (const profile of (provider === "codex"
      ? ["primary", "alternate"]
      : ["primary"]) as readonly ("primary" | "alternate")[]) {
      const locations = describeDockerProviderExecutionLocations(
        provider,
        profile,
      );
      assert.equal(Object.isFrozen(locations), true);
      const expected =
        provider === "codex" && profile === "alternate"
          ? describeDockerProviderAssets("codex").alternateIdentity
              .executablePath
          : assets.identity.executablePath;
      assert.equal(locations.commandPath, expected);
      assert.equal("fixedImageDigest" in locations, false);
    }
  }
  assert.throws(() => describeDockerProviderAssets("unknown" as "codex"));
  // 未知の配置slotの拒否はDocker Isolationの内部入口だけが持つため、
  // docker-isolation/tests/unit/capabilities.contract.test.ts「未知の配置slotを拒否する」で検証する。
});
