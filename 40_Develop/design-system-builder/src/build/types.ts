/**
 * 製品の範囲ごとの型検査の設定。
 *
 * @responsibility 参照の名前の表（modulesOf）から作り、設定ファイルへ手で写さない。
 * @trace ARCH-000003
 */
import { join, relative, resolve } from "node:path";
import { slash } from "../contracts/must.ts";
import { type Context, put } from "../registry/context.ts";

const root = resolve(import.meta.dirname, "../..");
/** 定義のフォルダーに package.json を置かないため、モジュールの形式は設定側で決める（束と同じ解決）。 */
export function project(context: Context): string {
  const file = join(context.work, "tsconfig.json"),
    types = join(root, "node_modules/@types");
  const at = (p: string) =>
    ((x) => (x.startsWith(".") ? x : `./${x}`))(
      slash(relative(context.work, p)),
    );
  const paths: Record<string, string[]> = {
    react: [at(join(types, "react/index.d.ts"))],
    "react/*": [at(join(types, "react/*.d.ts"))],
    "react-dom": [at(join(types, "react-dom/index.d.ts"))],
    "react-dom/*": [at(join(types, "react-dom/*.d.ts"))],
  };
  for (const [name, target] of Object.entries(context.modules)) {
    // CSS の参照は束が扱う。型検査では、拡張子のないものを ts と tsx の順に探す。
    paths[name] =
      target.endsWith("/*") || target.endsWith("\\*")
        ? [`${at(target)}.ts`, `${at(target)}.tsx`, at(target)]
        : [at(target)];
  }
  const owned = [
    ...context.product.chain,
    ...context.product.parts,
    ...context.product.screens,
    ...context.product.beside.screens,
  ];
  const include = [
    at(join(root, "node_modules/vite/client.d.ts")),
    ...["src", "bin", "scripts", "tests"].map(
      (d) => `${at(join(root, d))}/**/*.ts`,
    ),
    `${at(join(root, "src"))}/**/*.tsx`,
    at(join(root, "../../template/tools/crdd-design-system-builder.ts")),
    "./*.ts",
    "./generated/*.tsx",
    // 置いただけの別の製品の UI は、見本を含めない。その見本は、所属する製品の部品を使う。
    ...context.product.beside.uis.map((x) => `${at(x.dir)}/*.ts`),
    ...owned.flatMap((x) => ["ts", "tsx"].map((e) => `${at(x.dir)}/**/*.${e}`)),
  ];
  put(
    file,
    `${JSON.stringify(
      {
        compilerOptions: {
          strict: true,
          skipLibCheck: true,
          noEmit: true,
          exactOptionalPropertyTypes: true,
          noUncheckedIndexedAccess: true,
          verbatimModuleSyntax: true,
          module: "ESNext",
          moduleResolution: "bundler",
          target: "ES2023",
          allowImportingTsExtensions: true,
          erasableSyntaxOnly: true,
          jsx: "react-jsx",
          typeRoots: [at(types)],
          types: ["node"],
          paths,
        },
        include,
        // 正式な定義の値を扱う試験は、緩めた設定で別に確かめる（scripts/typecheck.ts）。
        exclude: ["integration", "system"].map(
          (level) => `${at(join(root, "tests", level))}/official`,
        ),
      },
      null,
      1,
    )}\n`,
  );
  return file;
}
