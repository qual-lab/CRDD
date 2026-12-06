/**
 * docker-cli-trustに属する責務をまとめる。
 *
 * @responsibility DockerCliTrustSnapshotを中心とする実装、型および境界を同じModuleで所有する。
 * @trace ARCH-000014
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const dockerDesktopDistributionRoot = fileURLToPath(
  new URL("../../../..", import.meta.url),
);

export const DOCKER_CLI_TRUST_CONTRACT = "crdd-coordinator/docker-cli-trust";
export const DOCKER_CLI_TRUST_CONTRACT_REVISION = 2;

export const DOCKER_CLI_ROOT =
  "C:\\Program Files\\Docker\\Docker\\resources\\bin";
export const DOCKER_CLI_EXECUTABLE = `${DOCKER_CLI_ROOT}\\docker.exe`;

const DESKTOP_CLI_EXECUTABLE =
  "C:\\Program Files\\Docker\\Docker\\resources\\cli-plugins\\docker-desktop.exe";
type FixedExecutable =
  | typeof DOCKER_CLI_EXECUTABLE
  | typeof DESKTOP_CLI_EXECUTABLE;

/**
 * docker-cli-trustで使用するDocker Cli Trust Snapshotの値契約を定義する。
 *
 * @responsibility Docker Cli Trust SnapshotのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000014
 * @shape DockerCliTrustSnapshotが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DockerCliTrustSnapshotで宣言した値と責務の対応を維持する。
 * @boundary N/A: DockerCliTrustSnapshotの宣言は外部境界を開かない。
 * @security DockerCliTrustSnapshotはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility DockerCliTrustSnapshotの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type DockerCliTrustSnapshot = Readonly<{
  executablePath: typeof DOCKER_CLI_EXECUTABLE;
  rootIdentity: string;
  executableIdentity: string;
  bytes: number;
  sha256: string;
}>;

/**
 * filesystem Identityを決定する。
 *
 * @responsibility filesystem Identityの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000014
 * @input target: string、expected: "file" | "directory"
 * @returns filesystemIdentityの計算結果を返す。
 * @precondition 「target: string、expected: "file" | "directory"」がfilesystemIdentityの入力契約を満たす。
 * @postcondition filesystemIdentityの責務を完了した結果だけを返す。
 * @effect filesystemIdentityはFilesystemの読取りまたは書込みを実行する。
 * @failure filesystemIdentityは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant filesystemIdentityは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security filesystemIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: filesystemIdentityは共有非同期状態を持たない同期処理である。
 */
function filesystemIdentity(
  metadata: fs.BigIntStats,
  expected: "file" | "directory",
) {
  const isExpectedType =
    expected === "file" ? metadata.isFile() : metadata.isDirectory();
  if (
    !isExpectedType ||
    metadata.isSymbolicLink() ||
    metadata.dev <= 0n ||
    metadata.ino <= 0n ||
    metadata.birthtimeNs <= 0n
  ) {
    throw new Error("docker_cli_filesystem_identity_invalid");
  }
  return `${metadata.dev}:${metadata.ino}:${metadata.birthtimeNs}`;
}

/**
 * Docker Cli Fileを観測する。
 *
 * @responsibility Docker Cli Fileの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000014
 * @input N/A: 実行時引数を受け取らない。
 * @returns inspectDockerCliFileの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がinspectDockerCliFileの入力契約を満たす。
 * @postcondition inspectDockerCliFileの責務を完了した結果だけを返す。
 * @effect inspectDockerCliFileはFilesystemの読取りまたは書込みを実行する。
 * @failure inspectDockerCliFileは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant inspectDockerCliFileは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security inspectDockerCliFileはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: inspectDockerCliFileは共有非同期状態を持たない同期処理である。
 */
function inspectDockerCliFile(
  executable: FixedExecutable = DOCKER_CLI_EXECUTABLE,
) {
  const root = path.win32.dirname(executable);
  const assertFixedPath = () => {
    if (
      fs.realpathSync.native(root) !== root ||
      fs.realpathSync.native(executable) !== executable
    ) {
      throw new Error("docker_cli_path_untrusted");
    }
  };
  assertFixedPath();
  const inspectRoot = () =>
    filesystemIdentity(fs.lstatSync(root, { bigint: true }), "directory");
  const rootIdentity = inspectRoot();
  const metadata = fs.lstatSync(executable, { bigint: true });
  const bytes = Number(metadata.size);
  if (!Number.isSafeInteger(bytes) || bytes <= 0) {
    throw new Error("docker_cli_file_untrusted");
  }
  const executableIdentity = filesystemIdentity(metadata, "file");
  const assertSameFile = (candidate: fs.BigIntStats) => {
    if (
      filesystemIdentity(candidate, "file") !== executableIdentity ||
      candidate.size !== metadata.size ||
      candidate.mtimeNs !== metadata.mtimeNs ||
      candidate.ctimeNs !== metadata.ctimeNs
    ) {
      throw new Error("docker_cli_replaced");
    }
  };
  const fd = fs.openSync(executable, "r");
  try {
    assertSameFile(fs.fstatSync(fd, { bigint: true }));
    const sha256 = hashDockerCliFile(fd, bytes);
    assertSameFile(fs.fstatSync(fd, { bigint: true }));
    assertFixedPath();
    assertSameFile(fs.lstatSync(executable, { bigint: true }));
    if (inspectRoot() !== rootIdentity) throw new Error("docker_cli_replaced");
    return Object.freeze({ rootIdentity, executableIdentity, bytes, sha256 });
  } finally {
    fs.closeSync(fd);
  }
}

/** 内容をファイルの大きさに比例するメモリーを使わず観測する。 */
function hashDockerCliFile(fd: number, bytes: number) {
  const hash = createHash("sha256");
  const buffer = Buffer.allocUnsafe(64 * 1_024);
  let remaining = bytes;
  while (remaining > 0) {
    const length = fs.readSync(
      fd,
      buffer,
      0,
      Math.min(buffer.length, remaining),
      null,
    );
    if (length === 0) throw new Error("docker_cli_file_untrusted");
    hash.update(buffer.subarray(0, length));
    remaining -= length;
  }
  if (fs.readSync(fd, buffer, 0, 1, null) !== 0)
    throw new Error("docker_cli_file_untrusted");
  return hash.digest("hex").toUpperCase();
}

/**
 * Trusted Docker Cliを観測する。
 *
 * @responsibility Trusted Docker Cliの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000014
 * @input N/A: 実行時引数を受け取らない。
 * @returns DockerCliTrustSnapshotを返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がobserveTrustedDockerCliの入力契約を満たす。
 * @postcondition observeTrustedDockerCliの責務を完了した結果だけを返す。
 * @effect 固定実行ファイルの実体と内容を読み取る。子プロセスは起動しない。
 * @failure observeTrustedDockerCliは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant observeTrustedDockerCliは宣言した境界以外へEffectを拡張しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security observeTrustedDockerCliはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: observeTrustedDockerCliは共有非同期状態を持たない同期処理である。
 */
export function observeTrustedDockerCli(): DockerCliTrustSnapshot {
  return observeExecutable(DOCKER_CLI_EXECUTABLE);
}

/** 固定Desktop Pluginの実体観測。任意パスは受けない。 */
export function observeTrustedDesktopCli() {
  return observeExecutable(DESKTOP_CLI_EXECUTABLE);
}

function observeExecutable<E extends FixedExecutable>(executable: E) {
  if (process.platform !== "win32")
    throw new Error("docker_cli_platform_unsupported");
  return Object.freeze({
    executablePath: executable,
    ...inspectDockerCliFile(executable),
  });
}

/**
 * Trusted Docker Cli Snapshotを検証する。
 *
 * @responsibility Trusted Docker Cli Snapshotの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000014
 * @input snapshot: DockerCliTrustSnapshot
 * @returns verifyTrustedDockerCliSnapshotの計算結果を返す。
 * @precondition 「snapshot: DockerCliTrustSnapshot」がverifyTrustedDockerCliSnapshotの入力契約を満たす。
 * @postcondition verifyTrustedDockerCliSnapshotの責務を完了した結果だけを返す。
 * @effect N/A: verifyTrustedDockerCliSnapshotは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure verifyTrustedDockerCliSnapshotは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifyTrustedDockerCliSnapshotは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: verifyTrustedDockerCliSnapshotはProcess内の同一Subsystemで完結する。
 * @security verifyTrustedDockerCliSnapshotはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: verifyTrustedDockerCliSnapshotは共有非同期状態を持たない同期処理である。
 */
export function verifyTrustedDockerCliSnapshot(
  snapshot: DockerCliTrustSnapshot,
) {
  return verifyExecutable(snapshot, DOCKER_CLI_EXECUTABLE);
}

/** 元の固定Desktop Plugin以外へ実行先を拡張しない。 */
export function verifyTrustedDesktopCliSnapshot(
  snapshot: ReturnType<typeof observeTrustedDesktopCli>,
) {
  return verifyExecutable(snapshot, DESKTOP_CLI_EXECUTABLE);
}

function verifyExecutable<E extends FixedExecutable>(
  snapshot: Omit<DockerCliTrustSnapshot, "executablePath"> & {
    executablePath: E;
  },
  executable: E,
) {
  const current = inspectDockerCliFile(executable);
  if (
    snapshot.executablePath !== executable ||
    current.rootIdentity !== snapshot.rootIdentity ||
    current.executableIdentity !== snapshot.executableIdentity ||
    current.bytes !== snapshot.bytes ||
    current.sha256 !== snapshot.sha256
  ) {
    throw new Error("docker_cli_replaced");
  }
  return executable;
}

/**
 * Docker Cli Trust 契約の公開契約を記述する。
 *
 * @responsibility Docker Cli Trust 契約の公開field、非公開境界、互換性を所有する。
 * @trace ARCH-000014
 * @input N/A: 実行時引数を受け取らない。
 * @returns describeDockerCliTrustContractの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がdescribeDockerCliTrustContractの入力契約を満たす。
 * @postcondition describeDockerCliTrustContractの責務を完了した結果だけを返す。
 * @effect N/A: describeDockerCliTrustContractは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: describeDockerCliTrustContractは独自の失敗分岐を所有しない。
 * @invariant describeDockerCliTrustContractは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: describeDockerCliTrustContractはProcess内の同一Subsystemで完結する。
 * @security describeDockerCliTrustContractはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: describeDockerCliTrustContractは共有非同期状態を持たない同期処理である。
 */
export function describeDockerCliTrustContract() {
  return Object.freeze({
    contract: DOCKER_CLI_TRUST_CONTRACT,
    contractRevision: DOCKER_CLI_TRUST_CONTRACT_REVISION,
    absolutePath: DOCKER_CLI_EXECUTABLE,
    pathLookupAllowed: false,
    exactVersionRequired: false,
    exactHashRequiredAcrossOperations: false,
    sameIdentityAndHashRequiredWithinOperation: true,
    unknownOrChangedIdentityEffect: "fail_closed_before_docker_effect",
  });
}
