/**
 * ホスト上のPythonを必要とする試験に実行ファイルの場所を返す。
 * @responsibility 試験が選ばれてから、明示指定または絶対PATH上のPythonを探す。起動や導入は行わない。
 */
import { statSync } from "node:fs";
import path from "node:path";

function isWindowsStoreAliasDirectory(directory: string): boolean {
  // WindowsAppsの別名は、Pythonがなくてもストアを起動することがある。
  return (
    process.platform === "win32" &&
    path
      .normalize(directory)
      .toLowerCase()
      .replace(/\\+$/u, "")
      .endsWith("\\microsoft\\windowsapps")
  );
}

export function resolveHostTestPython(): string | null {
  const configured = process.env.CRDD_NETWORK_POLICY_PYTHON;
  if (configured && path.isAbsolute(configured)) {
    if (isWindowsStoreAliasDirectory(path.dirname(configured)))
      throw new Error(
        "CRDD_NETWORK_POLICY_PYTHON にはストアの別名でなく実行ファイルを指定する",
      );
    return configured;
  }

  const windows = process.platform === "win32";
  const names = configured
    ? [
        windows && path.extname(configured) === ""
          ? `${configured}.exe`
          : configured,
      ]
    : windows
      ? ["python3.exe", "python.exe"]
      : ["python3", "python"];
  for (const directory of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!path.isAbsolute(directory) || isWindowsStoreAliasDirectory(directory))
      continue;
    for (const name of names) {
      const executable = path.join(directory, name);
      if (statSync(executable, { throwIfNoEntry: false })?.isFile())
        return executable;
    }
  }

  if (configured)
    throw new Error(
      "CRDD_NETWORK_POLICY_PYTHON で指定したPythonが見つからない",
    );
  return null;
}
