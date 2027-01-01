/**
 * @packageDocumentation
 * @responsibility 正式な定義（04_UI/Definitions）から組み立てた製品を、Node で読む補助。
 * @trace ERB-IT-051
 * @level IT
 * @scope 試験の準備
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { registerHooks } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseSync, transformSync } from "rolldown/utils";
import { compose } from "../../src/build/product.ts";
import { openArea } from "../../src/build/work-area.ts";
import { fillString, isStr } from "../../src/contracts/strings.ts";
import { generatedOf } from "../../src/build/prepare.ts";
import { locateModule } from "../../src/registry/context.ts";
const src = resolve(import.meta.dirname, "../../src");
export const repository = resolve(import.meta.dirname, "../../../..");
export const definitionsRoot = join(repository, "04_UI/Definitions");
/** 描画の部品を Node で読むための変換。source で、読む前の本文を差し替えられる。 */
export const loading: { source: (file: string, text: string) => string } = {
  source: (_, text) => text,
};
registerHooks({
  resolve: (name, context, next) =>
    /\.(css|svg|png|jpg)$/.test(name)
      ? { url: 'data:text/javascript,export default ""', shortCircuit: true }
      : /^react(-dom)?(\/|$)/.test(name)
        ? next(name, { ...context, parentURL: import.meta.url })
        : next(name, context),
  load(url, context, next) {
    if (/\.(css|svg|png|jpg)$/.test(url))
      return {
        format: "module",
        source: 'export default ""',
        shortCircuit: true,
      };
    if (
      !url.startsWith("file:") ||
      !/\.tsx?$/.test(url) ||
      url.includes("node_modules")
    )
      return next(url, context);
    const file = fileURLToPath(url),
      out = transformSync(
        file,
        loading.source(file, readFileSync(file, "utf8")),
        { jsx: { runtime: "automatic" } },
      );
    if (out.errors.length) throw Error(file + JSON.stringify(out.errors));
    return { format: "module", source: out.code, shortCircuit: true };
  },
});
/** 製品の範囲ごとに中身が決まり、静的な型を持たない値。 */
// biome-ignore lint/suspicious/noExplicitAny: 製品の範囲ごとに中身が決まるため
export type Free = any;
const area = openArea(
  join(repository, ".crdd-tmp/tests/design-system-builder"),
  "official",
);
process.on("exit", area.close);
export const { context } = await compose(
  definitionsRoot,
  "UI-000021",
  join(area.dir, "work"),
);
export const product = context.product;
export const load = (name: string): Promise<Free> => {
  const file = name.startsWith("@")
    ? locateModule(context.modules, name)
    : join(src, `${name}.ts`);
  if (!file) throw Error(`参照先がない ${name}`);
  return import(pathToFileURL(file).href);
};
const { structure: raw } = await load("contracts/attributes"),
  { roles } = await load("@product/roles");
export const structure = (
  definitions: unknown,
  kinds: unknown,
  customs?: unknown,
) => raw(definitions, kinds, roles, customs);
/** 部品のフォルダー。 */
export const folder = (key: string) => {
  const p = product.parts.find((p) => p.key === key);
  if (!p) throw Error(`部品がない ${key}`);
  return p.dir;
};
/** 生成済みの出力。 */
export const output = join(repository, "04_UI/Design_System");
export const text = (file: string) => readFileSync(file, "utf8");
/** フォルダーの中の全ファイル。なければ空。 */
export const filesOf = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true })
        .map((f) => join(dir, String(f)))
        .filter((f) => statSync(f).isFile())
    : [];
/** 定義の中だけで使う計算。外へ公開しないため、一時領域に置いた写しにだけ公開を足して読む。 */
export const internals = (
  key: string,
  names: readonly string[],
): Promise<Free> => {
  const at = join(context.work, `${key}.internals.ts`);
  writeFileSync(
    at,
    `${text(join(folder(key), "definition.ts"))}\nexport { ${names.join(", ")} };\n`,
  );
  return import(pathToFileURL(at).href);
};
/** 構成から生成した描画。生成しない部品・画面では空。 */
export const madeFiles = (key: string) =>
  [generatedOf(context.work, key)].filter((f) => existsSync(f));
/** 定義を変えて確かめるための複製。表示用の計算（関数）は、同じ関数を指す。 */
export const copy = <T>(v: T): T =>
  Array.isArray(v)
    ? (v.map(copy) as T)
    : v && typeof v === "object"
      ? (Object.fromEntries(
          Object.entries(v).map(([k, x]) => [k, copy(x)]),
        ) as T)
      : v;
/** UI の共通の描画。 */
export const uiFiles = (part: string) =>
  product.chain.flatMap((u) => filesOf(join(u.dir, part)));
export const valuesOf = (from: object): Free[] => Object.values(from);
export const entriesOf = (from: object): [string, Free][] =>
  Object.entries(from);
/** 定義に書いた算出値と処理。確認の宣言は、描画と同じ共通の処理へつなぐ。space は、確認の種類の名前空間。
 *  確認を出す ask は、画面が待っている確認を覚える setRequest から作る。 */
export async function wiredOf(
  d: Free,
  space = "",
): Promise<{
  getters: Record<string, Free>;
  methods: Record<string, Free>;
  ask: (
    setRequest: (next: Free) => void,
  ) => (name: string, args?: Free) => void;
}> {
  const { asked, lapsing, passing, settling } = await load(
      "renderers/web/asking",
    ),
    [leave] = Object.values<Free>(d.guards ?? {}),
    messages = d.messages ?? {},
    waits =
      leave ||
      Object.values<Free>(messages).some((m) => m.confirm !== undefined),
    getters: Record<string, Free> = Object.fromEntries(
      entriesOf(d.properties).flatMap(([k, p]) =>
        p.get === undefined ? [] : [[k, p.get]],
      ),
    ),
    methods: Record<string, Free> = {};
  for (const [k, m] of entriesOf(d.methods)) {
    if (typeof m === "function") methods[k] = m;
    else if (!m.through) methods[k] = m.run;
    else {
      const { start, decide } = passing(
        m.through.guard,
        m.through.purpose,
        m.run,
      );
      Object.assign(methods, { [k]: start, decideLeave: decide });
    }
  }
  if (waits) {
    getters.lapsed = lapsing(space, messages);
    methods.settle = settling(space, messages, leave?.ask);
  }
  if (leave) {
    methods.unsaved = (scope: Free) =>
      typeof leave.when === "string" ? !!scope[leave.when] : leave.when(scope);
    methods.confirmLeave = (scope: Free, turn: string, purpose: Free) =>
      scope.ask(leave.ask, { ...leave.args?.(scope), turn, purpose });
  }
  return {
    getters,
    methods,
    ask: (setRequest) => (name, args) => setRequest(asked(space, name, args)),
  };
}
/** 本文の構文の木。 */
export const treeOf = (
  file: string,
  body: string,
): { errors: unknown[]; program: Free } => parseSync(file, body);
const drafts: Readonly<Record<string, string>> = Object.fromEntries(
  (
    [
      ["Standard", "UI-000024"],
      ["Workbench", "UI-000021"],
    ] as const
  ).flatMap(([namespace, ui]) =>
    Object.entries(
      JSON.parse(
        readFileSync(join(definitionsRoot, ui, "Strings/strings.json"), "utf8"),
      ) as Record<string, { draft: string }>,
    ).map(([key, e]) => [`${namespace}.${key}`, e.draft]),
  ),
);
/** 値の中の文言（意味 ID）を、仮文言の文へ直す。利用者が読む文を確かめる試験で使う。 */
export function said(v: Free): Free {
  if (Array.isArray(v)) return v.map(said);
  if (!v || typeof v !== "object") return v;
  if (isStr(v)) {
    const draft = drafts[v.id];
    if (draft === undefined) throw Error(`意味 ID の定義がない ${v.id}`);
    return fillString(draft, said(v.params ?? {}), "ja-JP");
  }
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, said(x)]));
}
