/**
 * 製品の実装へ組み込む描画（UI-lib）の生成。
 *
 * @responsibility 設計レビューと同じ描画を、製品のフロントエンドが読み込むモジュール・型・テーマにする。閲覧画面・見本・通信は含めず、製品の名前や置き場所を持たない。
 * @trace ARCH-000003
 */
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "vite";
import { must } from "../contracts/must.ts";
import { assetsOf, fontFaces } from "../registry/assets.ts";
import { type Context, fromWork, head, put } from "../registry/context.ts";
import { bundleLibrary } from "./bundle.ts";
import { incidental } from "./output.ts";
import { generatedOf } from "./prepare.ts";
import { runNode } from "./process.ts";
import { compose } from "./product.ts";

const src = resolve(import.meta.dirname, ".."),
  home = resolve(src, ".."),
  slash = (p: string) => p.replaceAll("\\", "/");
/** 生成したファイルと、その中身の照合値の一覧。手で変えたもの・生成していないものを、作り直しで消さないために使う。 */
export const manifestFile = "generated.json";
type Manifest = { ui: string; files: Readonly<Record<string, string>> };
const digest = (file: string) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
const filesIn = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => !e.isDirectory() && !incidental.includes(e.name))
    .map((e) => slash(relative(dir, join(e.parentPath, e.name))))
    .sort();
function manifestIn(at: string): Manifest {
  try {
    const x = JSON.parse(readFileSync(at, "utf8")) as Partial<Manifest> | null;
    if (typeof x?.ui === "string" && x.files && typeof x.files === "object")
      return { ui: x.ui, files: x.files };
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause;
  }
  throw Error(
    `生成したものの一覧を読めない ${at}：版管理から戻すか、出力先を空にして作り直す`,
  );
}
/** 前回の生成物のままなら入れ替えてよい。製品の側が書いたものがあれば、名前を挙げて止める。 */
export function checkLibrary(out: string, ui: string): void {
  if (!existsSync(out)) return;
  if (!statSync(out).isDirectory())
    throw Error(`出力先がフォルダーではない ${out}`);
  const found = filesIn(out);
  if (!found.length) return;
  const link = found.find((f) => lstatSync(join(out, f)).isSymbolicLink());
  if (link)
    throw Error(
      `出力先に、ほかの場所へのリンクがある ${join(out, link)}：外してから作り直す`,
    );
  const at = join(out, manifestFile),
    made = existsSync(at) ? manifestIn(at) : undefined;
  if (made && made.ui !== ui)
    throw Error(`出力先に、ほかの UI の生成物がある ${out} ${made.ui}`);
  const other = found.filter(
    (f) => f !== manifestFile && made?.files[f] !== digest(join(out, f)),
  );
  if (other.length)
    throw Error(
      `出力先に、生成物ではない内容か、手で変えた生成物がある ${out} ${other.slice(0, 10).join("・")}`,
    );
}
/** 公開する描画。出力の中の場所 → 実体のファイル。 */
function entriesOf({ product, work }: Context): Record<string, string> {
  const at = (folder: string, name: string, key = name) =>
      [`${folder}/${name}`, generatedOf(work, key)] as const,
    { chain, beside } = product,
    environment = join(work, "environment.ts"),
    from = (to: string) => fromWork(work)(join(src, to));
  put(
    environment,
    `${head}/** 描画の環境。素材の所在・ブランドとテーマ・文言は、製品の側が渡す。 */\n` +
      `export {provideAssets} from ${from("renderers/web/assets.ts")}\n` +
      `export {requested} from ${from("renderers/web/modes.ts")}\n` +
      `export {str} from "@crdd/design"\n` +
      `export * from "@crdd/design/web"\n`,
  );
  return Object.fromEntries([
    ...product.parts.map((p) => at("components", p.key)),
    ...[...chain, ...beside.uis]
      .filter((u) => u.definition.view)
      .map((u) => at("applications", u.id)),
    ...[...product.screens, ...beside.screens].map((s) => at("screens", s.id)),
    ["environment", environment],
  ]);
}
/** 型宣言を作り、公開する描画から届くものだけを、出力の中の相対の参照に直して置く。 */
async function writeTypes(
  context: Context,
  entries: Readonly<Record<string, string>>,
  out: string,
): Promise<void> {
  const { modules, work } = context,
    made = join(work, "types"),
    config = join(work, "tsconfig.library.json"),
    root = commonOf([home, work, context.definitions]);
  put(
    config,
    JSON.stringify({
      extends: "./tsconfig.json",
      compilerOptions: {
        noEmit: false,
        declaration: true,
        emitDeclarationOnly: true,
        rootDir: root,
        outDir: made,
      },
      include: [],
      exclude: [],
      files: Object.values(entries).map(slash),
    }),
  );
  // 型検査は、誤りを標準出力へ書く。
  const {
    code,
    out: said,
    error,
  } = await runNode(
    [join(home, "node_modules/typescript/bin/tsc"), "-p", config],
    { keep: true },
  );
  if (code) throw Error(`UI-lib の型を作れない\n${said}${error}`);
  const sources = new Map(
      Object.entries(entries).map(([to, file]) => [slash(file), to]),
    ),
    /** 実体のファイル → 出力の中の場所（拡張子なし）。 */
    placeOf = (file: string) => {
      const own = sources.get(file);
      if (own) return own;
      const inside = (dir: string) => {
        const at = slash(relative(dir, file));
        return at.startsWith("../") || /^[A-Za-z]:/.test(at) ? undefined : at;
      };
      const [kind, at] = ([
        ["product", inside(work)],
        ["design", inside(src)],
        ["definitions", inside(context.definitions)],
      ].find(([, x]) => x) ?? []) as [string?, string?];
      if (!kind || !at) throw Error(`UI-lib の外の型を参照する ${file}`);
      return `types/${kind}/${at.replace(/\.tsx?$/, "")}`;
    },
    seen = new Set<string>(),
    waiting = [...sources.keys()];
  for (let file = waiting.pop(); file; file = waiting.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    const to = placeOf(file),
      at = join(made, relative(root, file)).replace(/\.tsx?$/, ".d.ts");
    let text = readFileSync(at, "utf8");
    for (const { start, end, value } of referencesIn(at, text)) {
      if (/^react(-dom)?(\/|$)/.test(value)) continue;
      const found = value.startsWith(".")
        ? slash(resolve(dirname(file), value))
        : modules[value] && slash(must(modules[value]));
      if (!found) throw Error(`UI-lib の型の参照先がない ${value} ← ${file}`);
      waiting.push(found);
      const path = posix.relative(posix.dirname(to), placeOf(found));
      text = `${text.slice(0, start)}${JSON.stringify(`${path.startsWith(".") ? path : `./${path}`}.js`)}${text.slice(end)}`;
    }
    write(join(out, `${to}.d.ts`), head + text);
  }
}
type Reference = { start: number; end: number; value: string };
/** 型宣言が読む、ほかのファイルの名前。後ろから順に返す。 */
function referencesIn(file: string, text: string): Reference[] {
  const { program, errors } = parseSync(file, text),
    found: Reference[] = [];
  if (errors.length) throw Error(`型宣言を読めない ${file}`);
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) {
      for (const y of x) walk(y);
      return;
    }
    if (!x || typeof x !== "object") return;
    const { source } = x as { source?: Partial<Reference> | null };
    if (typeof source?.value === "string") found.push(source as Reference);
    Object.values(x).forEach(walk);
  };
  walk(program.body);
  return found.sort((a, b) => b.start - a.start);
}
/** すべてを含む、最も深いフォルダー。 */
function commonOf(paths: readonly string[]): string {
  let at = resolve(must(paths[0]));
  while (paths.some((p) => relative(at, resolve(p)).startsWith("..")))
    at = dirname(at);
  return at;
}
function write(file: string, body: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
}
/** 一つの UI の UI-lib を、空の出力先へ作る。 */
export async function produceLibrary(
  definitions: string,
  id: string,
  area: string,
  out: string,
): Promise<void> {
  const { context } = await compose(definitions, id, area),
    { input } = (await import(
      pathToFileURL(must(context.modules["@product/runtime"])).href
    )) as {
      input: { css: string } & Record<
        "brands" | "defaultBrand" | "narrowWidth" | "defaultMode",
        unknown
      >;
    },
    { css, brands, defaultBrand, narrowWidth, defaultMode } = input,
    entries = entriesOf(context),
    assets = context.product.chain.flatMap(assetsOf);
  // 閲覧画面だけが読む値の一覧は渡さない。テーマの CSS は、ファイルとして渡す。
  await bundleLibrary(
    context,
    `export const input=${JSON.stringify({ css: "", brands, defaultBrand, narrowWidth, defaultMode })}`,
    entries,
    out,
  );
  await writeTypes(context, entries, out);
  write(join(out, "tokens/themes.css"), fontFaces(assets, "assets/") + css);
  for (const ui of context.product.chain)
    for (const a of assetsOf(ui))
      for (const f of [a.file, ...(a.notice ? [a.notice] : [])]) {
        const to = join(out, "tokens/assets", ui.namespace, a.kind, f);
        mkdirSync(dirname(to), { recursive: true });
        cpSync(join(ui.dir, "Assets", a.kind, f), to);
      }
  const files = Object.fromEntries(
    filesIn(out).map((f) => [f, digest(join(out, f))]),
  );
  write(
    join(out, manifestFile),
    `${JSON.stringify({ ui: id, files } satisfies Manifest, null, 1)}\n`,
  );
}
