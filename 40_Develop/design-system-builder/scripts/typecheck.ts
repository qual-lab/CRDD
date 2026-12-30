/**
 * 製品ごとに参照の名前を組み立ててから、型を確かめる。
 *
 * @responsibility Builder・定義・試験の型検査を製品の範囲ごとに実行し、一つでも失敗すれば失敗を返す。
 * @trace ARCH-000003
 */
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { interrupted, stoppable } from "../src/build/interrupt.ts";
import { limited } from "../src/build/limited.ts";
import { runNode } from "../src/build/process.ts";
import { checkSampleFolders } from "../src/build/sample-folder.ts";
import { openArea, workBase } from "../src/build/work-area.ts";
const home = resolve(import.meta.dirname, ".."),
  repository = resolve(home, "../.."),
  definitions = join(repository, "04_UI/Definitions");
const { signal, release } = stoppable();
/** 子が何も示さずに終わることもあるため、どの製品のどの段かを添える。 */
const run = async (at: string, args: readonly string[]) => {
  const { code } = await runNode(args, { signal, show: true });
  if (code && !signal.aborted) console.error(`${at}の失敗（終了値 ${code}）`);
  return code;
};
/** 参照の名前は製品の定義から決まるため、製品ごとに組み立ててから型を確かめる。 */
async function check(area: string, id: string): Promise<number> {
  const work = join(area, id);
  const made = await run(`${id} の組立`, [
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
    run(`${id} の型検査`, [
      join(home, "node_modules/typescript/bin/tsc"),
      "-p",
      file,
    ]);
  // 一つが失敗しても、残りの終わりを待つ。待たずに領域を消すと、動いている検査が読めなくなる。
  const codes = await limited(2, [
    () => tsc(join(folder, "tsconfig.json")),
    () => tsc(official),
  ]);
  return codes.find(Boolean) ?? 0;
}
/** 中止だけが理由か。同時の実行では、いくつかの理由が一つにまとまる。 */
const stopped = (e: unknown): boolean =>
  e instanceof AggregateError
    ? e.errors.every(stopped)
    : e === signal.reason ||
      (e instanceof Error && e.cause !== undefined && stopped(e.cause));
async function main(): Promise<number> {
  checkSampleFolders(definitions);
  const products = readdirSync(definitions).filter((id) =>
      /^UI-\d{6}$/.test(id),
    ),
    // 消した部品の生成物が残ると、型が通ったように見える。同時の実行とも混ざらないよう、毎回新しい領域に作る。
    area = openArea(workBase(repository), "types");
  try {
    const codes = await limited(
      2,
      products
        .filter((id) => existsSync(join(definitions, id, "definition.ts")))
        .map((id) => () => check(area.dir, id)),
    );
    return codes.some(Boolean) ? 1 : 0;
  } catch (e) {
    area.protect(e);
    throw e;
  } finally {
    area.close();
  }
}
// 例外のまま終わると、Node.js の後始末と重なって異常終了することがある。理由を示し、終了値を決めて終わる。
process.exitCode = await main()
  .catch((e: unknown) => {
    // まとめた失敗でも、中の一つずつの場所まで示す。
    if (!stopped(e)) console.error(e);
    return 1;
  })
  .finally(release);
if (signal.aborted) process.exitCode = interrupted;
