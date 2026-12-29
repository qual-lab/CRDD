/**
 * @packageDocumentation
 * @responsibility 生成のプロセスの先頭で読み込み、出力の差し替えの決まった段（旧版の退避・退避した旧版の照合・新版の配置・旧版の復元・旧版の削除・作業領域の削除）だけを、失敗・中断・待ちに替える。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備
 * @boundary node:fs の renameSync・rmSync・statSync・mkdirSync だけを包む。架空の製品の出力先（DSB_OUT）だけを対象にする
 */
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { basename, resolve } from "node:path";
export type Step =
  | "retire"
  | "inspect"
  | "place"
  | "restore"
  | "discard"
  | "clean";
/** fail は失敗、stop はその段の直後にプロセスを終わらせる、wait は指定のファイルができるまで待つ。away は、別の生成の差し替えのように、版を控えた直後に出力を退避し、旧版の退避の直前に戻す。 */
export type Faults = Partial<
  Record<Step, "fail" | "stop" | { reached: string; wait: string }>
> & { away?: string };
const out = resolve(process.env.DSB_OUT ?? ""),
  faults = JSON.parse(process.env.DSB_FAULTS ?? "{}") as Faults,
  { renameSync, rmSync, statSync, mkdirSync, existsSync, writeFileSync } = fs,
  same = (a: unknown, b: string) =>
    typeof a === "string" && resolve(a).toLowerCase() === b.toLowerCase();
let retired = "",
  area = "";
function through(step: Step | undefined, run: () => void): void {
  const what = step && faults[step];
  if (what === "fail")
    throw Object.assign(Error(`試験の失敗 ${step}`), { code: "EPERM" });
  if (what && typeof what === "object") {
    writeFileSync(what.reached, "");
    while (!existsSync(what.wait))
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  }
  run();
  if (what === "stop") process.kill(process.pid, "SIGKILL");
}
fs.renameSync = (from, to) => {
  const step = same(from, out)
    ? "retire"
    : same(to, out)
      ? basename(String(from)) === "next"
        ? "place"
        : "restore"
      : undefined;
  if (step === "retire" && faults.away && existsSync(faults.away))
    renameSync(faults.away, out);
  if (step === "place") area = resolve(String(from), "..");
  through(step, () => {
    renameSync(from, to);
    if (step === "retire") retired = resolve(String(to));
  });
};
fs.rmSync = (at, options) =>
  through(
    same(at, retired) ? "discard" : same(at, area) ? "clean" : undefined,
    () => rmSync(at, options),
  );
const inspected = ((...args: Parameters<typeof statSync>) => {
  let found: ReturnType<typeof statSync>;
  through(
    retired && resolve(String(args[0])).startsWith(retired)
      ? "inspect"
      : undefined,
    () => {
      found = statSync(...args);
    },
  );
  return found;
}) as typeof statSync;
// 型の上では書き換えられない名前のため、まとめて代入する。
Object.assign(fs, { statSync: inspected });
fs.mkdirSync = ((...args: Parameters<typeof mkdirSync>) => {
  // 新版の置き場所は、版を控えた直後に作る。
  if (faults.away && basename(String(args[0])) === "next" && existsSync(out))
    renameSync(out, faults.away);
  return mkdirSync(...args);
}) as typeof mkdirSync;
syncBuiltinESMExports();
