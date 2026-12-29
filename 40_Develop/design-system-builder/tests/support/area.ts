/**
 * @packageDocumentation
 * @responsibility 試験ごとの作業領域。実物の定義は写しだけを変え、生成は公開入口（template/tools から呼ぶのと同じ CLI）を別のプロセスで動かす。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { spawn } from "node:child_process";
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
export const builder = resolve(import.meta.dirname, "../.."),
  repository = resolve(builder, "../.."),
  definitions = join(repository, "04_UI/Definitions");
const base = join(
  repository,
  `.crdd-tmp/tests/design-system-builder/${process.pid}-${Date.now()}`,
);
/** 空の作業領域。試験の終わりに clean で消す。 */
export function area(name: string): string {
  const dir = join(base, name);
  mkdirSync(dir, { recursive: true });
  return dir;
}
export const clean = (): void =>
  rmSync(base, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 200,
  });
export type Result = { code: number; out: string; error: string };
export function run(
  args: readonly string[],
  { cwd, env }: { cwd?: string; env?: Record<string, string> } = {},
): Promise<Result> {
  return new Promise((done, fail) => {
    const p = spawn(process.execPath, args, {
        ...(cwd ? { cwd } : {}),
        env: { ...process.env, ...env },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      }),
      out: Buffer[] = [],
      error: Buffer[] = [];
    p.stdout.on("data", (x: Buffer) => out.push(x));
    p.stderr.on("data", (x: Buffer) => error.push(x));
    p.once("error", fail);
    p.once("close", (code) =>
      done({
        code: code ?? -1,
        out: Buffer.concat(out).toString("utf8"),
        error: Buffer.concat(error).toString("utf8"),
      }),
    );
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
const slash = (p: string) => p.replaceAll("\\", "/");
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
  return JSON.parse(readFileSync(join(at, "result.json"), "utf8")) as Evaluated;
}
