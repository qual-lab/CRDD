/**
 * 製品ごとに参照の名前を組み立ててから、型を確かめる。
 *
 * @responsibility Builder・定義・試験の型検査を製品の範囲ごとに実行し、一つでも失敗すれば失敗を返す。
 * @trace ARCH-000003
 */
import { spawn } from "node:child_process";
import { existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { checkSampleFolders } from "../src/build/sample-folder.ts";
const home = resolve(import.meta.dirname, ".."),
  repository = resolve(home, "../.."),
  definitions = join(repository, "04_UI/Definitions"),
  area = join(repository, ".crdd-tmp/tmp/design-system-builder/types");
const run = (args: readonly string[]) =>
  new Promise<number>((done, fail) =>
    spawn(process.execPath, [...args], { stdio: "inherit" })
      .on("error", fail)
      .on("close", (code) => done(code ?? 1)),
  );
/** 参照の名前は製品の定義から決まるため、製品ごとに組み立ててから型を確かめる。 */
async function check(id: string): Promise<number> {
  const work = join(area, id);
  // 消した部品の生成物が残ると、型が通ったように見えるため、毎回作り直す。
  rmSync(work, { recursive: true, force: true });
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
        at("tests/**/official/*.ts"),
      ],
    }),
  );
  const tsc = (file: string) =>
    run([join(home, "node_modules/typescript/bin/tsc"), "-p", file]);
  const codes = await Promise.all([
    tsc(join(folder, "tsconfig.json")),
    tsc(official),
  ]);
  return codes.find(Boolean) ?? 0;
}
checkSampleFolders(definitions);
const products = readdirSync(definitions).filter((id) => /^UI-\d{6}$/.test(id));
const codes = await Promise.all(
  products
    .filter((id) => existsSync(join(definitions, id, "definition.ts")))
    .map(check),
);
process.exitCode = codes.some(Boolean) ? 1 : 0;
