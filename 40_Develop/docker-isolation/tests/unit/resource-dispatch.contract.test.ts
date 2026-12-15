/**
 * 共通資源入口の同期Containerと固定Directory接続を確認する。
 * @responsibility 技術種別ごとの振り分け、同期性、元Promiseの保持を反証する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 有限依存だけを使用し、Docker・Native・既存保持物は操作しない。
 * @packageDocumentation
 * @boundary 合成依存から本番判定への限定境界。実AI・Dockerの成立は主張しない。
 */
import assert from "node:assert/strict";
import test, { mock } from "node:test";
const ISOLATION_SETTINGS = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
});

/**
 * 公開入口が技術対象だけで振り分け元の同期性を保つことを確認する。
 * @responsibility Directory入力・結果・Promiseを包み直さない。
 * @trace ERB-UT-023
 * @precondition 下位の限定操作はModule代役。
 * @stimulus Container・DirectoryとDirectory観測不能。
 * @observation 同じ対象・結果・Promise参照。
 * @oracle 別用途の実行・変換・補完0。
 * @cleanup mock解除。実資源なし。
 * @boundary 合成依存から本番判定への限定境界。実AI・Dockerの成立は主張しない。
 */
test("DI共通公開入口はContainer同期結果とDirectory元Promiseを保持する", async () => {
  const container = await import("../../src/cleanup/container.ts");
  const directory = await import("../../src/docker-desktop/repair-session.ts");
  const inspected = Object.freeze({
    observation: "unknown",
    runningConfirmed: false,
    snapshot: null,
  });
  const cleaned = Object.freeze({ confirmed: false, reason: "unconfirmed" });
  const input = Object.freeze({ synthetic: true });
  const pending = Promise.resolve(
    Object.freeze({ request: "unknown", absence: "unknown" }),
  );
  const target = {
    kind: "container",
    configuration: {},
  };
  const first = mock.module(
    new URL("../../src/cleanup/container.ts", import.meta.url).href,
    {
      namedExports: {
        ...container,
        inspectContainerResources: (value: unknown) => {
          assert.equal(value, target);
          return inspected;
        },
        cleanupContainerResources: (value: unknown) => {
          assert.equal(value, target);
          return cleaned;
        },
      },
    },
  );
  const second = mock.module(
    new URL("../../src/docker-desktop/repair-session.ts", import.meta.url).href,
    {
      namedExports: {
        ...directory,
        observeRepairDirectories: (value: unknown) => {
          assert.equal(value, input);
          return null;
        },
        cleanupRepairDirectory: (value: unknown) => {
          assert.equal(value, input);
          return pending;
        },
      },
    },
  );
  try {
    const api = await import("../../src/index.ts");
    assert.equal(
      api.inspectIsolation(target as never, ISOLATION_SETTINGS),
      inspected,
    );
    assert.equal(
      api.cleanupIsolation(target as never, ISOLATION_SETTINGS),
      cleaned,
    );
    assert.equal(
      api.inspectIsolation(
        {
          kind: "docker_runtime_directory",
          input,
        } as never,
        ISOLATION_SETTINGS,
      ),
      null,
    );
    assert.equal(
      api.cleanupIsolation(
        {
          kind: "docker_runtime_directory",
          input,
        } as never,
        ISOLATION_SETTINGS,
      ),
      pending,
    );
    assert.equal(
      await pending,
      await api.cleanupIsolation(
        {
          kind: "docker_runtime_directory",
          input,
        } as never,
        ISOLATION_SETTINGS,
      ),
    );
  } finally {
    second.restore();
    first.restore();
  }
});
