/**
 * 実行を引き渡すCoordinatorプロセスの所在をOSから観測する。
 * @responsibility 起動元のプロセスを識別し、同一性・不在・観測不能を区別する。
 * @trace ARCH-000005
 * @boundary 読取り専用。終了指示、資源回収、起動許可の発行を行わない。
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);
const machineGuid = /^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$/u;
const ticks = /^[1-9][0-9]{0,18}$/u;
const linuxBootInstance =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\n?$/u;
const linuxMachineId = /^[0-9a-f]{32}$/iu;

/** Linuxの起動ごとの識別子（小文字UUID）だけを受け取り、他の表記へ補完しない。 */
export function parseLinuxBootInstance(text: string) {
  const boot = linuxBootInstance.exec(text)?.[1];
  return boot && !/^[0-]+$/u.test(boot) ? boot : null;
}

/** crdd-serverの元Server照合と同じ式で、machine-idからホスト照合値を導出する。 */
export function parseLinuxMachineHost(text: string) {
  const id = text.trim();
  return linuxMachineId.test(id) && !/^0+$/u.test(id)
    ? createHash("sha256").update(`linux:${id.toLowerCase()}`).digest("hex")
    : null;
}

/** /proc/<pid>/statの22番目（起動後の相対tick）を、名前欄の括弧に影響されずに読む。 */
export function parseLinuxProcessStarted(pid: number, text: string) {
  const end = text.lastIndexOf(")");
  if (!text.startsWith(`${pid} (`) || end < 0) return null;
  const rest = text.slice(end + 1).replace(/\n$/u, "");
  if (!rest.startsWith(" ")) return null;
  // 3番目（状態）から数え、22番目の開始時刻を取り出す。
  const started = rest.slice(1).split(" ")[22 - 3];
  return started && ticks.test(started) ? started : null;
}

/** Linuxの観測元。試験では文字列の代役に置き換え、OSへ要求しない。 */
export type LinuxProcessSource = Readonly<{
  readFile(file: string): Promise<string>;
  probe(pid: number): void;
}>;

const linuxProcessSource: LinuxProcessSource = {
  readFile: (file) => readFile(file, "utf8"),
  probe: (pid) => process.kill(pid, 0),
};

const errorCode = (error: unknown) =>
  error instanceof Error && "code" in error ? error.code : undefined;

/**
 * Linuxでは起動インスタンスと起動後の相対tickを返す。Linux実機での動作は未検証。
 * statの不在とSignal 0のESRCHが揃う場合だけ消失とし、それ以外は観測不能にする。
 */
export async function readLinuxExecutionProcess(
  pid: number,
  source: LinuxProcessSource = linuxProcessSource,
) {
  if (!Number.isSafeInteger(pid) || pid <= 0 || pid > 0x7fffffff) return null;
  try {
    const host = parseLinuxMachineHost(
      await source.readFile("/etc/machine-id"),
    );
    const boot = parseLinuxBootInstance(
      await source.readFile("/proc/sys/kernel/random/boot_id"),
    );
    if (!host || !boot) return null;
    let started: string | null;
    try {
      started = parseLinuxProcessStarted(
        pid,
        await source.readFile(`/proc/${pid}/stat`),
      );
      if (started === null) return null;
    } catch (error) {
      if (errorCode(error) !== "ENOENT") return null;
      try {
        // statの欠測だけでは、消失とアクセス不能を区別しない。
        source.probe(pid);
        return null;
      } catch (probeError) {
        if (errorCode(probeError) !== "ESRCH") return null;
      }
      started = null;
    }
    return { pid, host, boot, started };
  } catch {
    return null;
  }
}

function readWindowsSystemDirectory() {
  // Node自身が読み込んだWindows基幹DLLを使い、環境変数や対象Repoを探索しない。
  const { sharedObjects } = process.report.getReport() as {
    sharedObjects?: unknown;
  };
  if (!Array.isArray(sharedObjects)) return null;
  const knownModules = (name: string) =>
    sharedObjects.filter(
      (value): value is string =>
        typeof value === "string" &&
        path.basename(value).toLowerCase() === name,
    );
  const [ntdll, ...otherNtdll] = knownModules("ntdll.dll");
  const [kernel, ...otherKernel] = knownModules("kernel32.dll");
  if (
    !ntdll ||
    !kernel ||
    otherNtdll.length ||
    otherKernel.length ||
    !/^[a-z]:\\/iu.test(ntdll) ||
    !/^[a-z]:\\/iu.test(kernel)
  )
    return null;
  const ntdllDirectory = path.dirname(realpathSync.native(ntdll));
  const kernelDirectory = path.dirname(realpathSync.native(kernel));
  return path.basename(ntdllDirectory).toLowerCase() === "system32" &&
    ntdllDirectory.toLowerCase() === kernelDirectory.toLowerCase()
    ? ntdllDirectory
    : null;
}

async function readExecutionProcess(pid: number) {
  if (
    process.platform !== "win32" ||
    !Number.isSafeInteger(pid) ||
    pid <= 0 ||
    pid > 0x7fffffff
  )
    // Linux以外の非対応OSは観測不能として閉じる。
    return process.platform === "linux" ? readLinuxExecutionProcess(pid) : null;
  try {
    const system = readWindowsSystemDirectory();
    if (!system) return null;
    const root = path.dirname(system);
    const directory = path.join(system, "WindowsPowerShell", "v1.0");
    const launcher = path.join(directory, "powershell.exe");
    const modules = path.join(directory, "Modules");
    const cimManifest = path.join(modules, "CimCmdlets", "CimCmdlets.psd1");
    if (
      realpathSync.native(launcher).toLowerCase() !== launcher.toLowerCase() ||
      realpathSync.native(cimManifest).toLowerCase() !==
        cimManifest.toLowerCase() ||
      !statSync(launcher).isFile()
    )
      return null;
    const command = [
      "$ErrorActionPreference = 'Stop'",
      "$env:PSModulePath = [IO.Path]::Combine($PSHOME, 'Modules')",
      "Import-Module ([IO.Path]::Combine($PSHOME, 'Modules\\CimCmdlets\\CimCmdlets.psd1'))",
      "$PSModuleAutoLoadingPreference = 'None'",
      "$hostKey = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey('SOFTWARE\\Microsoft\\Cryptography')",
      "$machine = $hostKey.GetValue('MachineGuid')",
      "$hostKey.Close()",
      "$boot = @(Get-CimInstance -ClassName Win32_OperatingSystem)",
      `$found = @(Get-CimInstance -ClassName Win32_Process -Filter 'ProcessId = ${pid}')`,
      "if ($boot.Count -ne 1 -or $found.Count -gt 1) { exit 1 }",
      `if ($found.Count -eq 1 -and $found[0].ProcessId -ne ${pid}) { exit 1 }`,
      "[Console]::WriteLine($machine)",
      "[Console]::WriteLine($boot[0].LastBootUpTime.ToUniversalTime().Ticks)",
      "if ($found.Count -eq 0) { [Console]::WriteLine('missing') } else { [Console]::WriteLine($found[0].CreationDate.ToUniversalTime().Ticks) }",
    ].join("; ");
    const { stdout, stderr } = await execute(
      launcher,
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", command],
      {
        cwd: directory,
        env: {
          SystemRoot: root,
          WINDIR: root,
          PSModulePath: modules,
        },
        encoding: "utf8",
        timeout: 3000,
        maxBuffer: 8192,
        windowsHide: true,
      },
    );
    const lines = stdout.trimEnd().split(/\r?\n/u);
    const [machine, boot, started] = lines;
    if (
      stderr.length !== 0 ||
      lines.length !== 3 ||
      !machine ||
      !machineGuid.test(machine) ||
      !boot ||
      !ticks.test(boot) ||
      !started ||
      (started !== "missing" &&
        (!ticks.test(started) || BigInt(started) < BigInt(boot)))
    )
      return null;
    if (started === "missing") {
      try {
        // WMIの欠測だけでは、消失とアクセス不能を区別しない。
        process.kill(pid, 0);
        return null;
      } catch (error) {
        if (
          !(error instanceof Error) ||
          !("code" in error) ||
          error.code !== "ESRCH"
        )
          return null;
      }
    }
    return {
      pid,
      host: createHash("sha256")
        .update(`windows:${machine.toLowerCase()}`)
        .digest("hex"),
      boot,
      started: started === "missing" ? null : started,
    };
  } catch {
    return null;
  }
}

/** 同じPIDは合流し、観測に空きがなければ待たずに打ち切る。 */
export function createExecutionProcessReader(
  read: typeof readExecutionProcess,
) {
  const reads = new Map<number, ReturnType<typeof readExecutionProcess>>();
  return (pid: number) => {
    const pending = reads.get(pid);
    if (pending) return pending;
    // 外部から照会できるため、PIDごとに子プロセスを無制限には起動しない。
    if (reads.size >= 2) return Promise.resolve(null);
    const reading = read(pid).finally(() => reads.delete(pid));
    reads.set(pid, reading);
    return reading;
  };
}

const readSharedExecutionProcess =
  createExecutionProcessReader(readExecutionProcess);
const readCurrentProcess = async () => {
  // 引渡し時の記録は、別プロセスの照会枠が満杯でも取得できる。
  const observed = await readExecutionProcess(process.pid);
  return observed?.started ? { ...observed, started: observed.started } : null;
};
let currentProcess: ReturnType<typeof readCurrentProcess> | undefined;

/** 同じ起動中のCoordinatorでは確定したプロセス情報を再利用する。 */
export function captureExecutionProcess() {
  currentProcess ??= readCurrentProcess().then((observed) => {
    if (observed === null) currentProcess = undefined;
    return observed;
  });
  return currentProcess;
}

/** 同時の照会は共有するが、別プロセスの生存・不在を次回へ持ち越さない。 */
export function observeExecutionProcess(pid: number) {
  return pid === process.pid
    ? captureExecutionProcess()
    : readSharedExecutionProcess(pid);
}
