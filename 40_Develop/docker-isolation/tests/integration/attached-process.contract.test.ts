/**
 * 共通所有Processのstdout観測と対話stdioを検証する。
 * @packageDocumentation
 * @responsibility stdout観測の不正返却を終了要求へ接続し、対話stdioを捕捉しないことを観測する。
 * @trace ERB-IT-002
 * @level IT
 * @scope Process境界の模擬イベント。実Docker・実Windows成功は主張しない。
 * @boundary 本番の共通所有Process（process/start.ts）。
 */
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { PassThrough } from "node:stream";
import { syncBuiltinESMExports } from "node:module";
import test from "node:test";
import { startOwnedProcess } from "../../src/process/start.ts";

/**
 * 元CLIのspawnを差し替える所有子イベントFixture。
 * @responsibility 元子のkillとclose、spawn構成を別々に観測する。
 * @trace ERB-IT-002
 * @precondition 同一Test内だけでBuiltin差替えを使う。
 * @stimulus 固定子イベントとstdoutを注入する。
 * @observation 実装が組み立てたargv・stdioとclose待機を取得する。
 * @oracle 呼出しTestが不存在と観測不能を区別できる。
 * @cleanup 元Builtinを戻し全模擬子をcloseする。
 * @boundary 模擬Processと実装Owner。実OSの停止成立とは区別する。
 */
function processFixture(context: test.TestContext, interactive = false) {
  const child = Object.assign(new childProcess.ChildProcess(), {
    pid: 1234,
    stdin: interactive ? null : new PassThrough(),
    stdout: interactive ? null : new PassThrough(),
    stderr: interactive ? null : new PassThrough(),
  });
  const killSignals: (NodeJS.Signals | number | undefined)[] = [];
  child.kill = (signal) => {
    killSignals.push(signal);
    return true;
  };
  const calls: unknown[][] = [];
  const original = childProcess.spawn;
  childProcess.spawn = ((...args: unknown[]) => {
    calls.push(args);
    assert.equal(calls.length, 1);
    return child;
  }) as typeof childProcess.spawn;
  syncBuiltinESMExports();
  context.after(() => {
    child.emit("close", null, null);
    childProcess.spawn = original;
    syncBuiltinESMExports();
  });
  return { child, calls, killSignals };
}

const binding = {
  executable: "C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe",
  verifyCli: (): string => binding.executable,
  environment: () => ({ SystemRoot: "C:\\Windows" }),
};

/**
 * stdout観測の同期契約と元Processの終了待ちを確認する。
 * @responsibility 不正返却の拒否捕捉を既存の終了経路へ接続する。
 * @trace ERB-IT-002
 * @precondition 模擬元子だけを使用する。
 * @stimulus 同期void、throw、Promise成功・即時拒否・後着拒否・pending、値返却を渡す。
 * @observation 終了要求数、元close、出力失敗flag、後着後の不変。
 * @oracle 正常void以外は即時に終了要求し、close前に終了成立を返さない。
 * @cleanup 既存fixtureが模擬元子をcloseしBuiltinを復元する。
 * @boundary 同期stdout搬送と所有Process。実Docker・実Processの成功は対象外。
 */
test("stdout観測は非同期返却を待たず失敗にして後着拒否を捕捉する", async (t) => {
  for (const mode of [
    "normal",
    "throw",
    "resolved",
    "reject",
    "late_reject",
    "pending",
    "value",
  ] as const) {
    await t.test(mode, async (context) => {
      const fixture = processFixture(context);
      let rejectLate: ((error: Error) => void) | undefined;
      const handle = startOwnedProcess(
        binding.executable,
        [],
        binding.environment(),
        null,
        {
          observeStdout: () => {
            if (mode === "throw") throw Error("synthetic_observer_failure");
            if (mode === "resolved") return Promise.resolve();
            if (mode === "reject")
              return Promise.reject(Error("synthetic_observer_reject"));
            if (mode === "late_reject")
              return new Promise<void>((_resolve, reject) => {
                rejectLate = reject;
              });
            if (mode === "pending") return new Promise<void>(() => {});
            if (mode === "value") return 1;
          },
        },
      );
      fixture.child.emit("spawn");
      assert.equal(await handle.started(100), true);
      fixture.child.stdout?.write("synthetic\n");
      assert.equal(handle.terminationRequested?.(), mode !== "normal");
      assert.equal(handle.closed(), false);
      assert.equal(fixture.calls.length, 1);
      assert.equal(fixture.killSignals.length, mode === "normal" ? 0 : 1);
      fixture.child.emit("close", 0, null);
      const result = await handle.wait(100);
      assert.ok(result);
      assert.equal(result.outputExceeded, mode !== "normal");
      assert.equal(handle.closed(), true);
      rejectLate?.(Error("synthetic_late_observer_reject"));
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.equal(fixture.calls.length, 1);
      assert.equal(await handle.wait(100), result);
    });
  }
});

/**
 * 対話stdioを捕捉しない共通Ownerを確認する。
 * @responsibility inherit方式を非対話出力と混在させない。
 * @trace ERB-IT-002
 * @precondition stdio=nullの模擬対話子を使用する。
 * @stimulus 対話構成、spawn、close。
 * @observation stdio、cwd、開始、空出力。
 * @oracle inheritで開始し出力捕捉0、無効callbackは開始前拒否。
 * @cleanup Fixture hook。
 * @boundary 対話端末と所有Process。
 */
test("対話Processは端末inheritと空出力を維持する", async (context) => {
  const fixture = processFixture(context, true);
  assert.throws(() =>
    startOwnedProcess(binding.executable, [], binding.environment(), null, {
      interactive: true,
      observeStdout: () => undefined,
    }),
  );
  assert.equal(fixture.calls.length, 0);
  const handle = startOwnedProcess(
    binding.executable,
    [],
    binding.environment(),
    null,
    { interactive: true, workingDirectory: "C:\\Windows\\System32" },
  );
  const options = fixture.calls[0]?.[2] as { stdio?: string } | undefined;
  assert.equal(options?.stdio, "inherit");
  fixture.child.emit("spawn");
  assert.equal(await handle.started(10), true);
  fixture.child.emit("close", 0, null);
  const result = await handle.wait(10);
  assert.equal(result?.stdout, "");
  assert.equal(result?.stderr, "");
  assert.equal(handle.closed(), true);
});
