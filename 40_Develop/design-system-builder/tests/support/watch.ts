/**
 * @packageDocumentation
 * @responsibility 別のプロセスの先頭で読み込み、Web の描画・閲覧画面・見本・過去の生成物へ触れる操作（モジュールの読込、ファイルの読取り、フォルダーの探索、存在の照会）をその場で止め、書いたファイルとともに記録する。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の観測
 * @boundary node:fs の公開関数とモジュールの読込だけを包む。判定の対象ではない処理は変えない
 */
import fs from "node:fs";
import { registerHooks, syncBuiltinESMExports } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const report = process.env.DSB_WATCH ?? "",
  slash = (p: string) => p.replaceAll("\\", "/"),
  forbidden =
    /\/(?:Web|Samples|Trials|Design_System|node_modules)(?:\/|$)|\/src\/(?:renderers\/web|viewer)(?:\/|$)|\.(?:tsx|css)$/,
  tools = /^(?:vite|rolldown|react|react-dom)(?:\/|$)/,
  touched: string[] = [],
  written: string[] = [];
const pathOf = (x: unknown): string | undefined =>
  typeof x === "string"
    ? slash(resolve(x))
    : x instanceof URL && x.protocol === "file:"
      ? slash(fileURLToPath(x))
      : Buffer.isBuffer(x)
        ? slash(resolve(x.toString()))
        : undefined;
function guard(how: string, path: string | undefined): void {
  if (!path || !forbidden.test(path)) return;
  touched.push(`${how} ${path}`);
  throw Error(`共通の処理が Web の側へ触れた ${how} ${path}`);
}
type Any = (...args: unknown[]) => unknown;
const wrap = (of: Record<string, unknown>, label: string, writes: RegExp) => {
  for (const [name, fn] of Object.entries(of)) {
    if (typeof fn !== "function" || /^[A-Z_]|Stream$|^watch/.test(name))
      continue;
    const real = fn as Any;
    const made = function (this: unknown, ...args: unknown[]): unknown {
      const path = pathOf(args[0]);
      guard(label + name, path);
      if (path && writes.test(name)) written.push(path);
      const got = real.apply(this, args);
      // 再帰の探索は、入口のフォルダーではなく、見つけた中身で判定する。
      const { recursive } = (args[1] ?? {}) as { recursive?: boolean };
      if (path && /^readdir/.test(name) && recursive && Array.isArray(got))
        for (const e of got as (
          | string
          | { parentPath: string; name: string }
        )[])
          guard(
            `${label + name}（再帰）`,
            slash(
              typeof e === "string"
                ? join(path, e)
                : resolve(e.parentPath, e.name),
            ),
          );
      return got;
    };
    of[name] = Object.assign(made, real);
  }
};
const saved = fs.writeFileSync,
  writes = /^(?:write|append|copy|cp|rename|symlink|link)/;
wrap(fs as unknown as Record<string, unknown>, "", writes);
wrap(fs.promises as unknown as Record<string, unknown>, "promises.", writes);
syncBuiltinESMExports();
registerHooks({
  resolve(name, context, next) {
    if (tools.test(name)) {
      touched.push(`import ${name}`);
      throw Error(`共通の処理が描画の道具を読んだ ${name}`);
    }
    return next(name, context);
  },
  load(url, context, next) {
    if (url.startsWith("file:")) guard("import", slash(fileURLToPath(url)));
    return next(url, context);
  },
});
process.on("exit", () => {
  if (report) saved(report, JSON.stringify({ touched, written }));
  // 途中で握りつぶされた違反も、成功にしない。
  if (touched.length) process.exitCode = 99;
});
