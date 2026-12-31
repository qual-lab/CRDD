/**
 * 束を作る。
 *
 * @responsibility 描画（部品・CSS）と、それを使う閲覧画面・画面は、別の入口から別々に作る。
 * @trace ARCH-000003
 */

import { existsSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { build, type InlineConfig, type Plugin, parseSync } from "vite";
import { must } from "../contracts/must.ts";
import { type Context, locateModule } from "../registry/context.ts";

const home = resolve(import.meta.dirname, "../.."),
  slash = (p: string) => p.replaceAll("\\", "/");
/** 描画の束を使う側から見た、共有する実体。React と部品の Context を二重に持たせない。 */
const shared: Readonly<Record<string, string>> = {
  "shared:design": "Design",
  "shared:built-in": "Design.builtIn",
  "shared:react": "Design.React",
  "shared:jsx": "Design.jsx",
  "shared:dom": "Design.dom",
};
const reactParts: Readonly<Record<string, string>> = {
  react: "shared:react",
  "react/jsx-runtime": "shared:jsx",
  "react-dom/client": "shared:dom",
  "react-dom": "shared:design",
};
const host = slash(resolve(home, "src/viewer/system/system.ts")),
  builtIn = slash(resolve(home, "src/renderers/web/built-in/index.ts")),
  web = slash(resolve(home, "src/renderers/web/index.ts"));
/** 描画の束が公開するもの。UI・画面の描画は、使う側の束へ入れる。相対の書き方でも、指すファイルで見分ける。 */
function sharedOf(name: string, importer = ""): string | undefined {
  if (reactParts[name]) return reactParts[name];
  if (name === "@crdd/design/built-in") return "shared:built-in";
  if (
    /^@crdd\/design\/(web|icons|parts|host)$/.test(name) ||
    /^@ui\/\w+\/(?!ui$|screens\/)/.test(name)
  )
    return "shared:design";
  if (!name.startsWith(".")) return;
  const file = slash(resolve(dirname(importer), name));
  return file === builtIn
    ? "shared:built-in"
    : file === host || file === web
      ? "shared:design"
      : undefined;
}
/** 画面の束から見た、アプリケーションの束が公開する描画（UI・画面）の参照。 */
const viewed = (key: string) => `shared:view:${key}`;
/** 使う側の参照が、共有する束の公開名にあることを確かめる。束の中では未定義の値になるだけで、止まらないため。 */
function surfaceCheck(
  drawn: Bundled,
  views: Readonly<Record<string, View>>,
): Plugin {
  const surfaces: Readonly<Record<string, readonly string[]>> = {
    "shared:design": drawn.exports,
    "shared:built-in": drawn.builtIn,
    ...Object.fromEntries(
      Object.values(views).map((v) => [viewed(v.key), v.exports]),
    ),
  };
  return {
    name: "design-surface",
    enforce: "post",
    transform(code, id) {
      for (const s of this.parse(code).body) {
        if (
          (s.type !== "ImportDeclaration" &&
            s.type !== "ExportNamedDeclaration" &&
            s.type !== "ExportAllDeclaration") ||
          !s.source
        )
          continue;
        const from = String(s.source.value),
          own = views[from],
          surface =
            surfaces[own ? viewed(own.key) : (sharedOf(from, id) ?? "")];
        if (!surface) continue;
        // どの名前を渡すかが、束を作る時点で決まらない。
        if (s.type === "ExportAllDeclaration")
          throw Error(
            `描画の束の名前をまとめて公開し直せない ${from} ← ${slash(id)}`,
          );
        for (const x of s.specifiers) {
          const at =
            x.type === "ImportSpecifier"
              ? x.imported
              : x.type === "ExportSpecifier"
                ? x.local
                : undefined;
          if (x.type === "ImportDefaultSpecifier")
            throw Error(
              `描画の束を、名前を示さずに参照する ${from} ← ${slash(id)}`,
            );
          const name = at && ("name" in at ? at.name : at.value);
          if (name && !surface.includes(name))
            throw Error(
              "描画の束が公開していない名前 " +
                name +
                "（" +
                from +
                "） ← " +
                slash(id),
            );
        }
      }
    },
  };
}
/** 閲覧画面の実体。描画の束の入口（system.ts）と、そこから公開する表示領域（host.ts）は、束の一部として含む。 */
const isViewing = (file: string) =>
  file.startsWith(`${slash(resolve(home, "src/viewer"))}/`) &&
  file !== host &&
  file !== slash(resolve(home, "src/viewer/system/host.ts"));
/** CSS の @import の先も含めて、閲覧画面の CSS を取り込んでいないか。取り込む経路を返す。 */
function borrowed(file: string, path: readonly string[] = []): string[] {
  const route = [...path, slash(file)];
  if (isViewing(slash(file))) return route;
  if (path.includes(slash(file)) || !existsSync(file)) return [];
  for (const [, to] of readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/g)) {
    const found = borrowed(resolve(dirname(file), must(to)), route);
    if (found.length) return found;
  }
  return [];
}
/** 定義側は node_modules を持たない場所にある。React は Builder の一つだけを使う。 */
function linked(
  { modules }: Context,
  runtime: string,
  share: boolean,
  views: Readonly<Record<string, View>>,
): Plugin {
  const data = slash(must(modules["@product/runtime"]));
  return {
    name: "design-modules",
    enforce: "pre",
    async resolveId(name, importer) {
      if (share) {
        const own = views[name],
          id = own ? viewed(own.key) : sharedOf(name, importer);
        if (id) return { id, external: true };
      }
      if (/^@(product|ui|crdd\/design)(\/|$)/.test(name)) {
        const file = locateModule(modules, name);
        if (!file) throw Error(`参照先がない ${name} ← ${importer}`);
        return slash(file);
      }
      if (isBuiltin(name))
        throw Error(
          `ブラウザーの束に Node.js の処理が入る ${name} ← ${importer}`,
        );
      if (
        /^react(-dom)?(\/|$)/.test(name) &&
        importer &&
        !importer.startsWith(slash(home))
      )
        return this.resolve(name, resolve(home, "src/build/bundle.ts"), {
          skipSelf: true,
        });
      return;
    },
    // ブラウザーへは、Node.js の処理ではなく解決済みの値だけを渡す。
    load(id) {
      return slash(id) === data ? runtime : undefined;
    },
  };
}
/** 定義（構成・属性・方針）と、その書き方、定義から組み立てる構造のファイル。 */
const isDefining = (file: string) =>
  file === slash(resolve(home, "src/registry/logical.ts")) ||
  /\/(?:CMP|UDC|UI|SCR)-\d{6}\/.*\.ts$/.test(file) ||
  file.startsWith(`${slash(resolve(home, "src/contracts"))}/`);
type Node = { type: string; start: number; end: number };
/** 関数の中を除いて、呼び出しか、ほかの値の展開があるか。どちらも、束からは影響の有無が分からない。 */
function calls(x: unknown): boolean {
  if (Array.isArray(x)) return x.some(calls);
  if (!x || typeof x !== "object") return false;
  const { type } = x as Partial<Node>;
  if (type === "ArrowFunctionExpression" || type === "FunctionExpression")
    return false;
  return (
    type === "CallExpression" ||
    type === "NewExpression" ||
    type === "SpreadElement" ||
    Object.values(x).some(calls)
  );
}
/** 定義の値は、作るだけで外に影響しない。使わない値を束が落とせるように、それを束へ伝える。
 *  表示用の計算だけを読む描画へ、構成と属性の定義を配らないため。値も、値を作る式も変えない。 */
const definitionData: Plugin = {
  name: "design-definition-data",
  enforce: "pre",
  transform(code, id) {
    if (!isDefining(slash(id))) return;
    const found: Node[] = [];
    for (const s of parseSync(id, code).program.body) {
      if (s.type === "ExportDefaultDeclaration") found.push(s.declaration);
      const d = s.type === "ExportNamedDeclaration" ? s.declaration : s;
      if (d?.type === "VariableDeclaration")
        for (const x of d.declarations) if (x.init) found.push(x.init);
    }
    let out = code;
    for (const x of found.filter(calls).sort((a, b) => b.start - a.start))
      out = `${out.slice(0, x.start)}/* @__PURE__ */ (() => (${out.slice(x.start, x.end)}))()${out.slice(x.end)}`;
    return { code: out, map: null, moduleSideEffects: false };
  },
};
/** アプリケーションの束が公開する、UI・画面の描画の一つ。 */
export type View = {
  /** 公開名。 */
  key: string;
  exports: readonly string[];
};
export type Bundled = {
  exports: readonly string[];
  /** 組み込みの描画要素の公開名。 */
  builtIn: readonly string[];
  /** 参照の名前 → 公開する UI・画面の描画。アプリケーションの束だけが持つ。 */
  views: Readonly<Record<string, View>>;
  /** 束に入ったモジュール。 */
  modules: readonly string[];
  /** そのうち、使う所がなくて落とされたものを除く。 */
  kept: readonly string[];
};
/** 描画の束にある React・部品の描画・製品のデータを、使う側の束がもう一度取り込んでいないこと。二つあると、部品どうしの Context が別物になり、画面の数だけ同じデータを配る。
 *  定義の書き方（contracts と @crdd/design）と、React を使わない定数だけの .ts（定義と描画が同じ表を読むもの）は、小さく、二つあっても同じ値なので数えない。 */
function twice({ modules, work }: Context, drawn: Bundled, used: Bundled) {
  const one = new Set(drawn.modules),
    kept = new Set(used.kept),
    both = new Set(drawn.kept),
    made = slash(resolve(work)),
    writing = slash(must(modules["@crdd/design"])),
    drawing = `${slash(resolve(home, "src/renderers"))}/`;
  return used.modules.filter(
    (m) =>
      one.has(m) &&
      ((kept.has(m) &&
        both.has(m) &&
        (m === host ||
          m.startsWith(drawing) ||
          (dirname(m) === made && m !== writing))) ||
        /\/node_modules\/(?:react|react-dom|scheduler)\//.test(m) ||
        (/\/generated\//.test(m) &&
          (m.endsWith(".tsx") ||
            /from\s*['"]react/.test(readFileSync(m, "utf8"))))),
  );
}
/** アプリケーションの束が持つ描画・見本・起動の処理を、画面の束がもう一度取り込んでいないこと。画面の数だけ、UI 全体を配ることになる。
 *  見本の書き方（contracts）は、React も状態も持たず、二つあっても同じ値なので数えない。 */
function copied(application: Bundled, used: Bundled): readonly string[] {
  const one = new Set(application.kept),
    writing = `${slash(resolve(home, "src/contracts"))}/`;
  return used.kept.filter(
    (m) => one.has(m) && !m.startsWith("\0") && !m.startsWith(writing),
  );
}
/** drawn（描画の束）を渡すと、使う側の束として参照と重複を照合する。渡さなければ、描画の束そのものを作る。
 *  application を渡すと画面の束として、UI・画面の描画もそこから使う。publishes を渡すとアプリケーションの束として、参照の名前ごとの公開名を控える。 */
export async function bundle(
  context: Context,
  runtime: string,
  entry: string,
  out: {
    dir: string;
    name: string;
    global: string;
    drawn?: Bundled;
    application?: Bundled;
    publishes?: Readonly<Record<string, string>>;
  },
): Promise<Bundled> {
  const share = out.drawn !== undefined,
    views = out.application?.views ?? {},
    published: Record<string, View> = {};
  let offered: readonly string[] = [];
  const config: InlineConfig = {
    root: home,
    configFile: false,
    publicDir: false,
    logLevel: "warn",
    plugins: [
      linked(context, runtime, share, views),
      definitionData,
      react(),
      ...(out.drawn ? [surfaceCheck(out.drawn, views)] : []),
      {
        name: "design-built-in",
        buildEnd(error) {
          // 束を作れなかったときは、その理由をそのまま伝える。
          if (error) return;
          if (!share) offered = this.getModuleInfo(builtIn)?.exports ?? [];
          for (const [name, key] of Object.entries(out.publishes ?? {}))
            published[name] = {
              key,
              exports:
                must(this.getModuleInfo(slash(must(context.modules[name]))))
                  .exports ?? [],
            };
        },
      },
    ],
    define: { "process.env.NODE_ENV": '"production"' },
    build: {
      outDir: out.dir,
      emptyOutDir: false,
      copyPublicDir: false,
      modulePreload: false,
      target: "es2022",
      lib: {
        entry,
        name: out.global,
        formats: ["iife"],
        fileName: () => `${out.name}.js`,
        cssFileName: out.name,
      },
      rollupOptions: {
        output: {
          globals: {
            ...shared,
            ...Object.fromEntries(
              Object.values(views).map((v) => [
                viewed(v.key),
                `Assembly.${v.key}`,
              ]),
            ),
          },
        },
      },
    },
  };
  const result = await build(config),
    chunks = (Array.isArray(result) ? result : [result])
      .flatMap((r) => ("output" in r ? r.output : []))
      .filter((c) => c.type === "chunk");
  const made = {
      exports: chunks.flatMap((c) => c.exports),
      builtIn: offered,
      views: published,
      modules: chunks.flatMap((c) => c.moduleIds.map(slash)),
      kept: chunks.flatMap((c) =>
        Object.entries(c.modules)
          .filter(([, x]) => x.renderedLength > 0)
          .map(([m]) => slash(m)),
      ),
    },
    again = out.drawn ? twice(context, out.drawn, made) : [],
    shipped = out.application ? copied(out.application, made) : [];
  // 直接の参照は読み込みの時点で止める。ここでは、中継のファイルと CSS を経由した取り込みを見つける。
  const indirect = share
    ? []
    : made.modules
        .map((m) => m.replace(/^\0/, "").replace(/\?.*$/, ""))
        .flatMap((m) =>
          m.endsWith(".css") ? [borrowed(m)] : isViewing(m) ? [[m]] : [],
        )
        .filter((r) => r.length);
  // 定義の一覧を読むのは閲覧画面だけ。描画と画面の束には、表示用の計算だけが入る。
  const marks = slash(resolve(home, "src/contracts/composition.ts")),
    reads = made.modules.includes(
      slash(must(context.modules["@product/definitions"])),
    );
  if (
    !reads &&
    chunks.some((c) =>
      Object.entries(c.modules).some(
        ([m, x]) => slash(m) === marks && x.renderedLength > 0,
      ),
    )
  )
    throw Error(
      `構成の定義が描画の束に残る ${out.name}：${made.modules.filter((m) => /\/(?:UDC|CMP|UI|SCR)-\d{6}\/definition\.ts$/.test(m)).join("・")}（最上位の値を分割して受け取らず、一つの名前で受ける）`,
    );
  if (indirect.length)
    throw Error(
      `描画から閲覧画面への参照 ${indirect.map((r) => r.join(" → ")).join("・")}`,
    );
  if (again.length)
    throw Error(`描画の束と二重に取り込む ${out.name}：${again.join("・")}`);
  if (shipped.length)
    throw Error(
      `アプリケーションの束と二重に取り込む ${out.name}：${shipped.join("・")}`,
    );
  return made;
}
/** 製品の実装へ渡すモジュール。描画の束と同じ準備を通し、公開する描画ごとに一つのファイルにする。React は製品のものを使い、共有する処理は二重に持たせない。 */
export async function bundleLibrary(
  context: Context,
  runtime: string,
  entries: Readonly<Record<string, string>>,
  dir: string,
): Promise<void> {
  const result = await build({
      root: home,
      configFile: false,
      publicDir: false,
      logLevel: "warn",
      plugins: [linked(context, runtime, false, {}), definitionData, react()],
      define: { "process.env.NODE_ENV": '"production"' },
      build: {
        outDir: dir,
        emptyOutDir: false,
        copyPublicDir: false,
        modulePreload: false,
        target: "es2022",
        minify: false,
        cssCodeSplit: false,
        lib: {
          entry: { ...entries },
          formats: ["es"],
          fileName: (_, name) => `${name}.js`,
          cssFileName: "tokens/components",
        },
        rollupOptions: {
          external: /^react(-dom)?(\/|$)/,
          // 元のファイルの場所を書き残さない。作業領域の名前が入り、作り直すたびに中身が変わる。
          experimental: { attachDebugInfo: "none" },
          // 公開する描画のファイルに、実体をそのまま置く。中継だけのファイルを作らない。
          preserveEntrySignatures: "allow-extension",
          output: { chunkFileNames: "shared/[name].js" },
        },
      },
    }),
    modules = (Array.isArray(result) ? result : [result])
      .flatMap((r) => ("output" in r ? r.output : []))
      .flatMap((c) => (c.type === "chunk" ? c.moduleIds : []))
      .map((m) => slash(m).replace(/^\0/, "").replace(/\?.*$/, "")),
    samples = `${slash(resolve(context.work, "samples"))}/`,
    alien = modules.filter((m) => isViewing(m) || m.startsWith(samples));
  if (alien.length)
    throw Error(
      `製品へ渡す描画に、閲覧画面か見本が入る ${[...new Set(alien)].join("・")}`,
    );
}
