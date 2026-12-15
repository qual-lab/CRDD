/**
 * Docker専用の子Process環境を明示したオンメモリ設定から構築する。
 * @responsibility Host所在と固定環境Policyを分離する。
 * @trace ARCH-000008
 * @boundary 呼出し元の所在を信頼し、OSの独立した所在証明は行わない。
 */
import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";

/**
 * Host所在と任意のDesktop管理設定。userDataDirectoryはユーザーアプリデータの基点で、Provider HomeやDocker専用データそのものではない。
 * windowsDirectoryとdesktopはWindowsだけで指定し、Linuxでは指定しない。userHomeDirectoryは全OSで必須。
 */
export type IsolationSettings = Readonly<{
  windowsDirectory?: string;
  userHomeDirectory: string;
  desktop?: Readonly<{ userDataDirectory: string }>;
}>;

const NEUTRAL_NAMES = [
  "ALL_PROXY",
  "APPDATA",
  "COMSPEC",
  "GIT_ASKPASS",
  "GIT_CONFIG_GLOBAL",
  "GIT_CONFIG_SYSTEM",
  "GIT_SSH",
  "GIT_SSH_COMMAND",
  "HOME",
  "HOMEDRIVE",
  "HOMEPATH",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "LOCALAPPDATA",
  "LOGONSERVER",
  "NODE_EXTRA_CA_CERTS",
  "NODE_OPTIONS",
  "NODE_PATH",
  "NODE_V8_COVERAGE",
  "NO_PROXY",
  "PATH",
  "PATHEXT",
  "SSH_AGENT_PID",
  "SSH_AUTH_SOCK",
  "SYSTEMDRIVE",
  "TEMP",
  "TMP",
  "USERDOMAIN",
  "USERNAME",
  "USERPROFILE",
] as const;

/** LinuxのHost所在は、正規化済みのPOSIX絶対Pathだけを受け取る。 */
function captureLinuxDirectory(input: object, key: "userHomeDirectory") {
  const descriptor = Object.getOwnPropertyDescriptor(input, key);
  if (
    !descriptor ||
    !("value" in descriptor) ||
    typeof descriptor.value !== "string" ||
    !path.posix.isAbsolute(descriptor.value) ||
    descriptor.value.includes("\0")
  )
    throw Error("isolation_settings_invalid");
  const value = path.posix.normalize(descriptor.value);
  if (value === "/") throw Error("isolation_settings_invalid");
  return value;
}

/**
 * 操作入口で共通所在と任意Desktop設定をコピーし、可変入力やgetterを持ち越さない。
 * Windowsはwindows・ユーザーHome・任意Desktop、LinuxはユーザーHomeだけ。他OSは拒否する（Linuxは未検証）。
 * @responsibility 利用側（Executorの各入口を含む）が同じ規則で設定値を検査する唯一の入口とする。Filesystemは観測しない。
 * @failure 不正値は`isolation_settings_invalid`で例外とする。LinuxのDocker操作の拒否は各操作が別に行う。
 */
export function captureIsolationSettings(
  input: IsolationSettings,
): IsolationSettings {
  if (process.platform === "linux") {
    if (
      !input ||
      typeof input !== "object" ||
      types.isProxy(input) ||
      (Object.getPrototypeOf(input) !== Object.prototype &&
        Object.getPrototypeOf(input) !== null) ||
      Reflect.ownKeys(input).some((key) => key !== "userHomeDirectory")
    )
      throw Error("isolation_settings_invalid");
    return Object.freeze({
      userHomeDirectory: captureLinuxDirectory(input, "userHomeDirectory"),
    });
  }
  if (process.platform !== "win32") throw Error("isolation_settings_invalid");
  if (
    !input ||
    typeof input !== "object" ||
    types.isProxy(input) ||
    (Object.getPrototypeOf(input) !== Object.prototype &&
      Object.getPrototypeOf(input) !== null) ||
    Reflect.ownKeys(input).some(
      (key) =>
        !["windowsDirectory", "userHomeDirectory", "desktop"].includes(
          key as string,
        ),
    )
  )
    throw Error("isolation_settings_invalid");
  const values: string[] = [];
  for (const key of ["windowsDirectory", "userHomeDirectory"] as const) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (
      !descriptor ||
      !("value" in descriptor) ||
      typeof descriptor.value !== "string" ||
      !/^[a-z]:\\/iu.test(descriptor.value) ||
      descriptor.value.includes("\0")
    )
      throw Error("isolation_settings_invalid");
    const value = path.win32.normalize(descriptor.value);
    if (value === path.win32.parse(value).root)
      throw Error("isolation_settings_invalid");
    values.push(value);
  }
  const windowsDirectory = values[0],
    userHomeDirectory = values[1];
  if (!windowsDirectory || !userHomeDirectory)
    throw Error("isolation_settings_invalid");
  const descriptor = Object.getOwnPropertyDescriptor(input, "desktop");
  if (!descriptor)
    return Object.freeze({ windowsDirectory, userHomeDirectory });
  if (!("value" in descriptor)) throw Error("isolation_settings_invalid");
  const desktop = descriptor.value;
  if (
    !desktop ||
    typeof desktop !== "object" ||
    types.isProxy(desktop) ||
    (Object.getPrototypeOf(desktop) !== Object.prototype &&
      Object.getPrototypeOf(desktop) !== null) ||
    Reflect.ownKeys(desktop).length !== 1
  )
    throw Error("isolation_settings_invalid");
  const location = Object.getOwnPropertyDescriptor(
    desktop,
    "userDataDirectory",
  );
  if (
    !location ||
    !("value" in location) ||
    typeof location.value !== "string" ||
    !/^[a-z]:\\/iu.test(location.value) ||
    location.value.includes("\0")
  )
    throw Error("isolation_settings_invalid");
  const userDataDirectory = path.win32.normalize(location.value);
  if (userDataDirectory === path.win32.parse(userDataDirectory).root)
    throw Error("isolation_settings_invalid");
  return Object.freeze({
    windowsDirectory,
    userHomeDirectory,
    desktop: Object.freeze({ userDataDirectory }),
  });
}

/**
 * 呼出し元が確定したHost所在を検査し、コピーして凍結する。
 * @input windowsDirectory: Windows配置先（Windowsだけ）、userHomeDirectory: HostユーザーHome。desktopはWindowsで管理を使う場合だけ指定し、そのuserDataDirectoryは現在WindowsのLocal AppData基点。
 * @returns Windows・Linux以外、不正入力、実体確認不能はnull。Linuxは未検証で、Docker操作は別の拒否で止まる。
 * @effect Filesystem読取りのみ。環境変数・Native・Dockerを参照／起動しない。
 * @invariant グローバル登録、永続化、Provider Homeの推測は行わない。
 * @security NodeのPath・Link確認はSID／DACL・Native所在証明と同等ではない。
 */
export function initializeIsolation(
  input: IsolationSettings,
): IsolationSettings | null {
  try {
    if (process.platform === "linux") {
      const settings = captureIsolationSettings(input);
      const { userHomeDirectory } = settings;
      const info = fs.lstatSync(userHomeDirectory);
      if (
        !info.isDirectory() ||
        info.isSymbolicLink() ||
        fs.realpathSync.native(userHomeDirectory) !== userHomeDirectory
      )
        return null;
      return settings;
    }
    if (process.platform !== "win32") return null;
    const settings = captureIsolationSettings(input);
    const { windowsDirectory } = settings;
    if (windowsDirectory === undefined) return null;
    for (const value of [
      windowsDirectory,
      settings.userHomeDirectory,
      ...(settings.desktop ? [settings.desktop.userDataDirectory] : []),
    ]) {
      const info = fs.lstatSync(value);
      if (
        !info.isDirectory() ||
        info.isSymbolicLink() ||
        fs.realpathSync.native(value).toLowerCase() !== value.toLowerCase()
      )
        return null;
    }
    const kernel = path.win32.join(
      windowsDirectory,
      "System32",
      "kernel32.dll",
    );
    const info = fs.lstatSync(kernel);
    if (
      !info.isFile() ||
      info.isSymbolicLink() ||
      fs.realpathSync.native(kernel).toLowerCase() !== kernel.toLowerCase()
    )
      return null;
    return settings;
  } catch {
    return null;
  }
}

/** Docker CLI用の固定環境。親環境を継承せず、個別管理領域だけ追加する。 */
export function createDockerCliEnvironment(
  settings: IsolationSettings,
  options: Readonly<{ dockerConfig: string | null; dockerHome: string | null }>,
): Readonly<Record<string, string>> | null {
  settings = captureIsolationSettings(settings);
  const { dockerConfig, dockerHome } = options;
  if (
    (dockerConfig === null) !== (dockerHome === null) ||
    [dockerConfig, dockerHome].some(
      (value) =>
        value !== null &&
        (!(process.platform === "win32" ? path.win32 : path.posix).isAbsolute(
          value,
        ) ||
          value.includes("\0")),
    )
  )
    return null;
  const result: Record<string, string> = Object.create(null);
  for (const name of NEUTRAL_NAMES) result[name] = "";
  // Windowsの基幹所在はWindowsだけで渡す。
  if (settings.windowsDirectory !== undefined) {
    result.SystemRoot = settings.windowsDirectory;
    result.WINDIR = settings.windowsDirectory;
  }
  result.DOCKER_CLI_HINTS = "false";
  if (dockerConfig !== null && dockerHome !== null) {
    result.DOCKER_CONFIG = dockerConfig;
    result.HOME = dockerHome;
    result.USERPROFILE = dockerHome;
  }
  return Object.freeze(result);
}

/**
 * Docker CLIの固定作業Directory。設定の指定先とは独立に決める。
 * 環境のSystemRoot配下のSystem32を使い、作業領域をCLIの作業Directoryにしない。
 * SystemRootのない環境では拒否する。
 */
export function dockerCliFixedDirectory(
  environment: Readonly<Record<string, string>>,
): string {
  const systemRoot = environment.SystemRoot;
  if (!systemRoot || !path.win32.isAbsolute(systemRoot))
    throw Error("docker_effect_working_directory_unavailable");
  return path.win32.join(systemRoot, "System32");
}

/** 起動する固定CLIの設置先配下の設定パスを返す。作成・観測は行わない。 */
export function dockerCliConfigPath(executablePath: string): string {
  return path.win32.join(
    path.win32.dirname(executablePath),
    "crdd-no-docker-config",
  );
}

/** 固定WSL観測・停止に使用するHost HomeとDriveを投影する。 */
export function createDesktopCommandEnvironment(
  settings: IsolationSettings,
): Readonly<Record<string, string>> {
  // Desktop操作はWindowsだけ。Windows所在のない設定では環境を作らない。
  if (settings.windowsDirectory === undefined)
    throw new Error("docker_effect_environment_unavailable");
  return Object.freeze({
    ...createDockerProcessEnvironment(settings),
    USERPROFILE: settings.userHomeDirectory,
    SYSTEMDRIVE: settings.windowsDirectory.slice(0, 2),
  });
}

/** 個別管理領域を持たないDocker Process用環境。 */
export function createDockerProcessEnvironment(
  settings: IsolationSettings,
): Readonly<Record<string, string>> {
  const environment = createDockerCliEnvironment(settings, {
    dockerConfig: null,
    dockerHome: null,
  });
  if (!environment) throw new Error("docker_effect_environment_unavailable");
  return environment;
}
