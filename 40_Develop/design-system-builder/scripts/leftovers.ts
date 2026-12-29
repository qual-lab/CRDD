/**
 * 残っている作業領域の見分け。
 *
 * @responsibility 作業領域の持ち主が動いているかを調べ、使用中・回収可能・復旧用・不明に分ける。読むだけで、何も消さない。
 * @trace ARCH-000003
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { hostname } from "node:os";
import { join, resolve } from "node:path";
import type { Owner } from "../src/build/work-area.ts";

export type Running = { pid: number; started: number; command: string };
/** 動いているプロセス。調べられなければ undefined。 */
export function processes(): Running[] | undefined {
  try {
    if (process.platform === "win32") {
      const text = execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "[Console]::OutputEncoding=[Text.Encoding]::UTF8;Get-CimInstance Win32_Process|Where-Object{$_.CreationDate}|ForEach-Object{[pscustomobject]@{pid=$_.ProcessId;started=([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds();command=[string]$_.CommandLine}}|ConvertTo-Json -Compress",
        ],
        { encoding: "utf8", maxBuffer: 2 ** 28, windowsHide: true },
      );
      return JSON.parse(text) as Running[];
    }
    return execFileSync("ps", ["-eo", "pid=,etimes=,args="], {
      encoding: "utf8",
      maxBuffer: 2 ** 28,
    })
      .split("\n")
      .flatMap((l) => {
        const [, pid, past, command = ""] =
          /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l) ?? [];
        return pid
          ? [
              {
                pid: Number(pid),
                started: Date.now() - Number(past) * 1000,
                command,
              },
            ]
          : [];
      });
  } catch {
    return;
  }
}
const slash = (p: string) => p.replaceAll("\\", "/").toLowerCase();
/** 記録した開始時刻と、OS の時刻のずれの許容。 */
const near = 5000;
export function stateOf(
  dir: string,
  owner: Owner | undefined,
  running: Running[] | undefined,
): string {
  // 旧い版の生成は、退避した旧版を作業領域の中に置いた。
  if (existsSync(join(dir, "old"))) return "復旧用";
  const at = slash(resolve(dir));
  if (
    running?.some((p) => p.pid !== process.pid && slash(p.command).includes(at))
  )
    return "使用中";
  if (!owner || !running || owner.host !== hostname()) return "不明";
  const same = running.find((p) => p.pid === owner.pid);
  // 番号の使い回しなら、今のプロセスは必ず記録より後に始まっている。逆のずれは時計の変更などで起き得て、終わったとは言えない。
  if (!same || same.started > owner.started + near) return "回収可能";
  return same.started < owner.started - near ? "不明" : "使用中";
}
