/**
 * @packageDocumentation
 * @responsibility 描画の束と、使う側の束を作る子プロセス。使う側の入口の本文を JSON で受け、束の本文か、止まった理由を返す。
 * @trace ERB-IT-051
 * @level IT
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { bundle } from "../../src/build/bundle.ts";
import { compose } from "../../src/build/product.ts";
import { must } from "../../src/contracts/must.ts";
const [definitions, ui, area] = process.argv.slice(2) as [
    string,
    string,
    string,
  ],
  src = resolve(import.meta.dirname, "../../src"),
  { context } = await compose(definitions, ui, join(area, "work")),
  { input } = await import(
    pathToFileURL(must(context.modules["@product/runtime"])).href
  ),
  runtime = `export const input=${JSON.stringify(input)}`,
  out = join(area, "out");
mkdirSync(out);
const drawn = await bundle(
    context,
    runtime,
    join(src, "viewer/system/system.ts"),
    { dir: out, name: "system", global: "Design" },
  ),
  made: Record<string, { js?: string; error?: string }> = {},
  // <src> は、入口から見た相対の場所にする。
  at = relative(area, src).replaceAll("\\", "/");
for (const [name, body] of Object.entries(
  JSON.parse(readFileSync(join(area, "entries.json"), "utf8")) as Record<
    string,
    string
  >,
)) {
  const entry = join(area, `${name}.tsx`);
  writeFileSync(entry, body.replaceAll("<src>", at));
  try {
    await bundle(context, runtime, entry, {
      dir: out,
      name,
      global: "Screen",
      drawn,
    });
    made[name] = { js: readFileSync(join(out, `${name}.js`), "utf8") };
  } catch (e) {
    made[name] = { error: (e as Error).message };
  }
}
writeFileSync(join(area, "made.json"), JSON.stringify(made));
