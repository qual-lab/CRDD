/**
 * Claude実行計画の契約・認証・設定資産を検証する。
 * @packageDocumentation
 * @responsibility Claude計画契約と、Imageへ収録する設定・隔離資産の内容と期待Hashを所有側で確認する。
 * @trace ERB-UT-042
 * @level UT
 * @scope 計画契約の値と同Packageの資産bytesのみ。Process・Docker・通信なし。
 * @boundary Docker Isolationの`images/build-inputs.json`との一致は、Checkerのリポジトリ検査（provider-image-inputs）が実資産とデータ照合する。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getBillingPolicy } from "../../../src/billing/policy.ts";
import { getAuthenticationDefinition } from "../../../src/authentication/plan.ts";

/**
 * Image収録の期待Hash。Docker Isolationの`images/build-inputs.json`の`claude`との一致はCheckerのリポジトリ検査が照合する。
 * 資産を変更した場合は、Image準備手順に従って同JSONと本試験の期待値を同時に更新する。
 */
const CLAUDE_ASSET_SHA256: Readonly<Record<string, string>> = Object.freeze({
  "claude-managed-settings.json":
    "313704cade3eac3d236b499049ab532e9cc6dc53ea90acaa9804622fcb1a70e4",
  "claude-task-settings.json":
    "a848d11b9a0d1576c241ce9b093b3a951c0cbd91f99444e3e88297b3ab690183",
  "claude-bash-isolation-hook.py":
    "0c851ccb9550bad1e89dc48f5a455ecc2c3f30e358a9beb6770076961caffb4b",
  "claude-bash-isolation-shell.sh":
    "e02f9cd90a4d14793c33c0bf2196897135b60b118c655cb2e345c7696a506bff",
});

/**
 * 同Packageの資産をLFへ正規化したbytesで読む。
 * @responsibility Image準備手順と同じ正規化でHash照合の入力を作る。
 * @trace ERB-UT-042
 */
function assetBytes(name: string): Buffer {
  return Buffer.from(
    readFileSync(
      new URL(`../../../src/claude/${name}`, import.meta.url),
      "utf8",
    ).replace(/\r\n/gu, "\n"),
    "utf8",
  );
}

/**
 * Claude認証はsubscription OAuth候補だけを残しAPI課金経路を拒否するを検証する。
 *
 * @responsibility Claude認証はsubscription OAuth候補だけを残しAPI課金経路を拒否するの合否判定を所有する。
 * @trace ERB-UT-042
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Claude認証はsubscription OAuth候補だけを残しAPI課金経路を拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter Test Source→Claude計画契約
 */
test("Claude認証はsubscription OAuth候補だけを残しAPI課金経路を拒否する", () => {
  const definition = getAuthenticationDefinition("claude");
  assert.deepEqual(definition.loginArgv, ["auth", "login", "--claudeai"]);
  assert.deepEqual(definition.statusArgv, ["auth", "status", "--json"]);
  assert.equal(definition.offering, "claude_max");
  assert.equal(definition.authorityOrigin, "https://claude.ai");
  assert.ok(Object.isFrozen(definition));
  assert.ok(Object.isFrozen(definition.loginArgv));
  assert.ok(Object.isFrozen(definition.statusArgv));
  const billingPolicy = getBillingPolicy();
  assert.equal(billingPolicy.defaultProfile, "subscription_only");
  assert.equal(
    billingPolicy.defaultPaidApiDisposition,
    "prohibited_and_unsupported",
  );
  assert.equal(
    billingPolicy.paidApiCapability,
    "not_implemented_separate_opt_in_profile",
  );
  assert.equal(billingPolicy.implicitFallbackAllowed, false);
  assert.equal(billingPolicy.quotaExhaustionFallbackAllowed, false);
  assert.equal(
    billingPolicy.userConfigurationEffect,
    "enables_separate_paid_api_policy_evaluation_only",
  );
});

/**
 * Managed Settingsの固定byte列を検証済みimage identityへ結合するを検証する。
 *
 * @responsibility Managed Settingsの内容とImage収録の期待Hashを所有側で確認する。
 * @trace ERB-UT-042
 * @precondition 同Packageの固定資産だけを読む。
 * @stimulus Managed SettingsのbytesをHashし、JSONとして読む。
 * @observation Hashと設定内容。
 * @oracle Image収録の期待Hashと固定の設定内容に一致する。
 * @cleanup N/A: 読取りだけ。
 * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter Test Source→Claude設定資産
 */
test("Managed Settingsの固定byte列を検証済みimage identityへ結合する", () => {
  const settings = readFileSync(
    new URL(
      "../../../src/claude/claude-managed-settings.json",
      import.meta.url,
    ),
  );
  assert.equal(
    createHash("sha256").update(settings).digest("hex"),
    CLAUDE_ASSET_SHA256["claude-managed-settings.json"],
  );
  assert.deepEqual(JSON.parse(settings.toString("utf8")), {
    autoUpdates: false,
    feedbackSurveyRate: 0,
    forceLoginMethod: "claudeai",
    skipWebFetchPreflight: true,
    allowManagedHooksOnly: true,
    hooks: {
      PreToolUse: [
        {
          matcher: "Bash",
          hooks: [
            {
              type: "command",
              command:
                "/usr/local/bin/python3 -I /etc/crdd/claude-bash-isolation-hook.py",
              timeout: 10,
            },
          ],
        },
      ],
    },
  });
});

/**
 * Claudeの隔離資産をImage収録の期待Hashと固定Pathへ結合する。
 * @responsibility Coordinator試験から移管した、設定・hook・隔離シェルの期待Hashと参照先Pathを所有側で確認する。
 * @trace ERB-UT-042
 * @precondition 同Packageの固定資産だけを読む。
 * @stimulus 各資産をLFへ正規化してHashし、JSON資産を構文解析し、隔離シェルとhook指定を読む。
 * @observation 各Hash、JSON解析可否、隔離シェルのbwrap所在、Managed Settingsのhook。
 * @oracle Image収録の期待Hash、Image内の固定Path（`/opt/crdd/sandbox/bwrap`、`/etc/crdd/claude-bash-isolation-hook.py`）と一致する。
 * @cleanup N/A: 読取りだけ。
 * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter資産→Image収録の期待Hash（ビルド入力との一致はCheckerが照合）
 */
test("Claude隔離資産はImage収録の期待Hashと固定Pathへ結合する", () => {
  for (const [name, expected] of Object.entries(CLAUDE_ASSET_SHA256)) {
    const bytes = assetBytes(name);
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      expected,
      name,
    );
    if (name.endsWith(".json"))
      assert.doesNotThrow(() => JSON.parse(bytes.toString("utf8")), name);
  }
  const shell = assetBytes("claude-bash-isolation-shell.sh").toString("utf8");
  assert.ok(shell.includes("  /opt/crdd/sandbox/bwrap "));
  const managed = JSON.parse(
    assetBytes("claude-managed-settings.json").toString("utf8"),
  );
  assert.equal(managed.allowManagedHooksOnly, true);
  assert.deepEqual(managed.hooks.PreToolUse, [
    {
      hooks: [
        {
          command:
            "/usr/local/bin/python3 -I /etc/crdd/claude-bash-isolation-hook.py",
          timeout: 10,
          type: "command",
        },
      ],
      matcher: "Bash",
    },
  ]);
});

/**
 * Claude Task SettingsはProvider Homeと外部Toolをdenyするを検証する。
 *
 * @responsibility Claude Task SettingsはProvider Homeと外部Toolをdenyするの合否判定を所有する。
 * @trace ERB-UT-042
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Claude Task SettingsはProvider Homeと外部Toolをdenyするの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter Test Source→Claude計画契約
 */
test("Claude Task SettingsはProvider Homeと外部Toolをdenyする", () => {
  const settings = JSON.parse(
    readFileSync(
      new URL("../../../src/claude/claude-task-settings.json", import.meta.url),
      "utf8",
    ),
  );
  assert.deepEqual(settings.permissions.deny, [
    "Read(//provider-home/**)",
    "Edit(//provider-home/**)",
    "Write(//provider-home/**)",
    "Glob(//provider-home/**)",
    "Grep(//provider-home/**)",
    "WebFetch",
    "WebSearch",
    "Task",
    "NotebookEdit",
    "mcp__*",
  ]);
  // Claude自身のサンドボックスは作業領域へ空Fileを残すため使わない。
  // Bashの隔離は組織管理設定の固定hookとCRDDのbwrapが担う。
  assert.deepEqual(settings.sandbox, { enabled: false });
});
