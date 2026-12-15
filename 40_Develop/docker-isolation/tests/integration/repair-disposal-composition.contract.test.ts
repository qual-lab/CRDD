/**
 * 修復後の観測・廃棄を実compositionと実codecで確認する。
 * @responsibility 修復の完了確認を同じ対象の片付けに接続し、結果不明の場合は証拠を保つことを確認する。
 * @trace ERB-IT-001
 * @trace ERB-IT-002
 * @level IT
 * @scope 公式CLI・Native・実Filesystemは使用せず、固定Directory処理だけ模擬する。
 * @boundary 実compositionから固定Directory factoryへの接続。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { RepairCheckpoint } from "../../src/docker-desktop/types.ts";
import { decodeRepairCheckpoint } from "../../src/docker-desktop/validation.ts";

const purposes = ["primary", "failed", "auxiliary"] as const;
const local = "C:\\fixture\\Local";
const operationNonce = "a".repeat(64);
const raw = {
  actions: Object.fromEntries(
    [
      "stop_runtime",
      "stop_backend",
      "retain_runtime",
      "start_runtime",
      "stop_failed_runtime",
      "retain_failed_runtime",
      "retain_auxiliary_runtime",
      "restart_runtime",
    ].map((name) => [
      name,
      {
        intent: "saved",
        request: name.startsWith("retain_") ? "issued" : "not_issued",
        result: name.startsWith("retain_") ? "confirmed" : "not_required",
      },
    ]),
  ),
  directories: Object.fromEntries(
    purposes.map((purpose, index) => {
      const identity = { dev: "1", ino: String(index + 2), birthtimeNs: "3" };
      return [
        purpose,
        {
          expected: identity,
          source: { state: "absent", identity: null },
          retained: { state: "present", identity },
        },
      ];
    }),
  ),
  engine: "ready",
  stale: "retained",
  hostSafety: "safe",
  cleanup: "confirmed",
  cleanupFailure: null,
};

/** 失効、取消、異なる実体、部分処置を全体成功へ補完しない。実Docker要求0。 @trace ERB-IT-002 */
test("修復後の固定対象観測・廃棄は同じ修復結果を使う", async (t) => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform?.configurable);
  Object.defineProperty(process, "platform", { ...platform, value: "win32" });
  t.after(() => Object.defineProperty(process, "platform", platform));
  let directoryForCase:
    | ((dataDirectory: string, nonce: string) => unknown)
    | undefined;
  t.mock.module(import.meta.resolve("../../src/docker-desktop/directory.ts"), {
    namedExports: {
      createDockerDesktopRepairDirectoryAccess(
        dataDirectory: string,
        nonce: string,
      ) {
        assert.ok(directoryForCase);
        return directoryForCase(dataDirectory, nonce);
      },
    },
  });
  const functions = await import("../../src/docker-desktop/repair-session.ts");
  const settings = {
    windowsDirectory: "C:\\Windows",
    userHomeDirectory: "C:\\fixture",
    desktop: { userDataDirectory: local },
  };
  for (const scenario of [
    "normal",
    "factory",
    "cleanup",
    "host",
    "engine",
    "unsettled",
    "cancel",
    "denied",
    "throw",
    "promise",
    "reject",
    "changed",
    "second_unknown",
    "partial",
    "driver_throw",
    "after_cancel",
    "after_denied",
    "after_changed",
    "legacy",
  ])
    await t.test(scenario, async () => {
      assert.ok(decodeRepairCheckpoint(raw));
      const controller = new AbortController();
      let allowed = true,
        current = true;
      const scopeCalls: string[][] = [];
      const reads: string[] = [];
      const disposals: unknown[][] = [];
      const issued: string[] = [];
      const checkpoint = structuredClone(raw);
      if (scenario === "cleanup") checkpoint.cleanup = "unknown";
      if (scenario === "host") checkpoint.hostSafety = "unknown";
      if (scenario === "engine") checkpoint.engine = "unknown";
      if (scenario === "unsettled")
        checkpoint.actions.restart_runtime = {
          intent: "saved",
          request: "unknown",
          result: "unknown",
        };
      if (scenario === "cancel") controller.abort();
      const confirm = () => {
        if (scenario === "throw") throw new Error("denied");
        if (scenario === "promise") return Promise.resolve(true);
        if (scenario === "reject") return Promise.reject(new Error("denied"));
        return scenario !== "denied" && allowed;
      };
      directoryForCase = (dataDirectory, nonce) => {
        scopeCalls.push([dataDirectory, nonce]);
        if (scenario === "factory") return null;
        return {
          verify: () => scenario !== "changed" && current,
          observe(purpose: string) {
            reads.push(purpose);
            const key = purpose === "initial" ? "primary" : purpose;
            const expected = raw.directories[key]?.expected;
            if (scenario === "second_unknown" && reads.length > 3) return null;
            return {
              source: { state: "confirmed_absent", identity: null },
              retained: { state: "present", identity: expected },
            };
          },
          async dispose(
            purpose: string,
            expected: unknown,
            boundary: () => boolean,
          ) {
            disposals.push([purpose, expected]);
            if (!boundary())
              return { request: "not_issued", absence: "unknown" };
            issued.push(purpose);
            await Promise.resolve();
            if (scenario === "after_cancel") controller.abort();
            if (scenario === "after_denied") allowed = false;
            if (scenario === "after_changed") current = false;
            if (scenario === "driver_throw") throw new Error("partial");
            return {
              request: "issued",
              absence:
                boundary() && scenario !== "partial"
                  ? "confirmed_absent"
                  : "unknown",
            };
          },
        };
      };
      const input = {
        operationNonce,
        // 不正な境界値も送るため、ここでは本番の復号を先回りしない。
        checkpoint: checkpoint as unknown as RepairCheckpoint,
        signal: controller.signal,
        ...(scenario === "legacy"
          ? { ownerBindingSha256: "b".repeat(64) }
          : {}),
      };
      const before = JSON.stringify(checkpoint);
      const inspection = functions.observeRepairDirectories(
        { ...input, canObserve: confirm },
        settings,
      );
      const blocked = [
        "factory",
        "cleanup",
        "host",
        "engine",
        "unsettled",
        "cancel",
        "denied",
        "throw",
        "promise",
        "reject",
        "changed",
        "legacy",
      ].includes(scenario);
      assert.deepEqual(
        inspection,
        blocked || scenario === "second_unknown"
          ? null
          : Object.fromEntries(
              purposes.map((purpose) => [
                purpose,
                raw.directories[purpose]?.expected,
              ]),
            ),
      );
      const pass = ["initial", "failed", "auxiliary"];
      assert.deepEqual(
        reads,
        blocked
          ? []
          : scenario === "second_unknown"
            ? [...pass, "initial"]
            : [...pass, ...pass],
      );
      const cleanup = await functions.cleanupRepairDirectory(
        { ...input, purpose: "primary", canIssueEffect: confirm },
        settings,
      );
      const reachesFactory =
        !blocked || scenario === "factory" || scenario === "changed";
      assert.deepEqual(
        scopeCalls,
        reachesFactory
          ? [
              [local, operationNonce],
              [local, operationNonce],
            ]
          : [],
      );
      const handedOff = !blocked || scenario === "changed";
      assert.deepEqual(
        disposals,
        handedOff ? [["initial", raw.directories.primary?.expected]] : [],
      );
      const expectedIssued = handedOff && scenario !== "changed";
      assert.deepEqual(issued, expectedIssued ? ["initial"] : []);
      const absenceConfirmed =
        !blocked &&
        ![
          "partial",
          "driver_throw",
          "after_cancel",
          "after_denied",
          "after_changed",
        ].includes(scenario);
      assert.deepEqual(cleanup, {
        request: !expectedIssued
          ? "not_issued"
          : scenario === "driver_throw"
            ? "unknown"
            : "issued",
        absence: absenceConfirmed ? "confirmed_absent" : "unknown",
      });
      assert.equal(JSON.stringify(checkpoint), before);
    });
});
