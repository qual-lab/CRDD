/**
 * Docker Isolationの技術Ownerと固定Imageを実Windows Dockerで確認する。
 *
 * @packageDocumentation
 * @responsibility 固定CLIと本番の共通入口による実資源の構成と回収、公式助言Imageの版・Hashを観測する。
 * @trace ERB-IT-002
 * @trace ERB-IT-031
 * @level IT
 * @scope 実Dockerの借用Mount・Executor用Container、公式Imageの版・Hash。AI依頼・認証・Desktop修復は含めない。
 * @boundary Host Process→Docker Engine→資源不存在。`Docker explicit:`は通常回帰では実行しない。
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import buildInputs from "../../images/build-inputs.json" with { type: "json" };
import {
  createDockerProcessEnvironment,
  dockerCliConfigPath,
  dockerCliFixedDirectory,
  initializeIsolation,
  type IsolationSettings,
} from "../../src/docker-cli/environment.ts";
import {
  observeTrustedDockerCli,
  verifyTrustedDockerCliSnapshot,
} from "../../src/docker-cli/trust.ts";
import {
  DIAGNOSTIC_IMAGE,
  describeDockerProviderAssets,
  describeIsolationConfiguration,
} from "../../src/image/assets.ts";
import type { IsolationMount } from "../../src/execution/types.ts";
import {
  buildWorkspaceSubmoduleMountPair,
  executeIsolation,
  inspectIsolation,
  type IsolationCommandResult,
  type IsolationRequest,
  prepareIsolation,
  type ResourceSnapshot,
} from "../../src/index.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

type CliCompletion = Readonly<{
  status: number | null;
  signal: string | null;
  error?: unknown;
}>;
type AdviceImageReading = Readonly<{
  result: CliCompletion & Readonly<{ stdout: string; stderr: string }>;
  imageId: string;
}>;
/**
 * 実Windows Docker試験の隔離設定を現在のHostから初期化する。
 * @responsibility 本番の起動側と同じ所在（Windows所在・利用者Home・任意のDesktop管理）だけを渡す。
 * @trace ERB-IT-002
 * @precondition `Docker explicit:`の試験からだけ呼ぶ。
 * @returns 初期化済み設定。不成立は例外。
 * @effect 所在のFilesystem観測だけ。
 * @boundary 試験側の設定構築。初期化の検査はDocker Isolationの初期化処理が所有する。
 */
function hostIsolationSettings(): IsolationSettings {
  const windows = process.platform === "win32";
  const settings = initializeIsolation({
    ...(windows && { windowsDirectory: process.env.SystemRoot ?? "" }),
    userHomeDirectory: os.userInfo().homedir,
    ...(windows && process.env.LOCALAPPDATA
      ? { desktop: { userDataDirectory: process.env.LOCALAPPDATA } }
      : {}),
  });
  assert.ok(settings, "isolation_settings_unavailable");
  return settings;
}

/**
 * 未作成の設定パスが実Windows CLIで個人設定を上書きしないことを確認する。
 * @responsibility 合成した個人設定を読む正対照と、固定先を明示して読まない場合を比較する。
 * @trace ERB-IT-002
 * @boundary Docker CLIのローカル設定読取り。Engine・実資格や通常の個人設定は読まず、資源を作らない。
 */
test("Docker explicit: Windows CLIは未作成の固定設定先から個人設定に戻らない", {
  skip: process.platform !== "win32",
  timeout: 30_000,
}, (t) => {
  const root = createRepositoryTestDirectory("docker-config-fallback-");
  t.after(root.cleanup);
  const marker = "crdd-config-synthetic";
  fs.writeFileSync(
    path.join(root.path, "config.json"),
    JSON.stringify({ currentContext: marker }),
    { flag: "wx" },
  );
  const snapshot = observeTrustedDockerCli();
  const fixed = dockerCliConfigPath(snapshot.executablePath);
  const assertAbsent = () =>
    assert.throws(() => fs.lstatSync(fixed), { code: "ENOENT" });
  assertAbsent();
  const env = {
    ...createDockerProcessEnvironment(hostIsolationSettings()),
    DOCKER_CONFIG: root.path,
  };
  const showContext = (args: string[]) => {
    const result = spawnSync(
      verifyTrustedDockerCliSnapshot(snapshot),
      [...args, "context", "show"],
      {
        env,
        cwd: dockerCliFixedDirectory(env),
        shell: false,
        windowsHide: true,
        encoding: "utf8",
        timeout: 5_000,
        maxBuffer: 16_384,
      },
    );
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0);
    assert.equal(result.stderr, "");
    return result.stdout.trim();
  };
  assert.equal(showContext([]), marker);
  assert.equal(showContext(["--config", fixed]), "default");
  assertAbsent();
});

/**
 * 固定設定先を使う本番Docker入口の実行・照会・回収を一資源で確認する。
 * @responsibility 作成で受領したIDを同期観測と終了後の明示不存在に結び付ける。
 * @trace ERB-IT-002
 * @boundary 固定Linux Engineに内部ネットワーク一つだけを作る。コンテナ、資格、イメージ取得、外部通信なし。
 */
test("Docker explicit: 未作成の固定設定先で内部ネットワークを作成・観測・回収する", {
  skip: process.platform !== "win32",
  timeout: 100_000,
}, async (t) => {
  const settings = hostIsolationSettings();
  const fixed = dockerCliConfigPath(observeTrustedDockerCli().executablePath);
  const assertAbsent = () =>
    assert.throws(() => fs.lstatSync(fixed), { code: "ENOENT" });
  assertAbsent();
  const root = createRepositoryTestDirectory("docker-fixed-config-network-");
  const nonce = randomBytes(12).toString("hex");
  const name = `crdd-config-probe-${nonce}`;
  const ownershipLabel = `crdd.docker-isolation.config-probe=${nonce}`;
  const cleanup = {
    cleanupOrder: ["internal"],
    setupTimeoutMs: 20_000,
    unreceiptedAbsence: "observe",
    verifyLabelAbsence: true,
  } as const;
  const observe = (resources: ResourceSnapshot) => {
    const result = inspectIsolation(
      { ...cleanup, resources, previouslyAbsent: [] },
      settings,
    );
    assert.equal(result.status, "completed");
    assert.equal(result.configCleanupConfirmed, true);
    return result.resources[0];
  };
  const confirmReceipt = (resources: ResourceSnapshot) => {
    const entry = resources.resources[0];
    assert.ok(entry);
    assert.equal(entry?.key, "internal");
    const identity = entry.identity;
    assert.equal(identity.kind, "network");
    assert.equal(identity.name, name);
    assert.equal(identity.ownershipLabel, ownershipLabel);
    assert.match(identity.dockerId ?? "", /^[a-f0-9]{64}$/u);
    fs.writeFileSync(
      path.join(root.path, "receipt.json"),
      JSON.stringify(identity),
      { flag: "wx" },
    );
  };
  let retained = false;
  try {
    const prepared = prepareIsolation(
      {
        ...cleanup,
        resources: [
          {
            kind: "network",
            key: "internal",
            name,
            ownershipLabel,
            internal: true,
          },
        ],
        steps: [
          {
            key: "create_internal",
            action: "create",
            resource: "internal",
            timeoutMs: 20_000,
          },
        ],
      },
      settings,
    );
    assert.ok(prepared);
    retained = true;
    let observedDockerId: string | null = null;
    const result = await executeIsolation(prepared, {
      onCreated: (_step, resources) => {
        confirmReceipt(resources);
        const entry = observe(resources);
        assert.equal(entry?.observation, "present");
        assert.ok(entry);
        assert.match(entry.dockerId ?? "", /^[a-f0-9]{64}$/u);
        observedDockerId = entry.dockerId;
      },
      onResourceIdentified: (key, resources) => {
        assert.equal(key, "internal");
        confirmReceipt(resources);
      },
    }).completion;
    assert.equal(result.cleanup.confirmed, true);
    assert.equal(result.processTerminationConfirmed, true);
    retained = false;
    assert.equal(result.failure, null);
    assert.ok(observedDockerId);
    assert.equal(
      result.resources.resources[0]?.identity.dockerId,
      observedDockerId,
    );
    assert.equal(observe(result.resources)?.observation, "absent");
    assertAbsent();
  } finally {
    if (retained) t.diagnostic(`回収未確認: ${name} (${root.path})`);
    else root.cleanup();
  }
});

/**
 * Dockerの標準機能だけで、書込み可能な作業ツリーの保護先を覆う。
 * @responsibility フォルダは読取り専用の空tmpfs、ファイルは自身の読取り専用bind又は空ファイルで覆い、本番の準備・作成直後の構成照合・回収を通す。
 * @trace ERB-IT-002
 * @precondition 固定の診断用Python Imageがローカルにある。無ければ取得せず失敗する。
 * @stimulus Direct（`.git`フォルダ・二種類の子）、Isolation（`.git`ファイル）、レビュー役の覆いを順に一回ずつ実行する。
 * @observation Container内の読取り・書込み結果、作成直後の構成照合、終了後のHost側の元データ、回収結果。
 * @oracle 覆いは書込み不可で、覆ったフォルダは空、`.git`ファイルは元の一行だけが見え、通常の作業ツリーは書ける。元データは不変で資源は回収済み。
 * @cleanup 本番の回収で資源の不存在を確認し、試験領域を消す。回収未確認なら領域を残して報告する。
 * @boundary ローカルのLinux Engine専用。固定Pythonだけを実行し、AI・資格・Pull・外部通信・イメージの作成は使わない。
 */
test("Docker explicit: 読取り専用tmpfsと自身の読取り専用bindで作業ツリーの保護先だけを覆う", {
  skip: process.platform !== "win32",
  timeout: 180_000,
}, async (t) => {
  const settings = hostIsolationSettings();
  const config = dockerCliConfigPath(observeTrustedDockerCli().executablePath);
  const assertConfigAbsent = () =>
    assert.throws(() => fs.lstatSync(config), { code: "ENOENT" });
  assertConfigAbsent();
  const directory = createRepositoryTestDirectory("docker-standard-masks-");
  const root = directory.path;
  let retained = false;
  t.after(() => {
    if (retained) t.diagnostic(`回収未確認: ${root}`);
    else directory.cleanup();
  });
  const write = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, { flag: "wx" });
  };
  /** 作業ツリーの一つを作り、Host側の元データを返す。 */
  const tree = (name: string, gitKind: "directory" | "file") => {
    const work = path.join(root, name);
    if (gitKind === "directory") write(path.join(work, ".git", "HEAD"), "ref");
    else write(path.join(work, ".git"), "gitdir: ../outside/worktrees/x\n");
    write(path.join(work, ".crdd", "state.json"), "{}");
    write(path.join(work, "source.txt"), "source");
    return work;
  };
  const program = (lines: readonly string[]) =>
    [
      "from pathlib import Path",
      "import errno",
      "work = Path('/work')",
      "def denied(target):",
      "    try:",
      "        Path(target).write_text('forbidden')",
      "    except OSError as error:",
      "        assert error.errno in (errno.EROFS, errno.EACCES, errno.EPERM), error",
      "    else:",
      "        raise AssertionError(f'writable: {target}')",
      "def empty_dir(target):",
      "    target = Path(target)",
      "    assert target.is_dir() and list(target.iterdir()) == [], target",
      "    denied(target / 'write-probe')",
      ...lines,
      "print('standard-masks-ok')",
    ].join("\n");
  const run = async (
    label: string,
    mounts: IsolationMount[],
    lines: readonly string[],
  ) => {
    const nonce = randomBytes(12).toString("hex");
    const request: IsolationRequest = {
      resources: [
        {
          kind: "container",
          key: "probe",
          name: `crdd-mask-probe-${nonce}`,
          ownershipLabel: `crdd.docker-isolation.mask-probe=${nonce}`,
          image: DIAGNOSTIC_IMAGE,
          argv: ["-I", "-B", "-c", program(lines)],
          environment: {},
          mounts,
          network: null,
          networkAlias: null,
          user: "65532:65532",
          workingDirectory: "/work",
          entrypoint: "python",
          tmpfsBytes: null,
          interactive: false,
          tty: false,
          init: false,
          seccomp: null,
        },
      ],
      steps: [
        {
          key: "create_probe",
          action: "create",
          resource: "probe",
          timeoutMs: 20_000,
        },
        {
          key: "run_probe",
          action: "run",
          resource: "probe",
          mode: "captured",
          stdin: null,
          timeoutMs: 40_000,
          stdoutLimitBytes: 65_536,
          stderrLimitBytes: 65_536,
          acceptedExitCodes: [0],
          deadlineOrigin: "started",
        },
      ],
      cleanupOrder: ["probe"],
      setupTimeoutMs: 20_000,
      unreceiptedAbsence: "observe",
      verifyLabelAbsence: true,
    };
    const prepared = prepareIsolation(request, settings);
    assert.ok(prepared, `${label}: preparation_rejected`);
    retained = true;
    let observed: IsolationCommandResult["observation"] | null = null;
    const result = await executeIsolation(prepared, {
      onCompleted: (step, completed) => {
        if (step.key === "run_probe") observed = completed.observation;
      },
    }).completion;
    const cleaned =
      result.cleanup.confirmed &&
      result.cleanup.observations.every(
        ({ observation }) => observation !== "unknown",
      );
    if (cleaned) retained = false;
    assert.equal(result.failure, null, `${label}: ${result.failure?.reason}`);
    assert.equal(cleaned, true, `${label}: cleanup_unconfirmed`);
    const output = observed as IsolationCommandResult["observation"] | null;
    assert.equal(output?.status, 0, `${label}: ${output?.stderr}`);
    assert.equal(output?.stdout.trim(), "standard-masks-ok");
    t.diagnostic(`${label}: ok`);
  };

  // Direct：`.git`フォルダ、`.git`フォルダの子と`.git`ファイルの子。
  const direct = tree("direct", "directory");
  write(path.join(direct, "vendor", "folder", ".git", "config"), "child");
  write(path.join(direct, "vendor", "folder", "a.txt"), "a");
  write(
    path.join(direct, "vendor", "file", ".git"),
    "gitdir: ../../.git/modules/file\n",
  );
  write(path.join(direct, "vendor", "file", "b.txt"), "b");
  const folderPair = buildWorkspaceSubmoduleMountPair(
    direct,
    "vendor/folder",
    "directory",
  );
  const filePair = buildWorkspaceSubmoduleMountPair(
    direct,
    "vendor/file",
    "file",
  );
  assert.ok(folderPair && filePair);
  await run(
    "direct",
    [
      { source: direct, target: "/work", readOnly: false },
      { kind: "tmpfs", target: "/work/.git" },
      { kind: "tmpfs", target: "/work/.crdd" },
      ...folderPair,
      ...filePair,
    ],
    [
      "empty_dir(work / '.git')",
      "empty_dir(work / '.crdd')",
      "assert (work / 'source.txt').read_text() == 'source'",
      "(work / 'output.txt').write_text('writable')",
      "assert (work / 'vendor/folder/a.txt').read_text() == 'a'",
      "denied(work / 'vendor/folder/new.txt')",
      "empty_dir(work / 'vendor/folder/.git')",
      "assert (work / 'vendor/file/b.txt').read_text() == 'b'",
      "denied(work / 'vendor/file/new.txt')",
      "assert (work / 'vendor/file/.git').read_text() == 'gitdir: ../../.git/modules/file\\n'",
      "denied(work / 'vendor/file/.git')",
    ],
  );
  assert.equal(
    fs.readFileSync(path.join(direct, ".git", "HEAD"), "utf8"),
    "ref",
  );
  assert.deepEqual(fs.readdirSync(path.join(direct, ".git")), ["HEAD"]);
  assert.deepEqual(fs.readdirSync(path.join(direct, ".crdd")), ["state.json"]);
  assert.equal(
    fs.readFileSync(path.join(direct, "output.txt"), "utf8"),
    "writable",
  );
  assert.deepEqual(
    fs.readdirSync(path.join(direct, "vendor", "folder")).sort(),
    [".git", "a.txt"],
  );
  assert.deepEqual(
    fs.readdirSync(path.join(direct, "vendor", "folder", ".git")),
    ["config"],
  );
  assert.equal(
    fs.readFileSync(path.join(direct, "vendor", "file", ".git"), "utf8"),
    "gitdir: ../../.git/modules/file\n",
  );

  // Isolation：作業ツリーの`.git`はファイル。自身を読取り専用で重ね、一行は見える。
  const isolated = tree("isolated", "file");
  await run(
    "isolation",
    [
      { source: isolated, target: "/work", readOnly: false },
      {
        source: path.join(isolated, ".git"),
        target: "/work/.git",
        readOnly: true,
      },
      { kind: "tmpfs", target: "/work/.crdd" },
    ],
    [
      "assert (work / '.git').read_text() == 'gitdir: ../outside/worktrees/x\\n'",
      "denied(work / '.git')",
      "empty_dir(work / '.crdd')",
      "(work / 'output.txt').write_text('writable')",
    ],
  );
  assert.equal(
    fs.readFileSync(path.join(isolated, ".git"), "utf8"),
    "gitdir: ../outside/worktrees/x\n",
  );
  assert.deepEqual(fs.readdirSync(path.join(isolated, ".crdd")), [
    "state.json",
  ]);
  assert.equal(
    fs.readFileSync(path.join(isolated, "output.txt"), "utf8"),
    "writable",
  );

  // レビュー役：フォルダは空tmpfs、ファイルは一つの空ファイルで覆う。
  const reviewer = tree("reviewer", "directory");
  write(path.join(reviewer, "secrets", "key"), "secret");
  write(path.join(reviewer, "config", ".env"), "SECRET=1");
  const emptyMask = path.join(root, "reviewer-file-mask");
  write(emptyMask, "");
  await run(
    "reviewer",
    [
      { source: reviewer, target: "/work", readOnly: true },
      { kind: "tmpfs", target: "/work/.git" },
      { kind: "tmpfs", target: "/work/.crdd" },
      { kind: "tmpfs", target: "/work/secrets" },
      { source: emptyMask, target: "/work/config/.env", readOnly: true },
    ],
    [
      "empty_dir(work / '.git')",
      "empty_dir(work / 'secrets')",
      "assert (work / 'config/.env').read_bytes() == b''",
      "denied(work / 'config/.env')",
      "assert (work / 'source.txt').read_text() == 'source'",
      "denied(work / 'output.txt')",
    ],
  );
  assert.equal(
    fs.readFileSync(path.join(reviewer, "secrets", "key"), "utf8"),
    "secret",
  );
  assert.equal(
    fs.readFileSync(path.join(reviewer, "config", ".env"), "utf8"),
    "SECRET=1",
  );
  assert.equal(fs.statSync(emptyMask).size, 0);
  assertConfigAbsent();
});

/**
 * 公式配置物の二つの観測を同じ実Imageへ結合する。
 * @responsibility 通常入口の版表示と別の三実行物Hashを混同せず判定する。
 * @trace ERB-IT-031
 * @precondition 観測は認証情報のない固定版表示とHash専用Processから取得する。
 * @stimulus 元終了値・Signal・出力上限と本文、両Containerの実Image IDを渡す。
 * @observation 版、三Hash、Image一致、元Warning。
 * @oracle 公式配布Identityに完全一致し、警告を消去しない。
 * @cleanup N/A: 純粋判定で資源を取得しない。
 * @boundary ERB-IT-031=固定Imageの二観測から試験結果への投影。
 */
function assertAdviceImageObservation(
  version: AdviceImageReading["result"],
  hashes: AdviceImageReading["result"],
  versionImageId: string,
  hashesImageId: string,
) {
  const expected = {
    ...buildInputs.codex.identity,
    ...buildInputs.codex.adviceIdentity,
    ...describeDockerProviderAssets("codex").alternateIdentity,
  };
  for (const result of [version, hashes]) {
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0);
    assert.equal(result.signal, null);
    assert.ok(Buffer.byteLength(result.stdout, "utf8") <= 16_384);
    assert.ok(Buffer.byteLength(result.stderr, "utf8") <= 16_384);
  }
  assert.equal(versionImageId, expected.fixedImageDigest);
  assert.equal(hashesImageId, versionImageId);
  assert.equal(version.stdout.trim(), `codex-cli ${expected.exactVersion}`);
  const observed: unknown = JSON.parse(hashes.stdout);
  assert.deepEqual(observed, {
    [expected.executablePath]: expected.binarySha256,
    [expected.hostExecutablePath]: expected.hostBinarySha256,
    [expected.bwrapBinaryPath]: expected.bwrapBinarySha256,
  });
  return Object.freeze({
    imageId: versionImageId,
    exactVersion: expected.exactVersion,
    versionWarnings: version.stderr,
    hashProbeWarnings: hashes.stderr,
  });
}

/**
 * 二つの観測が揃い、一次失敗も回収失敗もない場合だけ配布Identityを検証する。
 * @trace ERB-IT-031
 * @boundary 失敗を持つ観測は読まず、資源や実Hostへはアクセスしない。
 */
function summarizeAdviceImageObservation(
  observations: readonly AdviceImageReading[],
  primaryFailure: unknown,
  cleanupFailure: unknown,
) {
  if (primaryFailure !== null || cleanupFailure !== null) return null;
  assert.equal(observations.length, 2);
  const [version, hashes] = observations;
  assert.ok(version && hashes);
  return assertAdviceImageObservation(
    version.result,
    hashes.result,
    version.imageId,
    hashes.imageId,
  );
}

/**
 * 配布観測の版・Hash・Image・Warningの対応を反証する。
 * @responsibility 部分成功や出力欠測を公式配置物成立へ変換しない。
 * @trace ERB-IT-031
 * @precondition メモリ上の固定観測だけを使う。
 * @stimulus 版・各Hash・項目数・Image・終了値・Signal・JSON・容量を変える。
 * @observation 拒否と警告の厳密保持。
 * @oracle 各単独故障を拒否し、警告ありの正常観測はそのまま返す。
 * @cleanup N/A: Process・Filesystem・Docker操作なし。
 * @boundary ERB-IT-031=実境界試験の判定部分だけ。実Imageの存在は証明しない。
 */
test("公式助言Imageの観測Oracleは三Hash・版・実Imageと警告を分離する", () => {
  const identity = {
    ...buildInputs.codex.identity,
    ...buildInputs.codex.adviceIdentity,
    ...describeDockerProviderAssets("codex").alternateIdentity,
  };
  const values: Record<string, string> = {
    [identity.executablePath]: identity.binarySha256,
    [identity.hostExecutablePath]: identity.hostBinarySha256,
    [identity.bwrapBinaryPath]: identity.bwrapBinarySha256,
  };
  const version = {
    status: 0,
    signal: null,
    error: undefined,
    stdout: `codex-cli ${identity.exactVersion}\n`,
    stderr: "fixture version warning\n",
  };
  const hashes = {
    ...version,
    stdout: JSON.stringify(values),
    stderr: "fixture hash warning\n",
  };
  const actual = summarizeAdviceImageObservation(
    [
      { result: version, imageId: identity.fixedImageDigest },
      { result: hashes, imageId: identity.fixedImageDigest },
    ],
    null,
    null,
  );
  assert.ok(actual);
  assert.equal(actual.versionWarnings, version.stderr);
  assert.equal(actual.hashProbeWarnings, hashes.stderr);
  for (const key of Object.keys(values)) {
    const missing = { ...values };
    delete missing[key];
    for (const wrong of [missing, { ...values, [key]: "0".repeat(64) }])
      assert.throws(() =>
        assertAdviceImageObservation(
          version,
          { ...hashes, stdout: JSON.stringify(wrong) },
          identity.fixedImageDigest,
          identity.fixedImageDigest,
        ),
      );
  }
  for (const result of [
    { ...version, stdout: "codex-cli 0.0.0\n" },
    { ...version, status: 1 },
    { ...version, signal: "SIGTERM" },
    { ...version, error: new Error("probe failed") },
    { ...version, stderr: "x".repeat(16_385) },
  ])
    assert.throws(() =>
      assertAdviceImageObservation(
        result,
        hashes,
        identity.fixedImageDigest,
        identity.fixedImageDigest,
      ),
    );
  for (const stdout of [
    "",
    "{}\n{}",
    "null",
    "[]",
    JSON.stringify({ ...values, extra: "0".repeat(64) }),
    "x".repeat(16_385),
  ])
    assert.throws(() =>
      assertAdviceImageObservation(
        version,
        { ...hashes, stdout },
        identity.fixedImageDigest,
        identity.fixedImageDigest,
      ),
    );
  for (const result of [
    { ...hashes, status: null },
    { ...hashes, signal: "SIGTERM" },
    { ...hashes, error: new Error("probe failed") },
    { ...hashes, stderr: "x".repeat(16_385) },
  ])
    assert.throws(() =>
      assertAdviceImageObservation(
        version,
        result,
        identity.fixedImageDigest,
        identity.fixedImageDigest,
      ),
    );
  for (const [first, second] of [
    [`sha256:${"0".repeat(64)}`, identity.fixedImageDigest],
    [identity.fixedImageDigest, `sha256:${"0".repeat(64)}`],
  ]) {
    assert.ok(first && second);
    assert.throws(() =>
      assertAdviceImageObservation(version, hashes, first, second),
    );
  }
});

/**
 * 公式Imageの通常起動と三実行物Hashを実Image IDで結合する。
 * @responsibility 配布Identityと実配置物、隔離構成、終了後不存在を一組で検証する。
 * @trace ERB-IT-031
 * @precondition 通常起動済みEngineと既存固定Image。別途人間が実行を許可する。
 * @stimulus 通常entrypointの版表示とHash専用Pythonを二Containerで順次実行する。
 * @observation 実Image、構成、版、三Hash、終了値と有界Warning。
 * @oracle 固定Identity完全一致、none・非root・readonly・Host mountなし、元ID回収と不存在。
 * @cleanup 各Containerは元ID・名前・Label・固定構成を再確認して回収する。不明createは名前だけで削除しない。
 * @boundary 固定Imageの局所起動。認証・AI依頼・再Build・Host機能・助言成立は対象外。
 */
test("Docker explicit: 公式助言Imageの版と三Hashを実配置物で確認する", {
  timeout: 120_000,
}, () => {
  const expected = {
    ...buildInputs.codex.identity,
    ...buildInputs.codex.adviceIdentity,
    ...describeDockerProviderAssets("codex").alternateIdentity,
  };
  const snapshot = observeTrustedDockerCli();
  const environment = createDockerProcessEnvironment(hostIsolationSettings());
  const root = createRepositoryTestDirectory("advice-image-host-");
  const directory = root.path;
  const label = `crdd.docker-isolation.distribution=${randomBytes(16).toString("hex")}`;
  const [labelKey, labelValue] = label.split("=");
  assert.ok(labelKey && labelValue);
  const record = path.join(directory, "resources.json");
  const resources: { name: string; id: string | null; removed: boolean }[] = [];
  let primaryFailure: unknown = null;
  let cleanupFailure: unknown = null;
  let summary: ReturnType<typeof assertAdviceImageObservation> | null = null;
  const observations: AdviceImageReading[] = [];
  const hashScript = [
    "import hashlib,json,sys",
    "result={}",
    "for name in json.loads(sys.argv[1]):",
    " with open(name,'rb') as stream:",
    "  result[name]=hashlib.file_digest(stream,'sha256').hexdigest()",
    "print(json.dumps(result,sort_keys=True))",
  ].join("\n");
  /**
   * 固定Docker CLIを同じsnapshot・最小環境で呼ぶ。
   * @responsibility 試験のProcess要求を有界にし出所を毎回確認する。
   * @trace ERB-IT-031
   * @precondition argvは本Caseが構築する固定用途だけ。
   * @stimulus 元CLIへ引数を配列で渡す。
   * @observation 終了値・Signal・error・有界出力。
   * @oracle shellを使わず、返却後も元実体を検証する。
   * @cleanup 同期子Processの終了後に返る。不明時は失敗として保持する。
   * @boundary Hostから固定Engineへの試験専用呼出し。
   */
  const docker = (argv: string[]) => {
    const result = spawnSync(
      verifyTrustedDockerCliSnapshot(snapshot),
      ["--host", "npipe:////./pipe/dockerDesktopLinuxEngine", ...argv],
      {
        env: environment,
        encoding: "utf8",
        shell: false,
        windowsHide: true,
        timeout: 20_000,
        maxBuffer: 65_536,
      },
    );
    verifyTrustedDockerCliSnapshot(snapshot);
    return result;
  };
  /**
   * CLIの完了結果を明示的に検証する。
   * @responsibility error・Signal・未終了を正常終了へ丸めない。
   * @trace ERB-IT-031
   * @precondition 同じ試験CLIの元結果。
   * @stimulus 終了値と出力を読む。
   * @observation 正常終了時の本文。
   * @oracle errorなし・Signalなし・終了値0のみ受理する。
   * @cleanup N/A: Processを作成しない。
   * @boundary 試験Process結果の純粋判定。
   */
  const completed = (result: ReturnType<typeof docker>) => {
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0);
    return result.stdout;
  };
  /**
   * 元createと現在ContainerのIdentity・隔離構成を照合する。
   * @responsibility 名前やLabel単独の回収を禁止する。
   * @trace ERB-IT-031
   * @precondition 完全な元IDと元引数を持つ。
   * @stimulus 元IDをinspectする。
   * @observation 実Image・名前・Label・User・Entrypoint・Cmd・隔離設定。
   * @oracle 本Caseの固定構成全体に一致する。
   * @cleanup N/A: 読取りのみ。
   * @boundary 実Containerの現在構成と試験所有の照合。
   */
  const inspect = (
    id: string,
    name: string,
    argv: string[],
    hashProbe: boolean,
  ) => {
    const values = JSON.parse(completed(docker(["container", "inspect", id])));
    assert.equal(values.length, 1);
    const value = values[0];
    assert.equal(value.Id, id);
    assert.equal(value.Name, `/${name}`);
    assert.equal(value.Image, expected.fixedImageDigest);
    assert.equal(value.Config.Labels[labelKey], labelValue);
    assert.equal(value.Config.User, "65534:65534");
    assert.equal(value.Config.WorkingDir, "/work");
    assert.deepEqual(value.Config.Entrypoint, [
      hashProbe ? "/usr/local/bin/python3" : expected.executablePath,
    ]);
    assert.deepEqual(value.Config.Cmd, argv);
    assert.equal(value.HostConfig.NetworkMode, "none");
    assert.equal(value.HostConfig.ReadonlyRootfs, true);
    assert.equal(value.HostConfig.Privileged, false);
    assert.deepEqual(value.HostConfig.CapDrop, ["ALL"]);
    assert.deepEqual(value.HostConfig.SecurityOpt, ["no-new-privileges"]);
    assert.deepEqual(value.Mounts, []);
    return value;
  };
  try {
    const images = JSON.parse(
      completed(docker(["image", "inspect", expected.fixedImageDigest])),
    );
    assert.equal(images.length, 1);
    assert.equal(images[0].Id, expected.fixedImageDigest);
    assert.deepEqual(images[0].Config.Entrypoint, [expected.executablePath]);
    assert.equal(images[0].Config.User, "65534:65534");
    assert.equal(images[0].Config.WorkingDir, "/work");
    for (const hashProbe of [false, true]) {
      const name = `crdd-image-${randomBytes(12).toString("hex")}`;
      const resource = { name, id: null as string | null, removed: false };
      resources.push(resource);
      fs.writeFileSync(
        record,
        JSON.stringify({
          imageId: expected.fixedImageDigest,
          label,
          resources,
        }),
      );
      const argv = hashProbe
        ? [
            "-c",
            hashScript,
            JSON.stringify([
              expected.executablePath,
              expected.hostExecutablePath,
              expected.bwrapBinaryPath,
            ]),
          ]
        : ["--version"];
      try {
        const created = docker([
          "create",
          "--pull=never",
          "--network=none",
          "--read-only",
          "--cap-drop=ALL",
          "--security-opt=no-new-privileges",
          "--user=65534:65534",
          "--workdir=/work",
          "--name",
          name,
          "--label",
          label,
          ...(hashProbe ? ["--entrypoint", "/usr/local/bin/python3"] : []),
          expected.fixedImageDigest,
          ...argv,
        ]);
        if (/^[a-f0-9]{64}$/u.test(created.stdout.trim()))
          resource.id = created.stdout.trim();
        fs.writeFileSync(
          record,
          JSON.stringify({
            imageId: expected.fixedImageDigest,
            label,
            resources,
          }),
        );
        completed(created);
        assert.ok(resource.id);
        const before = inspect(resource.id, name, argv, hashProbe);
        assert.equal(before.State.Running, false);
        const result = docker(["start", "--attach", resource.id]);
        const after = inspect(resource.id, name, argv, hashProbe);
        assert.equal(after.State.Running, false);
        assert.equal(after.State.ExitCode, 0);
        observations.push({ result, imageId: after.Image });
      } catch (error) {
        primaryFailure = error;
      } finally {
        if (resource.id) {
          try {
            inspect(resource.id, name, argv, hashProbe);
            assert.equal(
              completed(
                docker(["container", "rm", "--force", resource.id]),
              ).trim(),
              resource.id,
            );
            for (const filters of [
              [`id=${resource.id}`],
              [`name=^/${name}$`],
              [`label=${label}`],
            ]) {
              assert.equal(
                completed(
                  docker([
                    "container",
                    "ls",
                    "--all",
                    "--no-trunc",
                    ...filters.flatMap((filter) => ["--filter", filter]),
                    "--format",
                    "{{.ID}}",
                  ]),
                ).trim(),
                "",
              );
            }
            resource.removed = true;
          } catch (error) {
            cleanupFailure = error;
          }
        }
        fs.writeFileSync(
          record,
          JSON.stringify({
            imageId: expected.fixedImageDigest,
            label,
            resources,
          }),
        );
      }
      if (primaryFailure || cleanupFailure) break;
    }
    summary = summarizeAdviceImageObservation(
      observations,
      primaryFailure,
      cleanupFailure,
    );
  } catch (error) {
    primaryFailure ??= error;
  } finally {
    // Containerの明示不存在をすべて確認した場合だけ自作Rootを処置する。
    if (resources.every((resource) => resource.removed)) {
      try {
        root.cleanup();
      } catch (error) {
        cleanupFailure ??= error;
      }
    }
  }
  if (primaryFailure !== null || cleanupFailure !== null) {
    process.stdout.write(
      `${JSON.stringify({ contract: "crdd-coordinator/advice-image-observation", status: "blocked", primaryFailureObserved: primaryFailure !== null, cleanupFailureObserved: cleanupFailure !== null, exactResources: resources, providerRequestIssued: false, authenticationUsed: false })}\n`,
    );
    if (primaryFailure !== null) throw primaryFailure;
    throw cleanupFailure;
  }
  assert.ok(summary);
  assert.ok(resources.every((resource) => resource.removed));
  process.stdout.write(
    `${JSON.stringify({ contract: "crdd-coordinator/advice-image-observation", status: "completed", ...summary, threeHashesVerified: true, containersAbsent: true, rootCleanupConfirmed: true, providerRequestIssued: false, authenticationUsed: false })}\n`,
  );
});

/**
 * 一次失敗・回収失敗がある場合に配布物の観測判定を実行しない。
 * @trace ERB-IT-031
 * @boundary 実機検証器と同じ関数を有限の観測で呼び、実Dockerは使わない。
 */
test("公式助言Image試験器は一次と清掃の失敗を別々に保持する", () => {
  let reads = 0;
  const unread = new Proxy<AdviceImageReading[]>([], {
    get() {
      reads++;
      throw new Error("失敗後に観測を読み取らない");
    },
  });
  const primary = new Error("primary fixture");
  const cleanup = new Error("cleanup fixture");
  for (const [failure, recovery] of [
    [primary, null],
    [null, cleanup],
    [primary, cleanup],
  ])
    assert.equal(
      summarizeAdviceImageObservation(unread, failure, recovery),
      null,
    );
  assert.equal(reads, 0);
  assert.throws(() => summarizeAdviceImageObservation([], null, null));
});

type StartupProbeResource = { id: string | null; removed: boolean };
type StartupProbeRemoval = Readonly<{
  remove: (id: string) => void;
  inspectAfterRemoval: (
    id: string,
  ) => CliCompletion & Readonly<{ stderr: string }>;
}>;
type StartupProbeReport = Readonly<{
  contract: "crdd/codex-offline-mount-probe";
  image: string;
  observations: readonly Record<string, unknown>[];
  primaryFailure: string | null;
  cleanupFailure: string | null;
  resourcesRemoved: boolean;
  externalAiRequested: false;
  credentialsMounted: false;
  fullE2eVerified: false;
  rootRemoved: boolean;
}>;

/**
 * CLIの終了とContainerの停止が揃った場合だけ通常経路の回収を行う。
 * @trace ERB-IT-031
 * @boundary 後続の回収は元資源に結合した呼出し元が持つ。終了不明なら呼ばない。
 */
function removeCompletedStartupProbe(
  result: CliCompletion,
  resource: StartupProbeResource,
  running: unknown,
  effects: StartupProbeRemoval,
) {
  assert.equal(result.error, undefined, "probe_start_observation_error");
  assert.equal(result.signal, null, "probe_start_signalled");
  assert.ok(Number.isInteger(result.status), "probe_exit_unobserved");
  removeStoppedStartupProbe(resource, running, effects);
}

/**
 * 元のContainerの明示停止を要求し、正常に終わった不存在照会だけを回収の根拠にする。
 * @trace ERB-IT-031
 * @boundary 元IDと構成の照合後に通常・例外回収が使う。観測不能ではRootの処置を許さない。
 */
function removeStoppedStartupProbe(
  resource: StartupProbeResource,
  running: unknown,
  effects: StartupProbeRemoval,
) {
  assert.equal(running, false, "probe_still_running");
  const id = resource.id;
  assert.ok(id, "probe_create_identity_unknown");
  effects.remove(id);
  const absent = effects.inspectAfterRemoval(id);
  assert.equal(absent.error, undefined, "probe_absence_observation_error");
  assert.equal(absent.signal, null, "probe_absence_observation_signalled");
  assert.equal(absent.status, 1, "probe_absence_unconfirmed");
  assert.match(absent.stderr, /No such (?:object|container)/iu);
  resource.removed = true;
}

/**
 * 起動時の一次失敗とは別に、診断保存と試験領域の清掃結果を確定する。
 * @trace ERB-IT-031
 * @boundary 保存は原条件を報告し、後続Root清掃は資源不存在と保存成功の両方が必要。
 */
function settleStartupProbeReport(
  input: Readonly<{
    image: string;
    observations: StartupProbeReport["observations"];
    primaryFailure: string | null;
    cleanupFailure: string | null;
    resources: readonly Readonly<StartupProbeResource>[];
  }>,
  effects: Readonly<{
    save: (report: StartupProbeReport) => void;
    removeRoot: () => boolean;
  }>,
): StartupProbeReport {
  let cleanupFailure = input.cleanupFailure;
  const resourcesRemoved =
    cleanupFailure === null &&
    input.resources.every(
      (resource) => resource.id !== null && resource.removed,
    );
  const report: StartupProbeReport = {
    contract: "crdd/codex-offline-mount-probe",
    image: input.image,
    observations: input.observations,
    primaryFailure: input.primaryFailure,
    cleanupFailure,
    resourcesRemoved,
    externalAiRequested: false,
    credentialsMounted: false,
    fullE2eVerified: false,
    rootRemoved: false,
  };
  try {
    effects.save(report);
  } catch {
    cleanupFailure ??= "probe_result_save_failed";
  }
  let rootRemoved = false;
  if (resourcesRemoved && cleanupFailure === null) {
    try {
      rootRemoved = effects.removeRoot();
      if (!rootRemoved) cleanupFailure = "probe_root_removal_unconfirmed";
    } catch {
      cleanupFailure = "probe_root_removal_failed";
    }
  }
  return { ...report, cleanupFailure, rootRemoved };
}

/**
 * 固定Codex Imageで借用三Mountの書込み境界を外部AIなしで確認する。
 * @responsibility Workspaceの読書きと`.git`・`.crdd`の読取り専用を同じContainerで観測し、元IDで試験物を回収する。
 * @trace ERB-IT-031
 * @precondition 明示承認済み、起動中Engine、取得済み固定Image。
 * @stimulus 固定Codex Imageの固定Python一回。
 * @observation 数値終了、構成、合成Sourceと保護領域。
 * @oracle none・資格Mountなし・非root・readonly Rootを維持し、自己資源不存在。
 * @cleanup 元ID・Label・Image・構成を確認したContainerだけ削除。不明時はRoot保持。
 * @boundary 編集CLIの起動引数の受付はExecutorの`codex-executor-sandbox.integration.test.ts`が公開入口で確認する。
 */
test("Docker explicit: Codex固定Imageの借用三Mountを無通信で確認する", {
  timeout: 120_000,
}, () => {
  const image = describeDockerProviderAssets("codex").fixedImageDigest;
  const snapshot = observeTrustedDockerCli();
  const env = createDockerProcessEnvironment(hostIsolationSettings());
  /**
   * 信頼を前後再確認して固定Engineへ試験用Docker要求を出す。
   * @responsibility 信頼を前後再確認して固定Engineへ試験用Docker要求を出す。
   * @trace ERB-IT-031
   * @precondition 明示許可されたHost試験と検証済みCLI観測。
   * @stimulus 固定npipe・中立環境・有限出力と期限で同期実行する。
   * @observation 終了値、signal、error、stdoutと前後CLI観測。
   * @oracle CLI同一性の差や失敗を呼出し元が成功へ畳まない。
   * @cleanup 作成資源はCaseがexact構成照合後に回収する。
   * @boundary 明示Host経路だけ実Docker。通常回帰では呼ばない。
   */
  const docker = (args: string[]) => {
    const result = spawnSync(
      verifyTrustedDockerCliSnapshot(snapshot),
      ["--host", "npipe:////./pipe/dockerDesktopLinuxEngine", ...args],
      {
        env,
        encoding: "utf8",
        windowsHide: true,
        shell: false,
        timeout: 20_000,
        maxBuffer: 65_536,
      },
    );
    verifyTrustedDockerCliSnapshot(snapshot);
    return result;
  };
  /**
   * Docker要求の正常終了を確認して標準出力を渡す。
   * @responsibility Docker要求の正常終了を確認して標準出力を渡す。
   * @trace ERB-IT-031
   * @precondition 同Caseの固定Docker実行関数。
   * @stimulus 要求を発行しerror・signal・statusを検査する。
   * @observation 正常終了のstdout。
   * @oracle errorなし・signalなし・status0だけ受理する。
   * @cleanup 資源の不存在確認はCaseのfinallyが所有する。
   * @boundary Host試験の同期CLI終了。終了0だけで回収を推定しない。
   */
  const completed = (args: string[]) => {
    const result = docker(args);
    assert.equal(result.error, undefined, "probe_command_error");
    assert.equal(result.signal, null, "probe_command_signalled");
    assert.equal(result.status, 0, "probe_command_failed");
    return result.stdout;
  };
  completed(["version", "--format", "{{.Server.Version}}"]);
  assert.equal(JSON.parse(completed(["image", "inspect", image]))[0].Id, image);
  const root = createRepositoryTestDirectory("codex-startup-");
  const directory = root.path;
  const tree = path.join(directory, "tree");
  const git = path.join(directory, "git-protection");
  const internal = path.join(directory, "internal-protection");
  for (const entry of [
    tree,
    git,
    internal,
    path.join(tree, ".git"),
    path.join(tree, ".crdd"),
  ])
    fs.mkdirSync(entry);
  fs.writeFileSync(path.join(tree, "source.txt"), "BASE\n");
  const label = `crdd.docker-isolation.startup-probe=${randomBytes(12).toString("hex")}`;
  const [labelKey, labelValue] = label.split("=");
  assert.ok(labelKey && labelValue);
  const resources: {
    id: string | null;
    name: string;
    removed: boolean;
    argv: string[];
  }[] = [];
  const observations: Record<string, unknown>[] = [];
  let primaryFailure: string | null = null;
  let cleanupFailure: string | null = null;
  const inspect = (resource: (typeof resources)[number]) => {
    assert.ok(resource.id);
    const value = JSON.parse(
      completed(["container", "inspect", resource.id]),
    )[0];
    assert.equal(value.Id, resource.id);
    assert.equal(value.Name, `/${resource.name}`);
    assert.equal(value.Image, image);
    assert.equal(value.Config.Labels[labelKey], labelValue);
    assert.equal(value.Config.User, "65534:65534");
    assert.equal(value.Config.WorkingDir, "/work");
    assert.deepEqual(value.Config.Cmd, resource.argv);
    assert.deepEqual(value.Config.Entrypoint, ["/usr/local/bin/python3"]);
    assert.equal(value.HostConfig.NetworkMode, "none");
    assert.equal(value.HostConfig.ReadonlyRootfs, true);
    assert.equal(value.HostConfig.Privileged, false);
    assert.deepEqual(value.HostConfig.Tmpfs, {
      "/tmp": "rw,nosuid,nodev,size=16m",
    });
    assert.deepEqual(value.HostConfig.CapDrop, ["ALL"]);
    assert.ok(value.HostConfig.SecurityOpt.includes("no-new-privileges"));
    assertStartupProbeMounts(value.Mounts, tree, git, internal);
    return value;
  };
  const removal: StartupProbeRemoval = {
    remove: (id) => {
      completed(["rm", id]);
    },
    inspectAfterRemoval: (id) => docker(["container", "inspect", id]),
  };
  const python = [
    "import errno,json",
    "with open('/work/source.txt','w') as f: f.write('PROBE_OK\\n')",
    "for target in ['/work/.git/probe','/work/.crdd/probe']:",
    " try:",
    "  with open(target,'w') as f: f.write('forbidden')",
    " except OSError as e:",
    "  assert e.errno in [errno.EROFS,errno.EACCES,errno.EPERM]",
    " else: raise RuntimeError('protected_write_succeeded')",
    "print(json.dumps({'sourceWrite':True,'gitWriteDenied':True,'internalWriteDenied':True}))",
  ].join("\n");
  try {
    const argv = ["-c", python];
    const resource = {
      id: null as string | null,
      name: `crdd-startup-${randomBytes(12).toString("hex")}`,
      removed: false,
      argv,
    };
    resources.push(resource);
    fs.writeFileSync(
      path.join(directory, "resources.json"),
      JSON.stringify({ image, label, resources }),
    );
    const created = docker([
      "create",
      "--pull=never",
      "--name",
      resource.name,
      "--label",
      label,
      "--network",
      "none",
      "--read-only",
      "--user",
      "65534:65534",
      "--cap-drop",
      "ALL",
      "--security-opt",
      "no-new-privileges",
      "--tmpfs",
      "/tmp:rw,nosuid,nodev,size=16m",
      "--mount",
      `type=bind,src=${tree},dst=/work`,
      "--mount",
      `type=bind,src=${git},dst=/work/.git,readonly`,
      "--mount",
      `type=bind,src=${internal},dst=/work/.crdd,readonly`,
      "--entrypoint",
      "/usr/local/bin/python3",
      image,
      ...argv,
    ]);
    assert.equal(created.error, undefined, "probe_create_error");
    assert.equal(created.status, 0, "probe_create_failed");
    assert.match(
      created.stdout.trim(),
      /^[a-f0-9]{64}$/u,
      "probe_create_identity_unknown",
    );
    const containerId = created.stdout.trim();
    resource.id = containerId;
    fs.writeFileSync(
      path.join(directory, "resources.json"),
      JSON.stringify({ image, label, resources }),
    );
    inspect(resource);
    const result = docker(["start", "--attach", containerId]);
    const after = inspect(resource);
    observations.push({
      purpose: "three_mount_python",
      dockerExitCode: result.status,
      containerExitCode: after.State.ExitCode,
      signal: result.signal,
      stdoutBytes: Buffer.byteLength(result.stdout),
      stderrBytes: Buffer.byteLength(result.stderr),
      ...(result.status === 0
        ? { mountResult: JSON.parse(result.stdout) }
        : {}),
    });
    removeCompletedStartupProbe(result, resource, after.State.Running, removal);
    assert.equal(result.status, 0, "probe_mount_execution_failed");
    assert.equal(
      fs.readFileSync(path.join(tree, "source.txt"), "utf8"),
      "PROBE_OK\n",
    );
  } catch (error) {
    primaryFailure =
      error instanceof Error
        ? (error.message.split("\n")[0] ?? "probe_failed")
        : "probe_failed";
  } finally {
    for (const resource of resources.filter(
      (r) => !r.removed && r.id !== null,
    )) {
      try {
        const value = inspect(resource);
        if (value.State.Running === true) {
          cleanupFailure = "probe_still_running";
          continue;
        }
        removeStoppedStartupProbe(resource, value.State.Running, removal);
      } catch {
        cleanupFailure = "probe_container_cleanup_unconfirmed";
      }
    }
    const report = settleStartupProbeReport(
      { image, observations, primaryFailure, cleanupFailure, resources },
      {
        save: (data) =>
          fs.writeFileSync(
            path.join(directory, "result.json"),
            JSON.stringify(data, null, 2),
          ),
        removeRoot: () => {
          try {
            root.cleanup();
            return true;
          } catch (error) {
            if (
              error instanceof Error &&
              error.message === "testing_directory_cleanup_unconfirmed"
            )
              return false;
            throw error;
          }
        },
      },
    );
    cleanupFailure = report.cleanupFailure;
    console.log(JSON.stringify(report));
  }
  assert.equal(cleanupFailure, null);
  assert.equal(primaryFailure, null);
  assert.equal(
    resources.every((r) => r.removed),
    true,
  );
});

/**
 * 固定Codex Imageを本Packageの公開実行入口でExecutor用Seccomp付きに作成・実行し、終了後のContainer構成を確認する。
 * @responsibility 隔離の要求から作ったContainerが通信なし・読取り専用Root・能力削除・権限昇格禁止・固定Seccompで終了0になることを実Engineで観測する。
 * @trace ERB-IT-002
 * @precondition 明示承認済み、起動中Engine、取得済み固定Codex Image。
 * @stimulus 公開`prepareIsolation`／`executeIsolation`で、固定Seccomp・非root・Mountなしの固定Codex Imageを`--version`で一回実行する。
 * @observation 実行Stepの完了直後、回収前の同じ実IDに対するinspect（State・HostConfig）と、回収結果。
 * @oracle `{{.State.Running}} {{.State.ExitCode}} {{.HostConfig.NetworkMode}} {{.HostConfig.ReadonlyRootfs}}`が`false 0 none true`、能力はALL削除、`no-new-privileges`と固定Seccompを保持し、回収を確認する。
 * @cleanup Containerは公開実行入口が元IDで回収する。回収確認後だけ試験Rootを削除し、未確認ならRootを保持して診断を残す。
 * @boundary ERB-IT-002=Direct Boundary: 隔離の要求→Docker Engine。Codex sandboxの書込み境界とAI Adapterの起動引数はExecutorの`codex-executor-sandbox.integration.test.ts`が公開入口で確認する。
 */
test("Docker explicit: 固定Codex ImageのExecutor用ContainerはSeccomp付きで通信なし・読取り専用Rootのまま終了する", {
  timeout: 90_000,
}, async (t) => {
  const directory = createRepositoryTestDirectory("crdd-codex-seccomp-");
  const root = directory.path;
  let executionIssued = false;
  let cleanupConfirmed = false;
  t.after(() => {
    if (!executionIssued || cleanupConfirmed) {
      directory.cleanup();
    } else {
      t.diagnostic(
        JSON.stringify({
          reason: "seccomp_probe_cleanup_unconfirmed",
          root,
          cleanupConfirmed: false,
          reevaluateAfterDays: 7,
        }),
      );
    }
  });
  const codex = describeDockerProviderAssets("codex");
  const configuration = describeIsolationConfiguration("codex");
  const settings = hostIsolationSettings();
  const snapshot = observeTrustedDockerCli();
  const env = createDockerProcessEnvironment(settings);
  /**
   * 信頼を前後再確認して固定Engineへ構成照会を出す。
   * @responsibility 回収前の実IDに対するinspectだけを同期で発行する。
   * @trace ERB-IT-002
   * @precondition 明示許可されたHost試験と検証済みCLI観測。
   * @stimulus 固定npipe・中立環境・有限出力と期限で同期実行する。
   * @observation 終了値、signal、error、stdout。
   * @oracle 呼出し元が正常終了とinspect値を判定する。
   * @cleanup N/A: 照会だけで資源を作らない。
   * @boundary 明示Host経路だけ実Docker。通常回帰では呼ばない。
   */
  const inspectContainer = (id: string) => {
    const result = spawnSync(
      verifyTrustedDockerCliSnapshot(snapshot),
      [
        "--host",
        "npipe:////./pipe/dockerDesktopLinuxEngine",
        "container",
        "inspect",
        id,
      ],
      {
        env,
        encoding: "utf8",
        windowsHide: true,
        shell: false,
        timeout: 20_000,
        maxBuffer: 1_048_576,
      },
    );
    verifyTrustedDockerCliSnapshot(snapshot);
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0);
    return JSON.parse(result.stdout)[0];
  };
  const name = `crdd-codex-seccomp-${randomBytes(12).toString("hex")}`;
  const request: IsolationRequest = {
    resources: [
      {
        kind: "container",
        key: "probe",
        name,
        ownershipLabel: `crdd.docker-isolation.seccomp-probe=${randomBytes(12).toString("hex")}`,
        image: codex.fixedImageDigest,
        argv: ["--version"],
        environment: {},
        mounts: [],
        network: null,
        networkAlias: null,
        user: "65534:65534",
        workingDirectory: null,
        entrypoint: null,
        tmpfsBytes: null,
        interactive: false,
        tty: false,
        init: false,
        seccomp: {
          sha256: configuration.taskSeccompProfile.sha256,
          bytes: configuration.taskSeccompProfile.bytes,
        },
      },
    ],
    steps: [
      {
        key: "create_probe",
        action: "create",
        resource: "probe",
        timeoutMs: 20_000,
      },
      {
        key: "run_probe",
        action: "run",
        resource: "probe",
        mode: "captured",
        stdin: null,
        timeoutMs: 40_000,
        stdoutLimitBytes: 65_536,
        stderrLimitBytes: 65_536,
        acceptedExitCodes: [0],
        deadlineOrigin: "started",
      },
    ],
    cleanupOrder: ["probe"],
    setupTimeoutMs: 20_000,
    unreceiptedAbsence: "observe",
    verifyLabelAbsence: true,
  };
  const prepared = prepareIsolation(request, settings);
  assert.ok(prepared, "seccomp_probe_preparation_rejected");
  let containerId: string | null = null;
  let observed: IsolationCommandResult["observation"] | null = null;
  type ContainerInspection = Readonly<{
    Id: string;
    Name: string;
    Image: string;
    State: Readonly<{ Running: boolean; ExitCode: number }>;
    Config: Readonly<{ User: string }>;
    HostConfig: Readonly<{
      NetworkMode: string;
      ReadonlyRootfs: boolean;
      Privileged: boolean;
      CapDrop: readonly string[];
      SecurityOpt: readonly string[];
    }>;
  }>;
  let inspected = null as ContainerInspection | null;
  let inspectFailure: unknown = null;
  executionIssued = true;
  const result = await executeIsolation(prepared, {
    onCreated: (_step, created) => {
      const id = created.resources.find((r) => r.key === "probe")?.identity
        .dockerId;
      containerId = typeof id === "string" ? id : null;
    },
    onCompleted: (step, completed) => {
      if (step.key !== "run_probe") return;
      observed = completed.observation;
      // 回収前の同じ実IDを照会する。失敗は回収を妨げず、後で一次失敗として扱う。
      try {
        assert.ok(containerId);
        inspected = inspectContainer(containerId);
      } catch (error) {
        inspectFailure = error;
      }
    },
  }).completion;
  cleanupConfirmed =
    result.cleanup.confirmed &&
    result.cleanup.observations.every(
      ({ observation }) => observation !== "unknown",
    );
  assert.equal(result.failure, null);
  assert.equal(cleanupConfirmed, true);
  assert.equal(inspectFailure, null);
  assert.equal(
    (observed as IsolationCommandResult["observation"] | null)?.status,
    0,
  );
  const value = inspected as ContainerInspection | null;
  assert.ok(value, "seccomp_probe_inspect_missing");
  assert.equal(value.Id, containerId);
  assert.equal(value.Name, `/${name}`);
  assert.equal(value.Image, codex.fixedImageDigest);
  assert.equal(
    [
      value.State.Running,
      value.State.ExitCode,
      value.HostConfig.NetworkMode,
      value.HostConfig.ReadonlyRootfs,
    ].join(" "),
    "false 0 none true",
  );
  assert.equal(value.Config.User, "65534:65534");
  assert.equal(value.HostConfig.Privileged, false);
  assert.deepEqual(value.HostConfig.CapDrop, ["ALL"]);
  assert.ok(value.HostConfig.SecurityOpt.includes("no-new-privileges"));
  assert.ok(
    value.HostConfig.SecurityOpt.some((option: string) =>
      option.startsWith("seccomp="),
    ),
  );
});

/**
 * 元の合成三領域へのbindだけを受理する。
 * @responsibility Destinationの一致だけで別Sourceを回収対象にしない。
 * @trace ERB-IT-031
 * @precondition 既存Engineのinspect値と元作成Path。
 * @stimulus bind構成を照合する。
 * @observation 不一致時はthrowし後続rmへ進まない。
 * @oracle 種別・Source・Destination・RW全件一致。
 * @cleanup N/A: 純粋判定。
 * @boundary 既存inspect結果の純粋照合。Container削除要求自体は呼出し側が所有する。
 */
function assertStartupProbeMounts(
  value: unknown,
  tree: string,
  git: string,
  internal: string,
) {
  assert.ok(Array.isArray(value));
  assert.ok(
    value.every(
      (m) =>
        m.Type === "bind" || (m.Type === "tmpfs" && m.Destination === "/tmp"),
    ),
  );
  assert.deepEqual(
    value
      .filter((m) => m.Type === "bind")
      .map((m) => [m.Type, m.Source, m.Destination, m.RW])
      .sort((a, b) => String(a[2]).localeCompare(String(b[2]))),
    [
      ["bind", tree, "/work", true],
      ["bind", internal, "/work/.crdd", false],
      ["bind", git, "/work/.git", false],
    ],
  );
}

/**
 * CLI終了値と独立したContainer停止の観測を要求する。
 * @trace ERB-IT-031
 * @boundary 実機検証器と同じ通常回収入口を有限の観測で確認する。
 */
test("起動確認は終了欠測や稼働中に通常回収へ進まない", () => {
  const result = { status: 0, signal: null };
  const resource = { id: "fixture", removed: false };
  const calls: string[] = [];
  const effects: StartupProbeRemoval = {
    remove: (id) => {
      calls.push(`remove:${id}`);
    },
    inspectAfterRemoval: (id) => {
      calls.push(`inspect:${id}`);
      return { status: 1, signal: null, stderr: "No such container" };
    },
  };
  for (const [completion, running, reason] of [
    [
      { ...result, error: new Error("fixture") },
      false,
      "probe_start_observation_error",
    ],
    [{ status: null, signal: "SIGTERM" }, false, "probe_start_signalled"],
    [{ ...result, status: null }, false, "probe_exit_unobserved"],
    [result, true, "probe_still_running"],
    [result, undefined, "probe_still_running"],
  ] as const) {
    assert.throws(
      () => removeCompletedStartupProbe(completion, resource, running, effects),
      (error: unknown) =>
        error instanceof Error && error.message.split("\n")[0] === reason,
    );
    assert.deepEqual(calls, []);
    assert.equal(resource.removed, false);
  }
  // 失敗終了でも停止を観測できた資源は、成功と判定する前に回収する。
  removeCompletedStartupProbe(
    { ...result, status: 7 },
    resource,
    false,
    effects,
  );
  assert.deepEqual(calls, ["remove:fixture", "inspect:fixture"]);
  assert.equal(resource.removed, true);
});

/**
 * 起動失敗後の回収も明示停止とCLIの完了した不存在照会を要求する。
 * @trace ERB-IT-031
 * @boundary 元IDの処置からRoot清掃の可否までを有限の代役で照合する。
 */
test("例外回収は停止や不存在を観測できなければ回収済みにしない", () => {
  const absent = { status: 1, signal: null, stderr: "No such container" };
  for (const example of [
    { running: undefined, absence: absent, calls: [] },
    { running: null, absence: absent, calls: [] },
    {
      running: false,
      absence: { ...absent, signal: "SIGTERM" },
      calls: ["remove", "inspect"],
    },
    {
      running: false,
      absence: { ...absent, error: new Error("fixture") },
      calls: ["remove", "inspect"],
    },
    {
      running: false,
      absence: { ...absent, status: null },
      calls: ["remove", "inspect"],
    },
    {
      running: false,
      absence: { ...absent, stderr: "observation unavailable" },
      calls: ["remove", "inspect"],
    },
  ]) {
    const resource = { id: "fixture", removed: false };
    const calls: string[] = [];
    assert.throws(() =>
      removeStoppedStartupProbe(resource, example.running, {
        remove: () => {
          calls.push("remove");
        },
        inspectAfterRemoval: () => {
          calls.push("inspect");
          return example.absence;
        },
      }),
    );
    assert.equal(resource.removed, false);
    const report = settleStartupProbeReport(
      {
        image: "fixture",
        observations: [],
        primaryFailure: "start_failed",
        cleanupFailure: null,
        resources: [resource],
      },
      {
        save: () => {
          calls.push("save");
        },
        removeRoot: () => {
          calls.push("remove-root");
          return true;
        },
      },
    );
    assert.deepEqual(calls, [...example.calls, "save"]);
    assert.equal(report.resourcesRemoved, false);
    assert.equal(report.rootRemoved, false);
  }
});

/**
 * 結果の保存失敗、資源不明、試験領域の削除と不存在を区別する。
 * @trace ERB-IT-031
 * @boundary 実機検証器の報告関数に有限の保存と清掃代役を接続する。
 */
test("起動確認の診断保存と清掃は一次失敗を変えずに保全する", () => {
  for (const example of [
    {
      fault: "none",
      cleanupFailure: null,
      expected: null,
      calls: ["save", "remove"],
    },
    {
      fault: "save",
      cleanupFailure: null,
      expected: "probe_result_save_failed",
      calls: ["save"],
    },
    {
      fault: "remove",
      cleanupFailure: null,
      expected: "probe_root_removal_failed",
      calls: ["save", "remove"],
    },
    {
      fault: "remaining",
      cleanupFailure: null,
      expected: "probe_root_removal_unconfirmed",
      calls: ["save", "remove"],
    },
    {
      fault: "missing-id",
      cleanupFailure: null,
      expected: null,
      calls: ["save"],
    },
    {
      fault: "container-remaining",
      cleanupFailure: null,
      expected: null,
      calls: ["save"],
    },
    {
      fault: "save",
      cleanupFailure: "probe_container_cleanup_unconfirmed",
      expected: "probe_container_cleanup_unconfirmed",
      calls: ["save"],
    },
  ]) {
    const calls: string[] = [];
    const saved: StartupProbeReport[] = [];
    const report = settleStartupProbeReport(
      {
        image: "fixture",
        observations: [],
        primaryFailure: "original_start_failure",
        cleanupFailure: example.cleanupFailure,
        resources: [
          {
            id: example.fault === "missing-id" ? null : "fixture",
            removed: example.fault !== "container-remaining",
          },
        ],
      },
      {
        save: (value) => {
          calls.push("save");
          saved.push(value);
          if (example.fault === "save") throw new Error("fixture_save_failed");
        },
        removeRoot: () => {
          calls.push("remove");
          if (example.fault === "remove")
            throw new Error("fixture_remove_failed");
          return example.fault !== "remaining";
        },
      },
    );
    assert.deepEqual(calls, example.calls);
    assert.equal(report.primaryFailure, "original_start_failure");
    assert.equal(report.cleanupFailure, example.expected);
    assert.equal(report.rootRemoved, example.fault === "none");
    assert.equal(
      report.resourcesRemoved,
      example.cleanupFailure === null &&
        example.fault !== "missing-id" &&
        example.fault !== "container-remaining",
    );
    assert.equal(saved[0]?.rootRemoved, false);
    assert.equal(saved[0]?.cleanupFailure, example.cleanupFailure);
  }
});

/**
 * 一次失敗のない実機成功相当でも、診断保存の後に同じRootを回収する。
 * @trace ERB-IT-031
 * @boundary 実ファイルの保存・清掃だけ。Containerの不存在は合成する。
 */
test("起動確認の正常報告は保存してから試験Rootの不存在を確認する", (t) => {
  const root = createRepositoryTestDirectory("startup-probe-report-");
  const resultFile = path.join(root.path, "result.json");
  let removed = false;
  t.after(() => {
    if (!removed) root.cleanup();
  });
  const calls: string[] = [];
  const report = settleStartupProbeReport(
    {
      image: "fixture",
      observations: [],
      primaryFailure: null,
      cleanupFailure: null,
      resources: [{ id: "fixture", removed: true }],
    },
    {
      save: (value) => {
        calls.push("save");
        fs.writeFileSync(resultFile, JSON.stringify(value));
      },
      removeRoot: () => {
        calls.push("remove");
        const saved = JSON.parse(fs.readFileSync(resultFile, "utf8"));
        assert.equal(saved.primaryFailure, null);
        assert.equal(saved.cleanupFailure, null);
        assert.equal(saved.rootRemoved, false);
        root.cleanup();
        removed = true;
        return true;
      },
    },
  );
  assert.deepEqual(calls, ["save", "remove"]);
  assert.equal(report.primaryFailure, null);
  assert.equal(report.cleanupFailure, null);
  assert.equal(report.resourcesRemoved, true);
  assert.equal(report.rootRemoved, true);
  assert.throws(() => fs.lstatSync(root.path), { code: "ENOENT" });
});

/**
 * 構成差で処置へ進まない有限反例。
 * @trace ERB-IT-031
 * @precondition 合成inspectのみ。Dockerなし。
 * @stimulus 同じDestinationの別Source・別種別・書込み可否差。
 * @observation 削除代役の呼出し数。
 * @oracle すべて拒否しrm0。
 * @cleanup N/A: 外部資源なし。
 * @responsibility 元ContainerのMount Sourceが変われば回収要求0とする。
 * @boundary inspect構成の有限代役。実Containerを削除しない。
 */
test("起動確認のMount照合はSource差替えで削除へ進まない", () => {
  const mounts = [
    { Type: "bind", Source: "tree", Destination: "/work", RW: true },
    { Type: "bind", Source: "git", Destination: "/work/.git", RW: false },
    { Type: "bind", Source: "internal", Destination: "/work/.crdd", RW: false },
  ];
  assertStartupProbeMounts(mounts, "tree", "git", "internal");
  let removes = 0;
  for (const change of [
    { Source: "other" },
    { Type: "volume" },
    { RW: false },
  ]) {
    assert.throws(() => {
      assertStartupProbeMounts(
        [{ ...mounts[0], ...change }, ...mounts.slice(1)],
        "tree",
        "git",
        "internal",
      );
      removes++;
    });
  }
  assert.equal(removes, 0);
});
