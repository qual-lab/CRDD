/**
 * @packageDocumentation
 * @responsibility 試験ごとの作業領域。実物の定義は写しだけを変え、生成は公開入口（template/tools から呼ぶのと同じ CLI）を別のプロセスで動かす。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { type ChildProcess, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { join, relative, resolve } from "node:path";
import { openArea, type WorkArea } from "../../src/build/work-area.ts";
import { slash } from "../../src/contracts/must.ts";
import { inSlot } from "./slots.ts";
export const builder = resolve(import.meta.dirname, "../.."),
  repository = resolve(builder, "../.."),
  definitions = join(repository, "04_UI/Definitions");
/** 試験の作業領域を置く場所。DSB_TEST_BASE は、試験の入口そのものの試験が、外側の実行と場所を分けるために付ける。 */
export const testBase =
  process.env.DSB_TEST_BASE ??
  join(repository, ".crdd-tmp/tests/design-system-builder");
let held: WorkArea | undefined;
/** 空の作業領域。使い終えたら release で、残りは試験の終わりに clean で消す。 */
export function area(name: string): string {
  held ??= openArea(testBase, "test");
  const dir = join(held.dir, name);
  mkdirSync(dir, { recursive: true });
  return dir;
}
/** 使い終えた作業領域を、試験の途中で消す。 */
export const release = (dir: string): void =>
  rmSync(dir, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 200,
  });
/** 動いている（または、終わりを確かめられない）ブラウザーが使っているフォルダー。 */
export const inUse = new Set<string>();
/** 自分の作業領域を消す。残ったら、使ったものがまだ動いているため、試験の失敗にする。 */
export function clean(): void {
  if (!held) return;
  if (inUse.size)
    throw Error(
      `終わりを確かめられないブラウザーがあるため、作業領域を残す ${[...inUse].join(" ")}`,
    );
  held.close();
  if (existsSync(held.dir)) throw Error(`作業領域が残っている ${held.dir}`);
  held = undefined;
}
/** 動いている子プロセス。 */
const children = new Set<ChildProcess>();
// 途中で落ちた試験も、自分の子プロセスを終わらせ、領域を消す。ブラウザーが開いたままなら、所在を示して残す。
process.on("exit", () => {
  for (const p of children) p.kill();
  try {
    clean();
  } catch (e) {
    process.stderr.write(`${(e as Error).message}\n`);
  }
});
export type Result = { code: number; out: string; error: string };
type Where = { cwd?: string; env?: Record<string, string> };
/** 実物の定義一式からの生成か。架空の最小の定義は、数件しか持たない。 */
function ofProduct(args: readonly string[]): boolean {
  if (!args.includes("build")) return false;
  const at = join(args[args.indexOf("--root") + 1] ?? "", "04_UI/Definitions");
  return existsSync(at) && readdirSync(at).length > 30;
}
/** Node の子プロセスを動かす。同時に動く数は、呼ぶ側の並列度によらず、試験全体の枠で決まる。 */
export const run = (
  args: readonly string[],
  where: Where = {},
): Promise<Result> => {
  const work = () => inSlot("child", () => start(args, where));
  // 狭い枠から先に取り、取った子プロセスの枠を待ちで塞がない。
  return ofProduct(args) ? inSlot("product", work) : work();
};
/**
 * 子プロセスの JavaScript のメモリーの上限（MiB）。
 * 付けないと、空きの多い機器では回収が遅れ、画面の多い製品の生成が一件で数 GiB まで膨らむ。足りなければ、異常終了として試験が失敗する。
 */
const heap = "--max-old-space-size=1024";
function start(args: readonly string[], { cwd, env }: Where): Promise<Result> {
  return new Promise((done, fail) => {
    const p = spawn(process.execPath, args, {
        ...(cwd ? { cwd } : {}),
        env: {
          ...process.env,
          ...env,
          NODE_OPTIONS: [env?.NODE_OPTIONS ?? process.env.NODE_OPTIONS, heap]
            .filter(Boolean)
            .join(" "),
        },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      }),
      out: Buffer[] = [],
      error: Buffer[] = [];
    children.add(p);
    p.stdout.on("data", (x: Buffer) => out.push(x));
    p.stderr.on("data", (x: Buffer) => error.push(x));
    // 番号があれば起動している。止める要求の失敗では、終わりを待つ。
    p.on("error", (e) => {
      if (p.pid === undefined) {
        children.delete(p);
        fail(e);
      }
    });
    p.once("close", (code) => {
      children.delete(p);
      done({
        code: code ?? -1,
        out: Buffer.concat(out).toString("utf8"),
        error: Buffer.concat(error).toString("utf8"),
      });
    });
  });
}
export const cli = join(builder, "bin/design-system-builder.ts");
export const generate = (
  root: string,
  args: readonly string[] = [],
  env: Record<string, string> = {},
): Promise<Result> =>
  run([cli, "build", "--root", root, ...args], { cwd: root, env });
/** 生成し、失敗なら理由を示して止める。 */
export async function built(
  root: string,
  args: readonly string[] = [],
  env: Record<string, string> = {},
): Promise<string> {
  const r = await generate(root, args, env);
  if (r.code) throw Error(`生成に失敗 ${r.error}`);
  return join(root, "04_UI/Design_System");
}
export const walk = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
      )
    : [];
/** 相対パス → 内容のハッシュ。 */
export const digest = (
  dir: string,
  skip: (path: string) => boolean = () => false,
): Record<string, string> =>
  Object.fromEntries(
    walk(dir)
      .map((f) => [slash(relative(dir, f)), f] as const)
      .filter(([p]) => !skip(p))
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([p, f]) => [
        p,
        createHash("sha256").update(readFileSync(f)).digest("hex"),
      ]),
  );
/** 実物の定義のうち、選んだ ID だけを写す。選ばなかった ID は、写し先に存在しない。 */
export function copyDefinitions(
  root: string,
  pick: (id: string) => boolean,
): void {
  for (const id of readdirSync(definitions))
    if (pick(id))
      cpSync(join(definitions, id), join(root, "04_UI/Definitions", id), {
        recursive: true,
      });
}
/** 解決した値と評価を、並び順によらない形で返す。 */
export type Evaluated = {
  pairs: Record<
    string,
    {
      id: string;
      place: string;
      kind: string;
      ratio: number | null;
      reference?: number;
      need: number;
      reason: string;
      front: string;
      back: string;
    }[]
  >;
  slots: Record<string, unknown>;
  semantic: Record<
    string,
    Record<string, { tokens: Record<string, { $value: unknown }> }>
  >;
  entries: { key: string; property: string; alias: string; recipe: unknown }[];
  groups: Record<string, string>;
  css: string;
};
export async function evaluate(root: string, ui: string): Promise<Evaluated> {
  const at = area(`evaluate-${Math.random().toString(36).slice(2)}`),
    r = await run([
      join(import.meta.dirname, "evaluate.ts"),
      join(root, "04_UI/Definitions"),
      ui,
      at,
    ]);
  if (r.code) throw Error(r.error);
  const found = JSON.parse(
    readFileSync(join(at, "result.json"), "utf8"),
  ) as Evaluated;
  release(at);
  return found;
}
