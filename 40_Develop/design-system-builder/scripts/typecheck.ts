/**
 * 製品ごとに参照の名前を組み立ててから、型を確かめる。
 *
 * @responsibility Builder・定義・試験の型検査を製品の範囲ごとに実行し、一つでも失敗すれば失敗を返す。UI の ID と試験のフォルダーを渡すと、その製品が持つ、正式な定義の試験だけを確かめる。
 * @trace ARCH-000003
 */
import { existsSync, globSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { interrupted, stoppable } from "../src/build/interrupt.ts";
import { limited } from "../src/build/limited.ts";
import { runNode } from "../src/build/process.ts";
import { checkSampleFolders } from "../src/build/sample-folder.ts";
import { openArea, workBase } from "../src/build/work-area.ts";
const home = resolve(import.meta.dirname, ".."),
  repository = resolve(home, "../.."),
  definitions = join(repository, "04_UI/Definitions");
/** 正式な定義の試験だけを確かめる製品と、その試験のフォルダー。省くと、Builder と全製品の定義を確かめる。 */
const [only, ...folders] = process.argv.slice(2),
  tests = (only ? folders : [join(home, "tests/**/official")]).map((d) =>
    resolve(d),
  );
const { signal, release } = stoppable();
/** 子が何も示さずに終わることもあるため、どの製品のどの段かを添える。 */
const run = async (at: string, args: readonly string[]) => {
  const { code } = await runNode(args, { signal, show: true });
  if (code && !signal.aborted) console.error(`${at}の失敗（終了値 ${code}）`);
  return code;
};
const slash = (p: string) => p.replaceAll("\\", "/");
/** 探す場所の書き方（** を含む）を、正規表現にする。 */
const pattern = (glob: string) =>
  glob
    .split("/**/")
    .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("/(?:.*/)?");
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
    at = (p: string) => slash(relative(folder, resolve(home, p)));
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
      // 基底の除外（正式な定義の試験を外す）を引き継ぐと、確かめるものが一つも残らない。
      exclude: [],
      include: [
        at("node_modules/vite/client.d.ts"),
        at("tests/support/page-globals.d.ts"),
        ...tests.map((d) => `${at(d)}/**/*.ts`),
      ],
    }),
  );
  const compiler = join(home, "node_modules/typescript/bin/tsc"),
    tsc = (file: string) => run(`${id} の型検査`, [compiler, "-p", file]);
  /** 試験の誤りだけを数える。試験が読む本体は、緩めない設定で別に確かめており、緩めた設定で出る誤りは本体の誤りではない。 */
  const testing = async () => {
    const { code, out, error } = await runNode([compiler, "-p", official], {
        signal,
        keep: true,
      }),
      wrongs = out.split(/\r?\n/).filter((l) => /\berror TS\d+/.test(l)),
      placed = wrongs.filter((l) => /^\S.*\(\d+,\d+\): error /.test(l)),
      wrong = placed.filter((l) => {
        const file = slash(resolve(l.replace(/\(\d+,\d+\): error .*/, "")));
        return tests.some((d) =>
          new RegExp(`^${pattern(slash(d))}/`, "i").test(file),
        );
      });
    // 場所のない誤り（設定の誤りなど）は、どの試験のものか分からないため、すべて失敗にする。
    const fatal = !!code && (!placed.length || placed.length < wrongs.length);
    if (signal.aborted) return 0;
    if (!wrong.length && !fatal) {
      if (placed.length)
        console.log(
          `${id} の試験の型検査：緩めた設定で本体に出た ${placed.length} 件は、本体の検査に任せる`,
        );
      return 0;
    }
    console.error([...(fatal ? [out, error] : wrong)].join("\n"));
    console.error(`${id} の試験の型検査の失敗`);
    return 1;
  };
  // 一つが失敗しても、残りの終わりを待つ。待たずに領域を消すと、動いている検査が読めなくなる。
  const codes = await limited(2, [
    ...(only ? [] : [() => tsc(join(folder, "tsconfig.json"))]),
    testing,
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
  const products = readdirSync(definitions).filter(
      (id) => /^UI-\d{6}$/.test(id) && (!only || id === only),
    ),
    // 消した部品の生成物が残ると、型が通ったように見える。同時の実行とも混ざらないよう、毎回新しい領域に作る。
    area = openArea(workBase(repository), "types");
  try {
    // 場所を誤ると、何も調べずに成功してしまう。
    const empty = tests.filter((d) => !globSync(`${slash(d)}/**/*.ts`).length);
    if (!products.length || !tests.length || empty.length)
      throw Error(
        `型を確かめる対象がない ${[...process.argv.slice(2), ...empty].join(" ")}`,
      );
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
