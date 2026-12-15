/**
 * 承認済みの実Docker手動試験が使う、試験側の観測用Docker CLI。
 * @packageDocumentation
 * @responsibility 試験の作成・観測・削除を、固定Pathの公式CLIと空の専用設定だけで発行し、試験中の差替えを拒否する。
 * @trace PRL-IT-013
 * @boundary tests専用。本番のCLI信頼・設定・環境の規則はDocker Isolationが所有し、同Packageの試験が確認する。ここは試験の観測手段の健全性だけを確認する。
 * @effect 呼出し元が渡したDocker CLI要求だけ。Fileは読取りのみ。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DOCKER_CLI_EXECUTABLE =
  "C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe";
const ENDPOINT = "npipe:////./pipe/dockerDesktopLinuxEngine";

/**
 * 固定CLIの実体を観測する。
 * @responsibility 固定Pathの実体・サイズ・時刻・本文Hashを一つの識別へまとめる。
 * @trace PRL-IT-013
 */
function observeExecutable() {
  const root = path.win32.dirname(DOCKER_CLI_EXECUTABLE);
  assert.equal(fs.realpathSync.native(root), root);
  assert.equal(
    fs.realpathSync.native(DOCKER_CLI_EXECUTABLE),
    DOCKER_CLI_EXECUTABLE,
  );
  const directory = fs.lstatSync(root, { bigint: true });
  assert.ok(directory.isDirectory() && !directory.isSymbolicLink());
  const file = fs.lstatSync(DOCKER_CLI_EXECUTABLE, { bigint: true });
  assert.ok(file.isFile() && !file.isSymbolicLink() && file.size > 0n);
  const sha256 = createHash("sha256")
    .update(fs.readFileSync(DOCKER_CLI_EXECUTABLE))
    .digest("hex");
  return [
    directory.dev,
    directory.ino,
    file.dev,
    file.ino,
    file.size,
    file.mtimeNs,
    file.ctimeNs,
    sha256,
  ].join(":");
}

/**
 * 専用設定Directoryの実体を観測する。
 * @responsibility 空の通常Directoryで、Linkや置換がないことを識別へまとめる。
 * @trace PRL-IT-013
 */
function observeConfig(config: string) {
  const metadata = fs.lstatSync(config, { bigint: true });
  assert.ok(metadata.isDirectory() && !metadata.isSymbolicLink());
  assert.equal(fs.realpathSync(config), config);
  assert.deepEqual(fs.readdirSync(config), []);
  return [metadata.dev, metadata.ino, metadata.birthtimeNs].join(":");
}

/**
 * 観測用CLIを開始時の実体へ固定する。
 * @responsibility 以後の各要求の直前に、CLIと設定の実体が開始時と同じことを確認してから発行する。
 * @trace PRL-IT-013
 * @input config: 空の専用設定Directory。windowsDirectory: 子へ渡すWindows所在。
 * @returns 固定実行Pathと、要求ごとの照合付き実行。
 * @failure 実体の差替え・設定の変化・非0終了・stderr出力を例外にする。
 * @boundary 試験側の観測手段。本番の信頼判定の代替ではない。
 */
export function openObservationDockerCli(
  config: string,
  windowsDirectory: string,
) {
  const executableIdentity = observeExecutable();
  const configIdentity = observeConfig(config);
  const environment = Object.freeze({
    SystemRoot: windowsDirectory,
    WINDIR: windowsDirectory,
    DOCKER_CLI_HINTS: "false",
  });
  return Object.freeze({
    executablePath: DOCKER_CLI_EXECUTABLE,
    /** 要求直前の実体照合だけを行う。 @trace PRL-IT-013 */
    verify() {
      assert.equal(observeConfig(config), configIdentity);
      assert.equal(observeExecutable(), executableIdentity);
      return DOCKER_CLI_EXECUTABLE;
    },
    /** 照合後に固定CLIを一回だけ同期実行する。 @trace PRL-IT-013 */
    run(argv: readonly string[]) {
      assert.equal(observeConfig(config), configIdentity);
      assert.equal(observeExecutable(), executableIdentity);
      const result = spawnSync(
        DOCKER_CLI_EXECUTABLE,
        ["--host", ENDPOINT, "--config", config, ...argv],
        {
          shell: false,
          windowsHide: true,
          encoding: "utf8",
          env: environment,
          timeout: 10_000,
          maxBuffer: 1_048_576,
        },
      );
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      assert.equal(result.status, 0);
      assert.equal(result.stderr, "");
      return result;
    },
  });
}
