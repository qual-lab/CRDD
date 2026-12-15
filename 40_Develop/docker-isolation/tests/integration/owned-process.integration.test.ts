/**
 * docker-isolation:integration:owned-processの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility docker-isolation:integration:owned-processが所有する検証責務を実行する。
 * @trace ERB-IT-002
 * @level IT
 * @scope docker、owned、process
 * @boundary ERB-IT-002=Adjacent 1 Block: 所有Process→stdio・signal・close→終了確認
 */
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { PassThrough } from "node:stream";
import test from "node:test";
import {
  STDERR_LIMIT_BYTES,
  STDOUT_LIMIT_BYTES,
} from "../../src/execution/result.ts";
import { finishOwnedProcess } from "../../src/process/start.ts";
import {
  createOwnedProcessTestEnvironment,
  ownedProcessWorker,
  startOwnedProcess,
  waitForCondition,
} from "../fixtures/owned-process-test-support.ts";
// 実子Processを使うがOSには依存しない。既定の試験からは接頭辞で外す。
const hostProcess = { timeout: 20_000 };

/**
 * createSyntheticChildのTest準備責務を実行する。
 *
 * @responsibility createSyntheticChildがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERB-IT-002
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus createSyntheticChildを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-002=Direct Boundary: docker-isolation Test Source→対象契約
 */
function createSyntheticChild() {
  return Object.assign(new childProcess.ChildProcess(), {
    pid: undefined as number | undefined,
    stdin: null as PassThrough | null,
    stdout: null as PassThrough | null,
    stderr: null as PassThrough | null,
    exitCode: null,
    signalCode: null,
    // 実際にはspawnしていないため、この代役にOSの停止処理を呼ばせない。
    kill: (): boolean => false,
  });
}

/**
 * withSyntheticSpawnのTest準備責務を実行する。
 *
 * @responsibility withSyntheticSpawnがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERB-IT-002
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus withSyntheticSpawnを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-002=Direct Boundary: docker-isolation Test Source→対象契約
 */
async function withSyntheticSpawn(
  spawnFixture: typeof childProcess.spawn,
  verify: () => Promise<void>,
) {
  const originalSpawn = childProcess.spawn;
  childProcess.spawn = spawnFixture;
  syncBuiltinESMExports();
  try {
    await verify();
  } finally {
    childProcess.spawn = originalSpawn;
    syncBuiltinESMExports();
  }
}

/**
 * 固定子: stdio構築前のEMFILE/ENFILEは所有を保持しerror後closeを待つを検証する。
 *
 * @responsibility 固定子: stdio構築前のEMFILE/ENFILEは所有を保持しerror後closeを待つの合否判定を所有する。
 * @trace ERB-IT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 固定子: stdio構築前のEMFILE/ENFILEは所有を保持しerror後closeを待つの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-002=Direct Boundary: docker-isolation Test Source→対象契約
 */
test("固定子: stdio構築前のEMFILE/ENFILEは所有を保持しerror後closeを待つ", async () => {
  for (const code of ["EMFILE", "ENFILE"]) {
    const child = createSyntheticChild();
    await withSyntheticSpawn(
      (() => child) as unknown as typeof childProcess.spawn,
      async () => {
        const handle = startOwnedProcess("fixture", [], {}, null);
        assert.ok(child.listenerCount("error") > 0);
        assert.ok(child.listenerCount("close") > 0);
        child.emit("error", Object.assign(new Error(code), { code }));
        assert.equal(await handle.started(20), false);
        const result = await handle.wait(20);
        assert.equal(result?.status, null);
        assert.equal(result?.outputExceeded, false);
        assert.equal(handle.closed(), false);
        let terminationSettled = false;
        const termination = handle.terminateAndWait(100).then((confirmed) => {
          terminationSettled = true;
          return confirmed;
        });
        await new Promise<void>((resolve) => setImmediate(resolve));
        assert.equal(terminationSettled, false);
        child.emit("close", 0, null);
        assert.equal(await termination, true);
        assert.equal(handle.closed(), true);
        assert.equal((await handle.wait(20))?.status, null);
        assert.equal((await handle.wait(20))?.outputExceeded, false);
      },
    );
  }
});

/**
 * 固定子: close不明と同期spawn失敗を資源終了へ昇格しないを検証する。
 *
 * @responsibility 固定子: close不明と同期spawn失敗を資源終了へ昇格しないの合否判定を所有する。
 * @trace ERB-IT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 固定子: close不明と同期spawn失敗を資源終了へ昇格しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-002=Direct Boundary: docker-isolation Test Source→対象契約
 */
test("固定子: close不明と同期spawn失敗を資源終了へ昇格しない", async (t) => {
  for (const pid of [
    undefined,
    0,
    -1,
    Number.NaN,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    const child = createSyntheticChild();
    child.pid = pid;
    const kill = t.mock.method(child, "kill");
    let spawnCount = 0;
    await withSyntheticSpawn(
      (() => {
        spawnCount += 1;
        return child;
      }) as unknown as typeof childProcess.spawn,
      async () => {
        const handle = startOwnedProcess("fixture", [], {}, null);
        child.emit("error", new Error("EMFILE"));
        assert.equal(await handle.terminateAndWait(1), false);
        assert.equal(handle.closed(), false);
        assert.equal(kill.mock.callCount(), 1);
        assert.equal(spawnCount, 1);
        child.emit("close", null, null);
        assert.equal(await handle.terminateAndWait(1), true);
        assert.equal(kill.mock.callCount(), 1);
      },
    );
  }
  await withSyntheticSpawn(
    (() => {
      throw new Error("fixture_spawn_sync_failed");
    }) as typeof childProcess.spawn,
    async () => {
      assert.throws(
        () => startOwnedProcess("fixture", [], {}, null),
        /fixture_spawn_sync_failed/u,
      );
    },
  );
});

/**
 * 固定子: 入出力欠落・送信失敗・stream errorの後もcloseを所有するを検証する。
 *
 * @responsibility 固定子: 入出力欠落・送信失敗・stream errorの後もcloseを所有するの合否判定を所有する。
 * @trace ERB-IT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 固定子: 入出力欠落・送信失敗・stream errorの後もcloseを所有するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-002=Direct Boundary: docker-isolation Test Source→対象契約
 */
test("固定子: 入出力欠落・送信失敗・stream errorの後もcloseを所有する", async () => {
  for (const failure of [
    "stdout",
    "stderr",
    "stdin",
    "write",
    "stream_error",
  ]) {
    const child = createSyntheticChild();
    child.stdout = failure === "stdout" ? null : new PassThrough();
    child.stderr = failure === "stderr" ? null : new PassThrough();
    child.stdin = failure === "stdin" ? null : new PassThrough();
    if (failure === "write" && child.stdin)
      child.stdin.end = (() => {
        throw new Error("fixture_write_failed");
      }) as typeof child.stdin.end;
    await withSyntheticSpawn(
      (() => child) as unknown as typeof childProcess.spawn,
      async () => {
        const handle = startOwnedProcess("fixture", [], {}, "fixed");
        if (failure === "stream_error")
          child.stdout?.emit("error", new Error("fixture_stream_failed"));
        assert.equal((await handle.wait(20))?.status, null);
        assert.equal((await handle.wait(20))?.outputExceeded, false);
        assert.equal(handle.closed(), false);
        child.emit("close", 0, null);
        assert.equal(await handle.terminateAndWait(20), true);
        assert.equal((await handle.wait(20))?.status, null);
      },
    );
    child.stdin?.destroy();
    child.stdout?.destroy();
    child.stderr?.destroy();
  }
});

/**
 * 書込みを一度受けた元子の入力経路が遅れて失敗する場合を確認する。
 * @responsibility 一次失敗・元子への停止要求・終了確認を別々に照合する。
 * @trace ERB-IT-002
 * @stimulus 元子の開始・標準入力の受領後に入力streamのerrorを与え、停止要求後に遅着error・exit・closeを順に与える。
 * @oracle 停止要求は元子に一回、exitだけでは終了確認せず、後着の成功closeでも失敗を上書きしない。
 * @cleanup 模擬元子のcloseと全streamの破棄。実子・Docker・永続資源は作らない。
 */
test("固定子: 標準入力の書込み後に遅れて失敗しても元子のcloseまで所有する", async (t) => {
  const child = createSyntheticChild();
  child.pid = 123456;
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  child.stdin = stdin;
  child.stdout = stdout;
  child.stderr = stderr;
  t.after(() => {
    stdin.destroy();
    stdout.destroy();
    stderr.destroy();
  });
  const received: string[] = [];
  stdin.setEncoding("utf8");
  stdin.on("data", (chunk: string) => received.push(chunk));
  const signals: (NodeJS.Signals | number | undefined)[] = [];
  child.kill = (signal?: NodeJS.Signals | number) => {
    signals.push(signal);
    return true;
  };
  let spawnCount = 0;
  await withSyntheticSpawn(
    (() => {
      spawnCount += 1;
      return child;
    }) as unknown as typeof childProcess.spawn,
    async () => {
      const handle = startOwnedProcess("fixture", [], {}, "fixed input\n");
      child.emit("spawn");
      assert.equal(await handle.started(0), true);
      assert.deepEqual(received, ["fixed input\n"]);
      assert.equal(await handle.wait(0), null);
      assert.equal(signals.length, 0);

      stdin.emit("error", Error("fixture_late_stdin_failure"));
      const failure = await handle.wait(0);
      assert.ok(failure);
      assert.equal(failure.status, null);
      assert.equal(failure.signal, null);
      assert.equal(failure.outputExceeded, false);
      assert.equal(handle.closed(), false);

      let reported = false;
      const finishing = finishOwnedProcess(handle, failure).then((result) => {
        reported = true;
        return result;
      });
      try {
        assert.equal(handle.terminationRequested?.(), true);
        child.emit("error", Error("fixture_late_stop_failure"));
        Object.assign(child, { exitCode: 0 });
        child.emit("exit", 0, null);
        assert.equal(handle.closed(), false);
        assert.equal(await handle.terminateAndWait(0), false);
        assert.equal(reported, false);
        assert.deepEqual(signals, ["SIGKILL"]);
        assert.equal(spawnCount, 1);
      } finally {
        child.emit("close", 0, null);
      }
      const finished = await finishing;
      assert.equal(finished.closed, true);
      assert.equal(finished.result, failure);
      assert.equal(await handle.wait(0), failure);
      assert.equal(handle.closed(), true);
      assert.equal(signals.length, 1);
      assert.equal(spawnCount, 1);
      assert.deepEqual(received, ["fixed input\n"]);
    },
  );
});

/**
 * 元子の停止要求と終了確認を分離する。
 * @responsibility killの正常・false・throwをclose観測へ読み替えない。
 * @trace ERB-IT-002
 * @precondition 模擬子だけを使用し、実Process停止は発行しない。
 * @stimulus kill受理・拒否・例外、重複停止、遅延closeを与える。
 * @observation kill回数・Signal、元closeと終端結果。
 * @oracle 停止はSIGKILL一回、close前false、close後だけtrue。補助Process起動0。
 * @cleanup 模擬streamとBuiltinを復元する。
 * @boundary 元CLIの停止要求と終了観測。
 */
test("固定子: killの受理・拒否・例外を終了へ読み替えず一回だけ要求する", async () => {
  for (const mode of ["accepted", "false", "throw"]) {
    const child = createSyntheticChild();
    child.pid = 123456;
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    let kills = 0;
    child.kill = ((signal: NodeJS.Signals) => {
      kills += 1;
      assert.equal(signal, "SIGKILL");
      if (mode === "throw") throw Error("synthetic_kill_failure");
      return mode === "accepted";
    }) as typeof child.kill;
    let spawns = 0;
    await withSyntheticSpawn(
      (() => {
        spawns += 1;
        assert.equal(spawns, 1);
        return child;
      }) as unknown as typeof childProcess.spawn,
      async () => {
        const handle = startOwnedProcess("fixture", [], {}, null);
        assert.equal(await handle.terminateAndWait(1), false);
        assert.equal(handle.closed(), false);
        assert.equal(handle.terminationRequested?.(), true);
        const first = handle.terminateAndWait(100);
        const second = handle.terminateAndWait(100);
        child.emit("close", null, "SIGKILL");
        assert.deepEqual(await Promise.all([first, second]), [true, true]);
        assert.equal(await handle.terminateAndWait(1), true);
        assert.equal(kills, 1);
        assert.equal(spawns, 1);
        assert.equal((await handle.wait(1))?.signal, "SIGKILL");
      },
    );
    child.stdout.destroy();
    child.stderr.destroy();
  }
});

/**
 * 終了済み・不正期限で追加停止を発行しない。
 * @trace ERB-IT-002
 * @precondition 模擬元子と同じ所有Handleを使う。
 * @stimulus 不正期限、自然終了後の停止を要求する。
 * @observation kill回数とclosed。
 * @oracle 不正期限はfalseでEffect0、自然終了後はtrueで追加kill0。
 * @cleanup 模擬streamとBuiltinを復元する。
 * @boundary Node停止要求と元子close。
 */
test("固定子: 不正期限と終了後の停止は追加killを発行しない", async () => {
  const child = createSyntheticChild();
  let kills = 0;
  child.kill = () => {
    kills += 1;
    return true;
  };
  await withSyntheticSpawn(
    (() => child) as unknown as typeof childProcess.spawn,
    async () => {
      const handle = startOwnedProcess("fixture", [], {}, null);
      for (const duration of [-1, Number.NaN, Infinity, 2_147_483_648]) {
        assert.equal(await handle.terminateAndWait(duration), false);
        assert.equal(handle.terminationRequested?.(), false);
      }
      child.emit("close", 0, null);
      assert.equal(await handle.terminateAndWait(1), true);
      assert.equal(kills, 0);
    },
  );
});

/**
 * 動的条件の検証Caseを検証する。
 *
 * @responsibility 動的条件の検証Caseの合否判定を所有する。
 * @trace ERB-IT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 動的条件の検証Caseの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-002=Direct Boundary: docker-isolation Test Source→対象契約
 */
test(
  "Host Process: 本番共通process: UTF-8標準入力と正常/非0終了を実観測",
  hostProcess,
  async (t) => {
    for (const mode of ["echo", "nonzero"]) {
      const input = mode === "echo" ? "日本語\r\nfixed input\n" : null;
      const handle = startOwnedProcess(
        process.execPath,
        [ownedProcessWorker, mode],
        createOwnedProcessTestEnvironment(),
        input,
      );
      assert.equal(await handle.started(5_000), true);
      t.after(async () => {
        assert.equal(await handle.terminateAndWait(5_000), true);
      });
      const result = await handle.wait(5_000);
      assert.ok(result);
      assert.equal(result.status, mode === "echo" ? 0 : 7);
      assert.equal(result.stdout, input ?? "");
      assert.equal(result.stderr, "");
      assert.equal(result.outputExceeded, false);
      assert.equal(handle.closed(), true);
    }
  },
);

/**
 * 動的条件の検証Caseを検証する。
 *
 * @responsibility 動的条件の検証Caseの合否判定を所有する。
 * @trace ERB-IT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 動的条件の検証Caseの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-002=Direct Boundary: docker-isolation Test Source→対象契約
 */
test(
  "Host Process: 本番共通process: 待機期限は取消ではなく、重複取消後に元実子のcloseを確認",
  hostProcess,
  async (t) => {
    const handle = startOwnedProcess(
      process.execPath,
      [ownedProcessWorker, "leaf"],
      createOwnedProcessTestEnvironment(),
      null,
    );
    t.after(async () => {
      assert.equal(await handle.terminateAndWait(5_000), true);
    });
    assert.equal(await handle.started(5_000), true);
    assert.equal(await handle.wait(10), null);
    assert.equal(handle.closed(), false);
    assert.deepEqual(
      await Promise.all([
        handle.terminateAndWait(5_000),
        handle.terminateAndWait(5_000),
      ]),
      [true, true],
    );
    assert.equal(handle.closed(), true);
    assert.equal((await handle.wait(1))?.signal, "SIGKILL");
    assert.equal(await handle.terminateAndWait(5_000), true);
  },
);

for (const mode of ["stdout-limit", "stderr-limit"]) {
  /**
   * 動的条件の検証Caseを検証する。
   *
   * @responsibility 動的条件の検証Caseの合否判定を所有する。
   * @trace ERB-IT-002
   * @precondition Test Fileが構築するfixtureと入力を使用する。
   * @stimulus 動的条件の検証Caseの対象操作を実行する。
   * @observation 結果、状態、Effectおよび終了後条件を観測する。
   * @oracle Test本文のassertionが期待条件を満たす。
   * @cleanup Test本文または登録済みhookが作成資源を清掃する。
   * @boundary ERB-IT-002=Direct Boundary: docker-isolation Test Source→対象契約
   */
  test(
    `Host Process: 本番共通process: ${mode}は実processを終了し出力保持を制限`,
    hostProcess,
    async (t) => {
      const handle = startOwnedProcess(
        process.execPath,
        [ownedProcessWorker, mode],
        createOwnedProcessTestEnvironment(),
        null,
      );
      t.after(async () => {
        assert.equal(await handle.terminateAndWait(5_000), true);
      });
      const result = await handle.wait(10_000);
      assert.ok(result);
      assert.equal(result.outputExceeded, true);
      assert.ok(Buffer.byteLength(result.stdout) <= STDOUT_LIMIT_BYTES);
      assert.ok(Buffer.byteLength(result.stderr) <= STDERR_LIMIT_BYTES);
      assert.equal(await handle.terminateAndWait(5_000), true);
      assert.equal(handle.closed(), true);
    },
  );
}

/**
 * 動的条件の検証Caseを検証する。
 *
 * @responsibility 動的条件の検証Caseの合否判定を所有する。
 * @trace ERB-IT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 動的条件の検証Caseの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-002=Direct Boundary: docker-isolation Test Source→対象契約
 */
test(
  "Host Process: 本番共通process: 起動失敗はerror結果とcloseを区別して観測",
  hostProcess,
  async (t) => {
    const handle = startOwnedProcess(
      `${ownedProcessWorker}.missing.exe`,
      [],
      createOwnedProcessTestEnvironment(),
      null,
    );
    assert.equal(await handle.started(5_000), false);
    t.after(async () => {
      assert.equal(await handle.terminateAndWait(5_000), true);
    });
    const result = await handle.wait(5_000);
    assert.ok(result);
    assert.equal(result.status, null);
    await waitForCondition(handle.closed);
    assert.equal(handle.closed(), true);
  },
);
