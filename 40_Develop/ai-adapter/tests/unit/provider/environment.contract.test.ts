/**
 * 提供元の固定環境を、一回だけ取得した値から検査する。
 * @responsibility Taskと疎通確認で使う共通の禁止変数・取得順・失敗を検証する。
 * @trace RCM-UT-001
 * @trace ARCH-000010
 * @level UT
 * @boundary 局所値だけ。実環境の変更、外部通信、外部Processの起動はない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prepareProviderEnvironment } from "../../../src/provider/validation.ts";

test("固定の環境は資格・接続先の上書きを拒否し、値を一回だけ読む", () => {
  for (const [provider, forbiddenNames] of [
    [
      "codex",
      [
        "OPENAI_API_KEY",
        "CODEX_API_KEY",
        "OPENAI_BASE_URL",
        "OPENAI_ORG_ID",
        "OPENAI_PROJECT_ID",
        "HTTPS_PROXY",
        "HTTP_PROXY",
        "ALL_PROXY",
        "NO_PROXY",
      ],
    ],
    [
      "claude",
      [
        "ANTHROPIC_API_KEY",
        "ANTHROPIC_AUTH_TOKEN",
        "ANTHROPIC_BASE_URL",
        "CLAUDE_CODE_OAUTH_TOKEN",
        "HTTP_PROXY",
        "NO_PROXY",
      ],
    ],
  ] as const) {
    const environment = Object.freeze({
      PROVIDER_HOME: "/provider-home",
      FIXED_EMPTY: "",
      FIXED_VALUE: "value",
    });
    assert.deepEqual(prepareProviderEnvironment(provider, environment), {
      status: "ready",
      entries: Object.entries(environment),
    });
    assert.deepEqual(prepareProviderEnvironment(provider, {}), {
      status: "ready",
      entries: [],
    });
    for (const name of forbiddenNames) {
      assert.deepEqual(
        prepareProviderEnvironment(provider, { [name]: "forbidden" }),
        { status: "blocked", reason: "provider_environment_invalid" },
      );
    }
    assert.deepEqual(
      prepareProviderEnvironment(provider, { FIXED: "nul\0value" }),
      { status: "blocked", reason: "provider_environment_invalid" },
    );
    assert.deepEqual(
      prepareProviderEnvironment(provider, {
        FIXED: 1,
      } as unknown as Record<string, string>),
      { status: "blocked", reason: "provider_environment_invalid" },
    );
    let reads = 0;
    const accessor = Object.defineProperty({}, "FIXED", {
      enumerable: true,
      get: () => {
        reads += 1;
        return "snapshot";
      },
    });
    assert.deepEqual(prepareProviderEnvironment(provider, accessor), {
      status: "ready",
      entries: [["FIXED", "snapshot"]],
    });
    assert.equal(reads, 1);
    const failedEnvironment = Object.defineProperty({}, "FIXED", {
      enumerable: true,
      get: () => {
        throw new Error("synthetic_environment_read_failed");
      },
    });
    assert.throws(
      () => prepareProviderEnvironment(provider, failedEnvironment),
      { message: "synthetic_environment_read_failed" },
    );
    assert.deepEqual(environment, {
      PROVIDER_HOME: "/provider-home",
      FIXED_EMPTY: "",
      FIXED_VALUE: "value",
    });
  }
});
