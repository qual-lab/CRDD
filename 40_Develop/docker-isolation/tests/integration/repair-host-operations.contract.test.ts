/**
 * Docker Desktop修復の固定Host操作を外部Effectなしで反証する。
 * @packageDocumentation
 * @responsibility 固定対象・要求搬送・発行分類とDirectory前後観測を確認する。
 * @trace ERB-IT-001
 * @trace ERB-IT-014
 * @level IT
 * @scope 本番の修復操作と模擬Filesystem／Process境界。
 * @boundary ERB-IT-001=Direct Boundary: 修復技術処理→固定Host境界。
 * @boundary ERB-IT-014=Direct Boundary: 固定退避処理→前後のFilesystem観測。
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  createDockerDesktopRepairDirectoryAccess,
  observeRepairDirectoryTargets,
} from "../../src/docker-desktop/directory.ts";

const operationNonce = "a".repeat(64);
const localAppData = "C:\\Users\\fixture\\AppData\\Local";
const identity = { dev: "1", ino: "2", birthtimeNs: "3" };
const unknown = {
  issued: null,
  confirmation: "unknown",
  staleState: "unknown",
};

/**
 * 同期の本番処理に試験対象のOSを与え、元の表示を復元する。
 * @responsibility 試験プロセスの同期区間以外に合成OSを残さない。
 * @trace ERB-IT-014
 * @precondition 外部に作用する操作は先に有限代役へ置換済み。
 * @cleanup 呼出しが失敗しても元のプロパティ記述子を復元する。
 * @boundary 試験プロセスのOS表示だけ。
 */
function withRepairPlatform<Result>(
  value: "win32" | "linux",
  run: () => Result,
): Result {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform?.configurable);
  Object.defineProperty(process, "platform", { ...platform, value });
  try {
    return run();
  } finally {
    Object.defineProperty(process, "platform", platform);
  }
}

/**
 * 固定Directory APIの読取り・退避を実Module経由で確認する。
 * @responsibility 同じScopeと実Filesystem要求を結合する。
 * @trace ERB-IT-014
 * @precondition 本番Moduleと局所Filesystem差替え。
 * @stimulus 三用途の正常・不明・入力拒否と明示的なlock観測。
 * @observation Path、entry、open、前後実体、renameと返却Identity。
 * @oracle 正常だけ固定対象へrenameし、lockの観測結果が元の実体と一致する。
 * @cleanup mockを復元。実変更0。
 * @boundary 固定Scopeと実Filesystem接続。
 */
test("修復Directoryアクセスは同じScope対象だけを観測・退避する", (t) => {
  if (process.platform !== "win32") return;
  const metadata = fs.lstatSync(import.meta.dirname, { bigint: true });
  const expected = {
    dev: String(metadata.dev),
    ino: String(metadata.ino),
    birthtimeNs: String(metadata.birthtimeNs),
  };
  const nonce = "1".repeat(64);
  const encoded = Buffer.from(
    JSON.stringify({ operationNonce: nonce }),
    "utf8",
  );
  const length = Buffer.alloc(4);
  length.writeUInt32LE(encoded.length);
  const id = createHash("sha256")
    .update("crdd/docker-desktop-repair-directory", "ascii")
    .update(Buffer.from([0]))
    .update(length)
    .update(encoded)
    .digest("hex")
    .slice(0, 32);
  let source = "",
    target = "",
    parent = "";
  let moved = false,
    targetExists = false,
    scopeChanged = false,
    moves = 0;
  let locked = false,
    opens = 0,
    closes = 0;
  const requests: string[] = [],
    lockRequests: string[] = [];
  t.mock.method(fs, "lstatSync", (value: string) => {
    requests.push(value);
    assert.ok([localAppData, source, target, parent].includes(value));
    if (value === localAppData && scopeChanged)
      throw new Error("scope changed");
    if (
      (value === source && moved) ||
      (value === target && !moved && !targetExists)
    )
      throw Object.assign(new Error("absent"), { code: "ENOENT" });
    return metadata;
  });
  t.mock.method(fs.realpathSync, "native", (value: string) => {
    assert.equal(value, localAppData);
    return localAppData;
  });
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    assert.equal(from, source);
    assert.equal(to, target);
    moves++;
    moved = true;
  });
  t.mock.method(fs, "readdirSync", (value: string) => {
    lockRequests.push(value);
    assert.equal(value, source);
    return locked
      ? [
          {
            name: "entry.sock",
            isDirectory: () => false,
            isSymbolicLink: () => false,
          },
        ]
      : [];
  });
  t.mock.method(fs, "openSync", (value: string, flags: string) => {
    opens++;
    assert.equal(value, path.win32.join(source, "entry.sock"));
    assert.equal(flags, "r");
    throw Object.assign(new Error("known lock"), { code: "EACCES" });
  });
  t.mock.method(fs, "closeSync", () => {
    closes++;
    assert.fail("no acquired handle");
  });
  const access = createDockerDesktopRepairDirectoryAccess(localAppData, nonce);
  assert.ok(access);
  assert.ok(Object.isFrozen(access));
  for (const purpose of ["initial", "failed", "auxiliary"] as const) {
    source =
      purpose === "auxiliary"
        ? path.win32.join(localAppData, "docker-secrets-engine")
        : path.win32.join(localAppData, "Docker", "run");
    parent = path.win32.dirname(source);
    target = `${source}.crdd-stale-${id}${purpose === "failed" ? "-restart" : ""}`;
    moved = false;
    targetExists = false;
    const observed = access.observe(purpose);
    assert.equal(observed?.source.state, "present");
    assert.equal(observed?.retained.state, "confirmed_absent");
    assert.equal(access.lock(purpose), null);
    assert.equal(lockRequests.at(-1), source);
    locked = true;
    const requestStart = requests.length,
      entryStart = lockRequests.length,
      openStart = opens,
      moveStart = moves;
    assert.deepEqual(access.lock(purpose), expected, "factory_lock_identity");
    assert.deepEqual(lockRequests.slice(entryStart), [source, source]);
    assert.equal(
      requests.slice(requestStart).filter((value) => value === source).length,
      2,
    );
    assert.equal(opens, openStart + 1);
    assert.equal(closes, 0);
    assert.equal(moves, moveStart);
    locked = false;
    const before = moves;
    assert.deepEqual(access.retain(purpose, expected), {
      issued: true,
      confirmation: "confirmed",
      staleState: "retained",
    });
    assert.equal(moves, before + 1);
    assert.equal(access.observe(purpose)?.source.state, "confirmed_absent");
    assert.equal(access.observe(purpose)?.retained.state, "present");
    moved = false;
    targetExists = true;
    assert.deepEqual(access.retain(purpose, expected), {
      issued: false,
      confirmation: "not_issued",
      staleState: purpose === "initial" ? "retained" : "unknown",
    });
    assert.equal(moves, before + 1);
  }
  let traps = 0;
  const reads = requests.length;
  assert.deepEqual(
    access.retain(
      "initial",
      new Proxy(expected, {
        ownKeys() {
          traps++;
          return [];
        },
      }),
    ),
    unknown,
  );
  assert.equal(requests.length, reads);
  assert.equal(traps, 0);
  assert.equal(access.observe("other" as "initial"), null);
  assert.equal(access.lock("other" as "initial"), null);
  assert.deepEqual(access.retain("other" as "initial", expected), unknown);
  assert.equal(requests.length, reads);
  const before = moves;
  scopeChanged = true;
  assert.equal(access.verify(), false);
  assert.equal(access.observe("initial"), null);
  assert.equal(access.lock("initial"), null);
  assert.deepEqual(access.retain("initial", expected), unknown);
  assert.equal(moves, before);
});

/**
 * 基点の読取り範囲、固定退避名のIDと捕捉対象を確認する。
 * @responsibility 可変Docker親を事前に読まず、基点実体の不明を拒否する。
 * @trace ERB-IT-014
 * @precondition 本番の対象導出関数と、Local基点の観測だけを差し替える有限代役を使う。
 * @stimulus 同材料、各材料差、Path表現差、親変更・不明・不正入力を与える。
 * @observation nonce派生32桁ID、固定targets、基点のFilesystem要求。
 * @oracle 固定退避名のIDは既存encodingと一致し、Scope Hashは返さず不正値を拒否する。
 * @cleanup OS表示を復元し、各条件の観測代役を解除する。実Filesystem／Native／Docker変更0。
 * @boundary 修復Scope読取りの合成Filesystem境界。
 */
test("修復対象は設定済み基点とnonceだけから固定しHashを返さない", async (t) => {
  const root = "C:\\Users\\利用者\\AppData\\Local";
  for (const scenario of [
    "normal",
    "case",
    "nonce",
    "unknown",
    "link",
    "file",
    "changed",
    "alias",
    "invalid",
    "non_windows",
  ])
    await t.test(scenario, (t) => {
      const local =
        scenario === "invalid"
          ? "C:\\..\\bad"
          : scenario === "case"
            ? root.replace("Users", "users")
            : root;
      const nonce = (scenario === "nonce" ? "b" : "a").repeat(64);
      const reads: unknown[][] = [];
      const realpaths: string[] = [];
      t.mock.method(fs, "lstatSync", (request: string, options: unknown) => {
        reads.push([request, options]);
        if (scenario === "unknown") throw new Error("unknown");
        return {
          dev: 1n,
          ino: scenario === "changed" && reads.length > 1 ? 9n : 2n,
          birthtimeNs: 3n,
          isDirectory: () => scenario !== "file",
          isSymbolicLink: () => scenario === "link",
        };
      });
      t.mock.method(fs.realpathSync, "native", (request: string) => {
        realpaths.push(request);
        return scenario === "alias" ? `${root}Other` : root;
      });
      const result = withRepairPlatform(
        scenario === "non_windows" ? "linux" : "win32",
        () => observeRepairDirectoryTargets(local, nonce),
      );
      const expectedReads =
        scenario === "invalid" || scenario === "non_windows"
          ? []
          : ["unknown", "link", "file", "alias"].includes(scenario)
            ? [local]
            : [local, root];
      assert.deepEqual(
        reads,
        expectedReads.map((location) => [location, { bigint: true }]),
      );
      assert.deepEqual(
        realpaths,
        ["unknown", "link", "file", "invalid", "non_windows"].includes(scenario)
          ? []
          : [local],
      );
      if (["normal", "case", "nonce"].includes(scenario)) {
        assert.ok(result, scenario);
        assert.match(result.directoryId, /^[a-f0-9]{32}$/u);
        const payload = Buffer.from(
          JSON.stringify({ operationNonce: nonce }),
          "utf8",
        );
        const length = Buffer.alloc(4);
        length.writeUInt32LE(payload.length);
        const expectedId = createHash("sha256")
          .update("crdd/docker-desktop-repair-directory", "ascii")
          .update(Buffer.from([0]))
          .update(length)
          .update(payload)
          .digest("hex")
          .slice(0, 32);
        assert.equal(result.directoryId, expectedId);
        assert.equal("scopeSha256" in result, false);
        assert.equal("ownerBindingSha256" in result, false);
        assert.ok(Object.isFrozen(result.targets));
        assert.equal(result.localAppData, root);
        assert.deepEqual(result.identity, identity);
        const docker = path.win32.join(root, "Docker");
        assert.deepEqual(result.targets, {
          initial: {
            parent: docker,
            source: path.win32.join(docker, "run"),
            target: path.win32.join(docker, `run.crdd-stale-${expectedId}`),
          },
          failed: {
            parent: docker,
            source: path.win32.join(docker, "run"),
            target: path.win32.join(
              docker,
              `run.crdd-stale-${expectedId}-restart`,
            ),
          },
          auxiliary: {
            parent: root,
            source: path.win32.join(root, "docker-secrets-engine"),
            target: path.win32.join(
              root,
              `docker-secrets-engine.crdd-stale-${expectedId}`,
            ),
          },
        });
      } else assert.equal(result, null, scenario);
    });
});

/**
 * Docker backend停止の固定コマンドと発行分類を確認する。
 * @responsibility 環境欠落時の要求0と要求後不明を区別する。
 * @trace ERB-IT-001
 * @precondition 本番の停止関数と有限の子プロセス代役を使う。
 * @stimulus 正常、環境欠落、pidなし、非0、signal、error、spawn例外。
 * @observation 実行物、引数、環境・期限・出力の扱いと返却値。
 * @oracle 固定対象だけを一回発行し、結果不明を停止完了にしない。
 * @cleanup 組込みProcessの代役とOS表示を復元する。実WSL・Dockerを操作しない。
 * @boundary ERB-IT-001=Direct Boundary: backend停止→固定Process要求。
 */
test("backend修復停止は出力を蓄積せず固定対象と期限・発行分類を保つ", async (t) => {
  const environmentApi = await import("../../src/docker-cli/environment.ts");
  let scenario = "";
  const calls: unknown[][] = [];
  const settings = {
    windowsDirectory: "C:\\Windows",
    userHomeDirectory: "C:\\Users\\fixture",
  };
  t.mock.module(import.meta.resolve("../../src/docker-cli/environment.ts"), {
    namedExports: {
      ...environmentApi,
      createDesktopCommandEnvironment: (input: typeof settings) => {
        if (scenario === "environment_missing") return null;
        if (scenario === "root_missing") return {};
        return environmentApi.createDesktopCommandEnvironment(input);
      },
    },
  });
  t.mock.module("node:child_process", {
    namedExports: {
      spawnSync(executable: string, argv: string[], options: unknown) {
        calls.push([executable, argv, options]);
        if (scenario === "throw") throw Error("spawn fixture");
        return {
          pid: scenario === "pid_missing" ? undefined : 123,
          status: scenario === "nonzero" ? 1 : 0,
          signal: scenario === "signal" ? "SIGTERM" : null,
          error: scenario === "error" ? Error("private") : undefined,
        };
      },
    },
  });
  const { terminateDockerDesktopBackendForRepair } = await import(
    "../../src/docker-desktop/backend.ts"
  );
  const expectedEnvironment = {
    ALL_PROXY: "",
    APPDATA: "",
    COMSPEC: "",
    DOCKER_CLI_HINTS: "false",
    GIT_ASKPASS: "",
    GIT_CONFIG_GLOBAL: "",
    GIT_CONFIG_SYSTEM: "",
    GIT_SSH: "",
    GIT_SSH_COMMAND: "",
    HOME: "",
    HOMEDRIVE: "",
    HOMEPATH: "",
    HTTP_PROXY: "",
    HTTPS_PROXY: "",
    LOCALAPPDATA: "",
    LOGONSERVER: "",
    NODE_EXTRA_CA_CERTS: "",
    NODE_OPTIONS: "",
    NODE_PATH: "",
    NODE_V8_COVERAGE: "",
    NO_PROXY: "",
    PATH: "",
    PATHEXT: "",
    SSH_AGENT_PID: "",
    SSH_AUTH_SOCK: "",
    SYSTEMDRIVE: "C:",
    SystemRoot: "C:\\Windows",
    TEMP: "",
    TMP: "",
    USERDOMAIN: "",
    USERNAME: "",
    USERPROFILE: "C:\\Users\\fixture",
    WINDIR: "C:\\Windows",
  };
  for (const mode of [
    "normal",
    "environment_missing",
    "root_missing",
    "no_windows_settings",
    "pid_missing",
    "nonzero",
    "signal",
    "error",
    "throw",
  ]) {
    await t.test(mode, () => {
      scenario = mode;
      const noSpawn = [
        "environment_missing",
        "root_missing",
        "no_windows_settings",
      ].includes(mode);
      if (mode === "throw") {
        assert.throws(
          () =>
            withRepairPlatform("win32", () =>
              terminateDockerDesktopBackendForRepair(settings),
            ),
          {
            message: "spawn fixture",
          },
        );
      } else if (mode === "no_windows_settings") {
        assert.throws(
          () =>
            withRepairPlatform("linux", () =>
              terminateDockerDesktopBackendForRepair({
                userHomeDirectory: "/home/fixture",
              }),
            ),
          {
            message: "docker_effect_environment_unavailable",
          },
        );
      } else {
        const unissued = noSpawn || mode === "pid_missing";
        assert.deepEqual(
          withRepairPlatform("win32", () =>
            terminateDockerDesktopBackendForRepair(settings),
          ),
          {
            issued: !unissued,
            confirmation: unissued
              ? "not_issued"
              : mode === "normal"
                ? "confirmed"
                : "unknown",
          },
        );
      }
      assert.deepEqual(
        calls.splice(0),
        noSpawn
          ? []
          : [
              [
                "C:\\Windows\\System32\\wsl.exe",
                ["--terminate", "docker-desktop"],
                {
                  env: expectedEnvironment,
                  shell: false,
                  windowsHide: true,
                  timeout: 15_000,
                  stdio: "ignore",
                },
              ],
            ],
      );
    });
  }
});

/**
 * 固定Directory退避の入力捕捉と前後実体確認を反証する。
 * @responsibility 初回とContinuationの退避先既存時の違いを維持する。
 * @trace ERB-IT-001
 * @trace ERB-IT-014
 * @precondition 本番のDirectoryアクセスと有限のFilesystem代役を使用する。
 * @stimulus 三用途、元／先の不存在・不明・別実体、差替え、link、file、rename例外。
 * @observation 導出Path、lstatとrenameの回数、独立期待結果。
 * @oracle 正常だけ一回renameし、前後不明を成功や不存在へ丸めない。
 * @cleanup 各条件でOS表示とFilesystem代役を復元する。実ファイルは作成・変更しない。
 * @boundary ERB-IT-014=Direct Boundary: 退避処理→固定Filesystem対象。
 * @boundary ERB-IT-001=Direct Boundary: 修復操作→固定Pathと実体照合。
 */
test("固定三用途の退避は入力・同一実体・事後不存在を必須とする", async (t) => {
  const encoded = Buffer.from(JSON.stringify({ operationNonce }), "utf8");
  const size = Buffer.alloc(4);
  size.writeUInt32LE(encoded.length);
  const operationId = createHash("sha256")
    .update("crdd/docker-desktop-repair-directory", "ascii")
    .update(Buffer.from([0]))
    .update(size)
    .update(encoded)
    .digest("hex")
    .slice(0, 32);
  for (const purpose of ["initial", "failed", "auxiliary"] as const) {
    for (const scenario of [
      "normal",
      "source_absent",
      "source_unknown",
      "source_other",
      "source_link",
      "source_file",
      "target_same",
      "target_other",
      "target_unknown",
      "parent_unknown",
      "parent_changed",
      "parent_after_changed",
      "parent_after_unknown",
      "source_changed",
      "target_appeared",
      "rename_throw",
      "after_unknown",
      "source_remains",
      "after_other",
      "non_windows",
      "relative",
      "unc",
      "root",
      "noncanonical",
      "bad_id",
      "bad_identity",
      "getter",
      "proxy",
      "extra",
    ])
      await t.test(`${purpose}/${scenario}`, (t) => {
        const parent =
          purpose === "auxiliary"
            ? localAppData
            : path.win32.join(localAppData, "Docker");
        const base = purpose === "auxiliary" ? "docker-secrets-engine" : "run";
        const from = path.win32.join(parent, base);
        const to = path.win32.join(
          parent,
          `${base}.crdd-stale-${operationId}${purpose === "failed" ? "-restart" : ""}`,
        );
        let reads = 0,
          moves = 0,
          sourceReads = 0,
          targetReads = 0,
          parentReads = 0,
          traps = 0;
        const other = { ...identity, ino: "9" };
        const realpaths: string[] = [];
        const stats: [string, unknown][] = [];
        const renames: string[][] = [];
        const afterPaths: string[] = [];
        const fakeFs = {
          realpath(target: string) {
            realpaths.push(target);
            return target;
          },
          lstatSync(target: string, options: unknown) {
            reads++;
            stats.push([target, options]);
            if (moves > 0) afterPaths.push(target);
            let observed = identity;
            if (target === from) {
              sourceReads++;
              if (
                scenario === "source_absent" ||
                (moves && scenario !== "source_remains")
              )
                throw Object.assign(new Error("absent"), { code: "ENOENT" });
              if (scenario === "source_unknown")
                throw Object.assign(new Error("unknown"), { code: "EACCES" });
              if (
                scenario === "source_other" ||
                (scenario === "source_changed" && sourceReads > 1)
              )
                observed = other;
            } else if (target === to) {
              targetReads++;
              if (
                scenario === "target_unknown" ||
                (moves && scenario === "after_unknown")
              )
                throw Object.assign(new Error("unknown"), { code: "EIO" });
              if (
                !moves &&
                !["target_same", "target_other"].includes(scenario) &&
                !(scenario === "target_appeared" && targetReads > 1)
              )
                throw Object.assign(new Error("absent"), { code: "ENOENT" });
              if (
                scenario === "target_other" ||
                (moves && scenario === "after_other")
              )
                observed = other;
            } else if (target !== localAppData || sourceReads > 0) {
              parentReads++;
              if (scenario === "parent_unknown") throw new Error("parent");
              if (scenario === "parent_after_unknown" && parentReads === 3)
                throw new Error("parent after");
              if (scenario === "parent_after_changed" && parentReads === 3)
                observed = other;
              if (scenario === "parent_changed" && parentReads > 1)
                observed = other;
            }
            return {
              dev: BigInt(observed.dev),
              ino: BigInt(observed.ino),
              birthtimeNs: BigInt(observed.birthtimeNs),
              isDirectory: () =>
                !(target === from && scenario === "source_file"),
              isSymbolicLink: () =>
                target === from && scenario === "source_link",
            };
          },
          renameSync(actualFrom: string, actualTo: string) {
            renames.push([actualFrom, actualTo]);
            moves++;
            if (scenario === "rename_throw") throw new Error("rename");
          },
        };
        let expectedIdentity: unknown = identity;
        if (scenario === "bad_identity")
          expectedIdentity = { ...identity, dev: "0" };
        if (scenario === "extra")
          expectedIdentity = { ...identity, extra: true };
        if (scenario === "getter")
          expectedIdentity = {
            ...identity,
            get ino() {
              traps++;
              return "2";
            },
          };
        if (scenario === "proxy")
          expectedIdentity = new Proxy(identity, {
            ownKeys() {
              traps++;
              return [];
            },
          });
        const local =
          scenario === "relative"
            ? "relative"
            : scenario === "unc"
              ? "\\\\server\\share"
              : scenario === "root"
                ? "C:\\"
                : scenario === "noncanonical"
                  ? `${localAppData}\\..\\Local`
                  : localAppData;
        const nonce = scenario === "bad_id" ? "../outside" : operationNonce;
        t.mock.method(fs, "lstatSync", fakeFs.lstatSync);
        t.mock.method(fs.realpathSync, "native", fakeFs.realpath);
        t.mock.method(fs, "renameSync", fakeFs.renameSync);
        const observed = withRepairPlatform(
          scenario === "non_windows" ? "linux" : "win32",
          () =>
            createDockerDesktopRepairDirectoryAccess(local, nonce)?.retain(
              purpose,
              expectedIdentity,
            ) ?? unknown,
        );
        const expected =
          scenario === "normal"
            ? {
                issued: true,
                confirmation: "confirmed",
                staleState: "retained",
              }
            : [
                  "after_unknown",
                  "source_remains",
                  "after_other",
                  "parent_after_changed",
                  "parent_after_unknown",
                ].includes(scenario)
              ? { issued: true, confirmation: "unknown", staleState: "unknown" }
              : ["target_same", "target_other"].includes(scenario)
                ? {
                    issued: false,
                    confirmation: "not_issued",
                    staleState:
                      scenario === "target_same" && purpose === "initial"
                        ? "retained"
                        : "unknown",
                  }
                : unknown;
        assert.deepEqual(observed, expected);
        assert.equal(
          moves,
          [
            "normal",
            "rename_throw",
            "after_unknown",
            "source_remains",
            "after_other",
            "parent_after_changed",
            "parent_after_unknown",
          ].includes(scenario)
            ? 1
            : 0,
          `${purpose}/${scenario}`,
        );
        assert.deepEqual(renames, moves === 0 ? [] : [[from, to]]);
        assert.deepEqual(
          afterPaths,
          moves === 0 || scenario === "rename_throw" ? [] : [to, from, parent],
        );
        for (const [location, options] of stats) {
          assert.ok([localAppData, from, to, parent].includes(location));
          assert.deepEqual(options, { bigint: true });
        }
        assert.ok(realpaths.every((location) => location === localAppData));
        assert.equal(traps, 0);
        if (
          [
            "non_windows",
            "relative",
            "unc",
            "root",
            "noncanonical",
            "bad_id",
          ].includes(scenario)
        ) {
          assert.equal(reads, 0);
          assert.deepEqual(realpaths, []);
        }
        if (["bad_identity", "getter", "proxy", "extra"].includes(scenario)) {
          assert.equal(reads, 2); // factoryの最初の基点観測だけ。retainは観測を発行しない。
          assert.equal(sourceReads + targetReads + parentReads, 0);
        }
      });
  }
});

/**
 * Docker修復用LocalAppDataの固定正常・不正Pathを照合する。
 * @responsibility 正常例の受理と不正値でFilesystemへ到達しないことを確認する。
 * @trace ERB-IT-001
 * @precondition 正常・不正Pathの固定集合と模擬Filesystemを使用する。
 * @stimulus ADS、末尾文字、予約名、制御文字、UTF-16と長さ境界、正常Unicodeを渡す。
 * @observation 本番の作成結果と基点のFilesystem／rename件数。
 * @oracle 固定した正常例だけを受理し、不正値はFS0。上位Packageの私有判定には依存しない。
 * @cleanup 試験プロセスのOS表示とFilesystem代役を復元する。
 * @boundary ERB-IT-001=Direct Boundary: 本番Directoryアクセス作成→Filesystem直前。
 */
test("LocalAppDataの固定正常Pathだけを受理し不正値はFS0", (t) => {
  const paths: unknown[] = [
    localAppData,
    "C:\\正常\\作業",
    "C:\\emoji-😀",
    "C:\\ordinary.name",
    "C:\\",
    "c:\\Users\\fixture",
    "relative",
    "\\\\server\\share",
    "C:\\name:stream",
    "C:\\name.",
    "C:\\name ",
    "C:\\CON",
    "C:\\con.txt",
    "C:\\LPT¹",
    "C:\\CONIN$",
    "C:\\com1 .txt",
    "C:\\LPTı",
    "C:\\CONOUT$",
    "C:\\name\t",
    "C:\\name\u007f",
    "C:\\name\ud800",
    "C:\\name?",
    "C:\\name|",
    "C:\\name*",
    "C:\\name<",
    'C:\\name"',
    "C:\\name/child",
    "C:\\parent\\..\\child",
    "C:\\x\\",
    `C:\\${"x".repeat(4093)}`,
    `C:\\${"x".repeat(4094)}`,
    `C:\\${"界".repeat(1365)}`,
    undefined,
    null,
    12,
    new String(localAppData),
  ];
  const acceptedPaths = new Set<unknown>([
    localAppData,
    "C:\\正常\\作業",
    "C:\\emoji-😀",
    "C:\\ordinary.name",
    "C:\\LPTı",
    `C:\\${"x".repeat(4093)}`,
  ]);
  const reads: unknown[][] = [];
  const realpaths: unknown[] = [];
  let unreadable = false;
  let moves = 0;
  t.mock.method(fs, "lstatSync", (directory: unknown, options: unknown) => {
    reads.push([directory, options]);
    if (unreadable)
      throw Object.assign(Error("unobserved"), { code: "EACCES" });
    return {
      dev: 1n,
      ino: 2n,
      birthtimeNs: 3n,
      isDirectory: () => true,
      isSymbolicLink: () => false,
    };
  });
  t.mock.method(fs.realpathSync, "native", (directory: unknown) => {
    realpaths.push(directory);
    return directory;
  });
  t.mock.method(fs, "renameSync", () => {
    moves++;
    throw Error("unexpected_rename");
  });
  withRepairPlatform("win32", () => {
    for (const [index, value] of paths.entries()) {
      const label = `local_path_case_${index}`;
      const valid = acceptedPaths.has(value);
      const access = createDockerDesktopRepairDirectoryAccess(
        value,
        operationNonce,
      );
      assert.equal(access !== null, valid, label);
      assert.deepEqual(
        reads.splice(0),
        valid
          ? [
              [value, { bigint: true }],
              [value, { bigint: true }],
            ]
          : [],
        label,
      );
      assert.deepEqual(realpaths.splice(0), valid ? [value] : [], label);
      if (valid) {
        unreadable = true;
        assert.equal(
          createDockerDesktopRepairDirectoryAccess(value, operationNonce),
          null,
          label,
        );
        assert.deepEqual(reads.splice(0), [[value, { bigint: true }]], label);
        assert.deepEqual(realpaths.splice(0), [], label);
        unreadable = false;
      }
      assert.equal(moves, 0, label);
    }
  });
});
