/**
 * 手動検証器の作業開始前の拒否を、正式な入口と有限の観測代役で試す。
 * @responsibility 観測順、固定診断、作業を始めずに停止すること、取消監視の解除を照合する。
 * @trace ERB-IT-021
 * @level IT
 * @scope Nodeの版、取消登録と開始前取消、保存先・ソース・作成直後の実体検査。
 * @boundary 専用の子Node内だけで代役を使い、ファイルシステム・Git・Docker・外部通信に発行しない。
 */
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import http from "node:http";
import http2 from "node:http2";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import net from "node:net";
import path from "node:path";
import { mock } from "node:test";
import tls from "node:tls";
import * as versionControl from "@qual-lab/crdd-version-control";
import * as nodeVersion from "../../src/cli/node-version.ts";
import * as dockerInventory from "../support/ai-verification-http.ts";
import * as verificationArea from "../support/verification-area.ts";
import * as verificationSource from "../support/verification-source.ts";

const cases = [
  ["unsupported-node", "workspace_verification_node_version_unsupported", []],
  [
    "signal-registration-fails",
    "workspace_verification_cancellation_binding_failed",
    [],
  ],
  [
    "signal-before-work",
    "workspace_verification_preflight_failed",
    ["repository", "paths", "area", "source", "docker"],
  ],
  [
    "linked-parent",
    "workspace_verification_preflight_failed",
    ["repository", "paths", "area"],
  ],
  [
    "source-before-unavailable",
    "workspace_verification_preflight_failed",
    ["repository", "paths", "area", "source"],
  ],
  [
    "fresh-realpath-mismatch",
    null,
    ["repository", "paths", "area", "source", "docker", "allocate", "realpath"],
  ],
  [
    "fresh-root-link",
    null,
    [
      "repository",
      "paths",
      "area",
      "source",
      "docker",
      "allocate",
      "realpath",
      "stat:directory",
      "stat:link",
    ],
  ],
  [
    "fresh-parent-create-fails",
    null,
    [
      "repository",
      "paths",
      "area",
      "source",
      "docker",
      "allocate",
      "realpath",
      "stat:directory",
      "stat:link",
      "exists",
      "mkdir",
    ],
  ],
] as const;

const repository = process.cwd();
const tests = path.join(repository, ".crdd-tmp", "tests");
const prefix = path.join(tests, "workspace-ai-");
const trialRoot = `${prefix}synthetic-refusal`;
const parent = path.join(trialRoot, "preflight");
const capability = Object.freeze({ synthetic: true });
const signals = new EventEmitter();
const events: string[] = [];
const forbidden: string[] = [];
const reports: string[] = [];
const diagnostics: string[] = [];
let scenario: (typeof cases)[number][0] = "unsupported-node";

function rejectEffect(effect: string): never {
  forbidden.push(effect);
  throw new Error("unexpected_verification_effect");
}

/** 通常の関数と遅延取得されるコンストラクターの両方を、呼出し時に拒否する。 */
function blockCall(module: object, name: string, effect: string) {
  assert.equal(typeof Reflect.get(module, name), "function", effect);
  function reject() {
    return rejectEffect(effect);
  }
  if (Object.getOwnPropertyDescriptor(module, name)?.get)
    mock.getter(module, name as never, () => reject);
  else mock.method(module, name as never, reject);
}

/** 観測の代役を付けたもの以外は、専用の試験子内で呼出し自体を記録して拒否する。 */
function blockUnlistedCalls(
  module: object,
  library: string,
  allowed: ReadonlySet<string> = new Set(),
) {
  for (const name of Object.keys(module)) {
    if (allowed.has(name) || typeof Reflect.get(module, name) !== "function")
      continue;
    blockCall(module, name, `${library}.${name}`);
  }
}

mock.module(import.meta.resolve("@qual-lab/crdd-version-control"), {
  namedExports: {
    ...versionControl,
    getRepository(value: unknown) {
      if (value !== repository) return rejectEffect("getRepository");
      events.push("repository");
      return { status: "completed", capability };
    },
    resolveVerifiedRepositoryRoot(value: unknown) {
      assert.equal(value, capability);
      return repository;
    },
  },
});
mock.module(new URL("../../src/cli/node-version.ts", import.meta.url).href, {
  namedExports: {
    ...nodeVersion,
    isSupportedNodeVersion(version: string) {
      return nodeVersion.isSupportedNodeVersion(
        scenario === "unsupported-node" ? "24.11.9" : version,
      );
    },
  },
});
mock.module(new URL("../support/verification-area.ts", import.meta.url).href, {
  namedExports: {
    ...verificationArea,
    resolveRepositoryRuntimeDataPaths(value: unknown) {
      assert.equal(value, capability);
      events.push("paths");
      return { tests };
    },
    observeRepositoryRuntimeDataArea(value: unknown, area: string) {
      assert.equal(value, capability);
      assert.equal(area, "tests");
      events.push("area");
      return { status: scenario === "linked-parent" ? "blocked" : "ready" };
    },
  },
});
mock.module(
  new URL("../support/verification-source.ts", import.meta.url).href,
  {
    namedExports: {
      ...verificationSource,
      observeWorkspaceVerificationSource(value: unknown) {
        assert.equal(value, capability);
        events.push("source");
        return scenario === "source-before-unavailable"
          ? null
          : {
              crddCommit: "synthetic-commit",
              crddTree: "synthetic-tree",
            };
      },
    },
  },
);
mock.module(
  new URL("../support/ai-verification-http.ts", import.meta.url).href,
  {
    namedExports: {
      ...dockerInventory,
      observeVerificationDockerInventory() {
        events.push("docker");
        if (scenario === "signal-before-work") signals.emit("SIGINT");
        return { containers: [], networks: [] };
      },
    },
  },
);
const { runWorkspaceVerification } = await import(
  "../system/manual/verify-workspace-ai.ts"
);

const processOn = process.on.bind(process);
const processRemoveListener = process.removeListener.bind(process);
const originalArgv = process.argv.slice(2);
try {
  process.argv.splice(2, Infinity, "--preflight");
  mock.method(process, "on", (event: string, listener: () => void) => {
    if (event !== "SIGINT" && event !== "SIGTERM")
      return processOn(event, listener);
    signals.on(event, listener);
    if (event === "SIGTERM" && scenario === "signal-registration-fails")
      throw new Error("synthetic_registration_failure");
    return process;
  });
  mock.method(
    process,
    "removeListener",
    (event: string, listener: () => void) => {
      if (event !== "SIGINT" && event !== "SIGTERM")
        return processRemoveListener(event, listener);
      signals.removeListener(event, listener);
      return process;
    },
  );
  mock.method(process.stderr, "write", (value: string) => {
    diagnostics.push(value);
    return true;
  });
  mock.method(console, "log", (value: string) => reports.push(value));
  mock.method(fs, "mkdtempSync", (value: string) => {
    if (value !== prefix) return rejectEffect("mkdtempSync");
    events.push("allocate");
    return trialRoot;
  });
  mock.method(fs, "realpathSync", () => rejectEffect("fs.realpathSync"));
  mock.method(fs.realpathSync, "native", (value: string) => {
    if (value !== trialRoot) return rejectEffect("realpathSync.native");
    events.push("realpath");
    return scenario === "fresh-realpath-mismatch"
      ? `${value}-different`
      : value;
  });
  mock.method(fs, "lstatSync", (value: string) => {
    if (value !== trialRoot) return rejectEffect("lstatSync");
    return {
      isDirectory() {
        events.push("stat:directory");
        return true;
      },
      isSymbolicLink() {
        events.push("stat:link");
        return scenario === "fresh-root-link";
      },
    };
  });
  mock.method(fs, "existsSync", (value: string) => {
    if (value !== parent) return rejectEffect("existsSync");
    events.push("exists");
    return false;
  });
  mock.method(fs, "mkdirSync", (value: string, options: unknown) => {
    if (value !== parent || options !== undefined)
      return rejectEffect("mkdirSync");
    events.push("mkdir");
    throw new Error("synthetic_mkdir_failure");
  });
  blockUnlistedCalls(
    fs,
    "fs",
    new Set([
      "mkdtempSync",
      "realpathSync",
      "lstatSync",
      "existsSync",
      "mkdirSync",
    ]),
  );
  blockUnlistedCalls(fs.promises, "fs.promises");
  blockUnlistedCalls(childProcess, "child_process");
  blockCall(childProcess.ChildProcess.prototype, "spawn", "ChildProcess.spawn");
  for (const protocols of [http, https]) {
    mock.method(protocols, "request", () => rejectEffect("http.request"));
    mock.method(protocols, "get", () => rejectEffect("http.get"));
  }
  mock.method(http2, "connect", () => rejectEffect("http2.connect"));
  mock.method(net, "connect", () => rejectEffect("net.connect"));
  mock.method(net, "createConnection", () =>
    rejectEffect("net.createConnection"),
  );
  mock.method(net.Socket.prototype, "connect", () =>
    rejectEffect("Socket.connect"),
  );
  mock.method(tls, "connect", () => rejectEffect("tls.connect"));
  syncBuiltinESMExports();
  mock.method(globalThis, "fetch", () => rejectEffect("fetch"));

  for (const [name, diagnostic, expectedEvents] of cases) {
    scenario = name;
    events.length = 0;
    reports.length = 0;
    diagnostics.length = 0;
    process.exitCode = 0;
    assert.equal(await runWorkspaceVerification(), undefined, name);
    assert.equal(process.exitCode, 2, name);
    assert.deepEqual(events, expectedEvents, name);
    assert.deepEqual(forbidden, [], name);
    assert.deepEqual(signals.eventNames(), [], name);
    assert.deepEqual(
      diagnostics,
      diagnostic === null ? [] : [`${diagnostic}\n`],
      name,
    );
    assert.equal(reports.length, diagnostic === null ? 1 : 0, name);
    if (diagnostic === null) {
      const report = JSON.parse(reports[0] ?? "null");
      assert.equal(report.trialRoot, trialRoot, name);
      assert.equal(
        report.preflightFailure,
        "verification_root_unconfirmed",
        name,
      );
      assert.equal(report.fixtureRootsRemoved, false, name);
      assert.equal(report.fullE2eVerified, false, name);
      assert.deepEqual(report.results, [], name);
    }
  }
  process.exitCode = 0;
} finally {
  mock.restoreAll();
  syncBuiltinESMExports();
  process.argv.splice(2, Infinity, ...originalArgv);
}
console.log(JSON.stringify(cases.map(([name]) => name)));
