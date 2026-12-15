/**
 * docker-isolation:integration:docker-restart-real-observationの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility 実Docker Desktopの固定CLI実体とCLI・Engine・WSL観測を、明示した実環境だけで確認する。Coordinatorの試験から移管した。
 * @trace ERB-IT-014
 * @level IT
 * @scope docker、restart、real-observation
 * @boundary ERB-IT-014=Related 2 Blocks: Platform Adapter→Docker Desktop／Engine Observer
 */

import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  createDockerProcessEnvironment,
  initializeIsolation,
} from "../../src/docker-cli/environment.ts";
import { acquireDesktopOperations } from "../../src/docker-desktop/command.ts";
import { createDockerRestartMachine } from "../../src/docker-desktop/restart-state.ts";

/**
 * Coordinatorの本番起動と同じ入力（SystemRootとOSのユーザーHome）で分離設定を初期化する。
 * @responsibility 実環境観測の前提となる設定を、上位Packageへ依存せずに作る。
 * @trace ERB-IT-014
 * @returns 初期化済みの分離設定。初期化できなければ試験を失敗させる。
 */
function getIsolationSettings() {
  const settings = initializeIsolation({
    windowsDirectory: process.env.SystemRoot ?? "",
    userHomeDirectory: os.userInfo().homedir,
  });
  assert.ok(settings);
  return settings;
}

/**
 * 中立化した子プロセスから固定Docker CLIの実体と内容を再確認できることを検証する。
 *
 * @responsibility 固定CLI実体の観測と同じ操作内での再照合を確認する。
 * @trace ERB-IT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 中立化した子プロセスで固定CLIの実体を観測して照合する。Dockerは起動しない。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-014=Direct Boundary: Docker Isolation Test Source→実Docker Desktop
 */
test("Docker explicit: 中立化した子プロセスから固定Docker CLIの実体を再確認できる", {
  skip:
    process.platform !== "win32" ||
    process.env.CRDD_REAL_DOCKER_OBSERVATION !== "1",
  timeout: 30_000,
}, () => {
  const parentEnvironment = createDockerProcessEnvironment(
    getIsolationSettings(),
  );
  assert.ok(parentEnvironment);
  const profile = fs.realpathSync.native(os.userInfo().homedir);
  const temporary = fs.realpathSync.native(
    path.join(profile, "AppData", "Local", "Temp"),
  );
  const trustModuleUrl = new URL(
    "../../src/docker-cli/trust.ts",
    import.meta.url,
  ).href;
  const source = [
    `import { observeTrustedDockerCli, verifyTrustedDockerCliSnapshot } from ${JSON.stringify(trustModuleUrl)};`,
    "try{const observed=observeTrustedDockerCli();process.stdout.write(JSON.stringify({status:'completed',sameIdentity:verifyTrustedDockerCliSnapshot(observed)===observed.executablePath,bytesPositive:observed.bytes>0,sha256Length:observed.sha256.length}));}catch(error){process.stdout.write(JSON.stringify({status:'blocked',reason:error instanceof Error?error.message:String(error)}));process.exitCode=2;}",
  ].join("");
  const result = childProcess.spawnSync(
    process.execPath,
    ["--input-type=module", "--eval", source],
    {
      cwd: path.resolve("."),
      env: { ...parentEnvironment, TEMP: temporary, TMP: temporary },
      encoding: "utf8",
      windowsHide: true,
      timeout: 20_000,
    },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.signal, null);
  assert.equal(result.stderr, "");
  assert.deepEqual(JSON.parse(result.stdout), {
    status: "completed",
    sameIdentity: true,
    bytesPositive: true,
    sha256Length: 64,
  });
});

// Explicit, read-only real-environment IT. No stop/start or Provider invocation.
/**
 * Desktop実排他下のCLIとWSL観測を検証する。
 *
 * @responsibility Desktop実排他下のCLIとWSL観測の合否判定を所有する。
 * @trace ERB-IT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Desktop実排他下でCLIとWSLの読取り観測を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Desktop実排他Sessionをcloseする。
 * @boundary ERB-IT-014=Direct Boundary: Docker Isolation Test Source→実Docker Desktop
 */
test("Docker explicit: real Desktop CLI and WSL observation with Desktop operations lock", {
  skip: process.env.CRDD_REAL_DOCKER_OBSERVATION !== "1",
  timeout: 60_000,
}, async (context) => {
  assert.equal(process.platform, "win32");
  const acquired = acquireDesktopOperations(
    getIsolationSettings(),
    new AbortController().signal,
  );
  const session = acquired.operations;
  assert.ok(session);
  try {
    for (let index = 0; index < 3; index += 1) {
      assert.equal(session.verify(), true);
      const status = await session.command("status");
      assert.equal(status.completed, true);
      assert.notEqual(status.status, "unknown");
    }
    const machine = createDockerRestartMachine(
      getIsolationSettings(),
      session,
      () => true,
      new AbortController().signal,
    );
    context.diagnostic("entering composed CLI/Engine/WSL observation");
    const wslState = machine.observeBackendState();
    assert.notEqual(wslState, "unknown");
    context.diagnostic(`observed WSL backend state: ${wslState}`);
    if (process.env.CRDD_EXPECT_NON_WSL_DOCKER_BACKEND === "1")
      assert.equal(
        wslState,
        "stopped",
        "the explicitly selected non-WSL backend profile must keep the Docker WSL distribution stopped",
      );
    assert.equal(
      await machine.observeReady(),
      true,
      "a verified Linux Engine response is ready independently of the optional WSL backend state",
    );
    assert.equal(
      await machine.observeStopped(),
      false,
      "an Engine that answered as ready cannot simultaneously be observed as stopped",
    );
    context.diagnostic("composed observation completed");
  } finally {
    const released = await session.close();
    assert.equal(released, true);
  }
});
