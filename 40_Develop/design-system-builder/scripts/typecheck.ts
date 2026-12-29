/**
 * 製品ごとに参照の名前を組み立ててから、型を確かめる。
 *
 * @responsibility Builder・定義・試験の型検査を製品の範囲ごとに実行し、一つでも失敗すれば失敗を返す。
 * @trace ARCH-000003
 */
import { spawn } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { interrupted, stoppable } from "../src/build/interrupt.ts";
import { limited } from "../src/build/limited.ts";
import { checkSampleFolders } from "../src/build/sample-folder.ts";
import { openArea, workBase } from "../src/build/work-area.ts";
const home = resolve(import.meta.dirname, ".."),
  repository = resolve(home, "../.."),
  definitions = join(repository, "04_UI/Definitions");
const { signal, release } = stoppable();
const run = (args: readonly string[]) =>
  new Promise<number>((done, fail) => {
    signal.throwIfAborted();
    const p = spawn(process.execPath, [...args], { stdio: "inherit" }),
      stop = () => p.kill();
    signal.addEventListener("abort", stop, { once: true });
    p.on("error", fail).on("close", (code) => {
      signal.removeEventListener("abort", stop);
      done(code ?? 1);
    });
  });
/** 参照の名前は製品の定義から決まるため、製品ごとに組み立ててから型を確かめる。 */
async function check(area: string, id: string): Promise<number> {
  const work = join(area, id);
  const made = await run([
    join(home, "src/build/child.ts"),
    "compose",
    definitions,
    id,
    work,
  ]);
  if (made) return made;
  const [namespace] = readdirSync(work),
    folder = join(work, namespace ?? ""),
    official = join(folder, "tsconfig.official.json"),
    at = (p: string) => relative(folder, join(home, p)).replaceAll("\\", "/");
  // 正式な定義の試験は、製品ごとに中身が決まる値だけを扱うため、暗黙の any と空の値の区別を求めない。
  writeFileSync(
    official,
    JSON.stringify({
      extends: "./tsconfig.json",
      compilerOptions: {
        noImplicitAny: false,
        strictNullChecks: false,
        noUncheckedIndexedAccess: false,
        exactOptionalPropertyTypes: false,
      },
      include: [
        at("node_modules/vite/client.d.ts"),
        at("tests/**/official/**/*.ts"),
      ],
    }),
  );
  const tsc = (file: string) =>
    run([join(home, "node_modules/typescript/bin/tsc"), "-p", file]);
  // 一つが失敗しても、残りの終わりを待つ。待たずに領域を消すと、動いている検査が読めなくなる。
  const codes = await limited(2, [
    () => tsc(join(folder, "tsconfig.json")),
    () => tsc(official),
  ]);
  return codes.find(Boolean) ?? 0;
}
checkSampleFolders(definitions);
const products = readdirSync(definitions).filter((id) => /^UI-\d{6}$/.test(id));
// 消した部品の生成物が残ると、型が通ったように見える。同時の実行とも混ざらないよう、毎回新しい領域に作る。
const area = openArea(workBase(repository), "types");
try {
  const codes = await limited(
    2,
    products
      .filter((id) => existsSync(join(definitions, id, "definition.ts")))
      .map((id) => () => check(area.dir, id)),
  );
  process.exitCode = codes.some(Boolean) ? 1 : 0;
} catch (e) {
  if (!signal.aborted) throw e;
} finally {
  area.close();
  release();
  if (signal.aborted) process.exitCode = interrupted;
}
