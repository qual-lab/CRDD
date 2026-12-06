/**
 * 実行環境の観測を既存の技術Ownerで検証する。
 *
 * @packageDocumentation
 * @responsibility Repository Root、Provider Home、試行を所有するProcessの観測と拒否を確認する。
 * @trace PRL-UT-014
 * @level UT
 * @scope Coordinatorの実行環境観測。実AI・Docker・既存Provider Homeは対象外。
 * @boundary 検証済みRepositoryと、用途固定のNode.js観測。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { resolveVerifiedRepositoryRootFromWorkingDirectory } from "@qual-lab/crdd-version-control";
import { sourceDeclaration } from "../../../../execution-model/tests/support/source-declaration.ts";
import { inspectWindowsProviderHomeCandidate } from "../../../src/lifecycle/environment.ts";

/**
 * Rootは既存VCの操作で確定し、不正入力を別のRootへ補完しない。
 * @responsibility 本番のRoot観測の受理・拒否を直接確認する。
 * @trace PRL-UT-014
 * @stimulus 実RepositoryのサブDirectoryと、不正なPath・型を渡す。
 * @oracle 検証済みRootだけが得られ、不正値は既存理由で拒否する。
 * @cleanup 読取りのみ。
 */
test("Repository Rootは直下の実体に解決し不正入力を拒否する", () => {
  const packageRoot = path.resolve(import.meta.dirname, "../../..");
  assert.equal(
    resolveVerifiedRepositoryRootFromWorkingDirectory(packageRoot),
    path.resolve(packageRoot, "../.."),
  );
  for (const invalid of ["relative/path", "", 7, null, "C:\\path\u0000"])
    assert.throws(
      () => resolveVerifiedRepositoryRootFromWorkingDirectory(invalid),
      /^Error: repository_working_directory_invalid$/u,
    );
});

/**
 * 不正Providerと非対応・観測不能なOSではHomeを探さない。
 * @responsibility fallbackなし・Provider Homeの観測前拒否を検証する。
 * @trace PRL-UT-014
 * @stimulus Windows上の不正Provider、非対応・欠測のOS値で有効なProviderを渡す。
 * @oracle 候補なしの閉じた拒否、Filesystem観測0。
 * @cleanup 変更したOS値とFilesystemの代役を復元する。
 */
test("非対応・欠測のOSと不正ProviderではHomeを観測しない", (t) => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform?.configurable);
  const fail = () => {
    throw Error("provider_home_io_forbidden");
  };
  const lstat = t.mock.method(fs, "lstatSync", fail);
  const readdir = t.mock.method(fs, "readdirSync", fail);
  const realpath = t.mock.method(fs.realpathSync, "native", fail);
  try {
    for (const [given, providers] of [
      ["win32", [42, "unknown-provider", null]],
      ["linux", ["codex", "claude"]],
      ["darwin", ["codex", "claude"]],
      [undefined, ["codex", "claude"]],
    ] as const) {
      Object.defineProperty(process, "platform", { ...platform, value: given });
      for (const provider of providers) {
        const observed = inspectWindowsProviderHomeCandidate(provider);
        assert.equal(observed.status, "blocked");
        assert.equal(observed.reason, "provider_home_node_input_invalid");
        assert.equal(observed.providerHome, null);
      }
    }
  } finally {
    Object.defineProperty(process, "platform", platform);
  }
  assert.equal(lstat.mock.callCount(), 0);
  assert.equal(readdir.mock.callCount(), 0);
  assert.equal(realpath.mock.callCount(), 0);
});

function observeWithWindowsProbe(
  result: { stdout: string; stderr: string },
  probe: (pid: number, signal: number) => unknown,
  onExecute: () => void = () => {},
) {
  const source = fs.readFileSync(
    new URL("../../../src/lifecycle/execution-process.ts", import.meta.url),
    "utf8",
  );
  const read = runInNewContext(
    `${["machineGuid", "ticks", "readExecutionProcess"].map((name) => sourceDeclaration(source, name)).join("\n")}; readExecutionProcess`,
    {
      process: { platform: "win32", kill: probe },
      readWindowsSystemDirectory: () => "C:\\Windows\\System32",
      path: path.win32,
      realpathSync: { native: (file: string) => file },
      statSync: () => ({ isFile: () => true }),
      execute: async () => {
        onExecute();
        return result;
      },
      createHash,
      Error,
    },
  ) as (pid: unknown) => Promise<{ started: string | null } | null>;
  return read;
}

const windowsMissing = {
  stdout: "87654321-4321-4321-4321-876543218765\n100\nmissing\n",
  stderr: "",
};

/**
 * 不正PIDはOS要求を発行しない。
 * @responsibility 入力拒否をProcess観測前に固定する。
 * @trace PRL-UT-014
 * @precondition Process.killを呼出し記録へ置換する。
 * @stimulus 不正PIDと正のPIDを渡す。
 * @observation 返却状態、呼出し回数とsignal。
 * @oracle 不正値はunknown・0要求、正のPIDはSignal 0だけ。
 * @cleanup Test mockを復元する。
 * @boundary PRL-UT-014=Direct Boundary: PID入力→Process API。
 */
test("PID検査は不正値で追加観測せず、OS上で見つからない正のPIDにSignal 0だけを出す", async (t) => {
  const kill = t.mock.fn(() => true);
  const execute = t.mock.fn(() => {});
  const observe = observeWithWindowsProbe(windowsMissing, kill, execute);
  for (const pid of [
    null,
    undefined,
    "1",
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    {},
    0x80000000,
  ])
    assert.equal(await observe(pid), null);
  assert.equal(kill.mock.callCount(), 0);
  assert.equal(execute.mock.callCount(), 0);
  // OS一覧にないがSignal 0が成功すれば、不在の根拠にはできない。
  assert.equal(await observe(process.pid), null);
  assert.equal(execute.mock.callCount(), 1);
  assert.equal(kill.mock.callCount(), 1);
  assert.deepEqual(Array.from(kill.mock.calls[0]?.arguments ?? []), [
    process.pid,
    0,
  ]);
});

/**
 * 不存在と観測不能を分ける。
 * @responsibility OS失敗の閉じた分類を維持する。
 * @trace PRL-UT-014
 * @precondition Process.killを固定失敗へ置換する。
 * @stimulus ESRCH、EPERM、その他の失敗を注入する。
 * @observation 各状態。
 * @oracle ESRCHだけabsent、他はunknown。
 * @cleanup Test mockを復元する。
 * @boundary PRL-UT-014=Direct Boundary: OS失敗→観測結果。
 */
test("OS一覧で見つからずESRCHの場合だけ不存在とし、EPERMと未知の失敗を不明に残す", async () => {
  let failure: unknown;
  const observe = observeWithWindowsProbe(windowsMissing, () => {
    throw failure;
  });
  for (const [error, expected] of [
    [Object.assign(new Error("missing"), { code: "ESRCH" }), true],
    [Object.assign(new Error("permission"), { code: "EPERM" }), false],
    [Object.assign(new Error("access"), { code: "EACCES" }), false],
    [new Error("synthetic"), false],
    [{ code: "ESRCH" }, false],
    [null, false],
  ] as const) {
    failure = error;
    const observed = await observe(process.pid);
    if (expected) {
      assert.ok(observed);
      assert.equal(observed.started, null);
    } else assert.equal(observed, null);
  }
});
