/**
 * 作業領域と、差し替えで残った旧版の一覧。
 *
 * @responsibility 残っているものを、使用中・回収可能・復旧用・不明に分け、件数と大きさを示す。読むだけで、何も消さない。
 * @trace ARCH-000003
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { retiredOf } from "../src/build/output.ts";
import { ownerOf, workBase } from "../src/build/work-area.ts";
import { processes, stateOf } from "./leftovers.ts";

function sizeOf(dir: string): { files: number; bytes: number } {
  let files = 0,
    bytes = 0;
  // 使用中の領域は、調べている間に、フォルダーごと消えることがある。分かった所までを数える。
  const count = (at: string): void => {
    try {
      for (const e of readdirSync(at, { withFileTypes: true }))
        if (e.isDirectory()) count(join(at, e.name));
        else if (e.isFile()) {
          bytes += statSync(join(at, e.name)).size;
          files++;
        }
    } catch {}
  };
  count(dir);
  return { files, bytes };
}
const args = process.argv.slice(2),
  root = resolve(
    args.includes("--root")
      ? (args[args.indexOf("--root") + 1] ?? "")
      : join(import.meta.dirname, "../../.."),
  ),
  inside = (base: string) =>
    existsSync(base)
      ? readdirSync(base, { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => join(base, e.name))
      : [],
  // 持ち主を読んでから、動いているプロセスを調べる。逆の順だと、間に始まった実行を、終わったものと取り違える。
  areas = [
    workBase(root),
    join(root, ".crdd-tmp/tests/design-system-builder"),
  ].flatMap((base) =>
    inside(base).map((path) => ({ path, owner: ownerOf(path) })),
  ),
  running = processes(),
  found = [
    ...areas.map(({ path, owner }) => ({
      path,
      state: stateOf(path, owner, running),
      use: owner?.use ?? "",
    })),
    ...retiredOf(join(root, "04_UI/Design_System")).map((path) => ({
      path,
      state: "復旧用",
      use: "",
    })),
  ].map((x) => ({ ...x, ...sizeOf(x.path) }));
if (args.includes("--json")) process.stdout.write(JSON.stringify(found));
else {
  const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;
  for (const x of found)
    console.log(
      `${x.state}\t${mb(x.bytes)}\t${x.files}\t${x.use || "記録なし"}\t${relative(root, x.path)}`,
    );
  for (const s of ["使用中", "回収可能", "復旧用", "不明"]) {
    const list = found.filter((x) => x.state === s);
    console.log(
      `${s} ${list.length} 件 ${mb(list.reduce((n, x) => n + x.bytes, 0))}`,
    );
  }
  if (!running)
    console.log("動いているプロセスを調べられないため、使用中を判定できない");
}
