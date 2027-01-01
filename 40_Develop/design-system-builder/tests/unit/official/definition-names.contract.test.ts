/**
 * @packageDocumentation
 * @responsibility Builder のコードに、定義が所有する名前が残っていないことを確かめる。名前の一覧は定義から作り、ここに手で書かない。
 * @trace ERB-UT-045
 * @level UT
 * @scope Builder のソースと共通の入口
 * @boundary リポジトリ内の一時領域
 */

import { must } from "../../../src/contracts/must.ts";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import {
  area,
  builder,
  clean,
  definitions,
  repository,
  walk,
} from "../../support/area.ts";
import { parseSync } from "rolldown/utils";
import {
  builtIn,
  builtIns,
  builtInMark,
  surfaceParts,
} from "../../../src/contracts/built-in.ts";
import type { Definition } from "../../../src/contracts/attributes.ts";
import type { UIDefinition } from "../../../src/contracts/ui.ts";
import { definitionOf } from "../../../src/registry/collect.ts";
import { kebab } from "../../../src/renderers/web/automatic.ts";

// biome-ignore lint/suspicious/noExplicitAny: 外部の構文の木は、種類を見てから読む
type Free = any;
const treeOf = (
  file: string,
  body: string,
): { errors: unknown[]; program: Free } => parseSync(file, body);
/** 共通の Token の定義にある役割の名前。 */
const rolesIn = (node: object, path: readonly string[] = []): string[] =>
  "$type" in node
    ? [path.join(".")]
    : Object.entries(node).flatMap(([k, v]) =>
        k.startsWith("$") ? [] : rolesIn(v as object, [...path, k]),
      );
/** 構成に書いた部位の名前と、同じ部位を置き分ける ID。 */
const partsIn = (node: unknown): readonly string[] => {
  if (!node || typeof node !== "object") return [];
  const { part, id } = node as { part?: unknown; id?: unknown };
  return [
    ...(typeof part === "string" ? [part, id ?? part] : []),
    ...Object.values(node).flatMap(partsIn),
  ].filter((x) => typeof x === "string");
};
const read = (f: string) => readFileSync(f, "utf8"),
  ids = readdirSync(definitions),
  slash = (p: string) => p.replaceAll("\\", "/");
/** 組み込みの描画の種類・役割と、根の面が受け持つ論理部位。部品と同じ語があっても、共通契約の語として組み込みの契約と描画だけが使う。 */
const vocabulary: ReadonlySet<string> = new Set([
    ...surfaceParts,
    ...builtIns.flatMap((x) => [x, ...must(builtIn(builtInMark + x)).roles]),
  ]),
  drawers =
    /^(?:contracts\/(?:built-in|ui)\.ts|renderers\/web\/(?:built-in\/[\w-]+\.tsx?|automatic\.ts|bindings\.ts|compose\.ts|stylesheet\.ts))$/,
  /** ほかの場所では、役割を読む行だけに限る。 */
  asked = /\brole\b/;
/** 共通契約の語として使う場所。範囲（ファイルとコードの形）と理由を必ず書き、使わなくなった許可も誤りにする。 */
const allowed: readonly {
  word: string;
  files: RegExp;
  /** 許すコードの形。ファイルの中でも、この形の行だけを認める。 */
  code: RegExp;
  reason: string;
}[] = [
  {
    word: "crdd",
    files:
      /^(?:build\/(?:bundle|library|prepare|product|relations|viewer)|registry\/(?:authored|collect|context|hooks|string-usage)|renderers\/web\/(?:compose|built-in\/image)|viewer\/system\/(?:system|opening))\.tsx?$/,
    code: /@\(?(?:[\w|]*\|)?@?crdd(?:\\\\?\/|\/|\|)|@crdd\|react|^const entrance = "@crdd\/design";$/,
    reason: "公開入口 @crdd/design の名前。ブランドの ID ではない",
  },
  {
    word: "default",
    files:
      /^(?:contracts\/(?:ui|screen)|registry\/collect|build\/generate)\.ts$/,
    code: /default で定義を公開していない|as \{ default\?: unknown \}\)\.default|\(k\) => k !== "default"\)/,
    reason: "モジュールの既定の公開（export default）。テーマの名前ではない",
  },
  {
    word: "default",
    files:
      /^(?:contracts\/(?:placement|normalize)|renderers\/web\/compose|build\/generate|viewer\/common\/contract|registry\/usage)\.ts$/,
    code: /default: initial|usual = s\.default|(?:spec|s|to)\.default [!=]== undefined|specOf\(must\(inputs\[k\]\)\)\.default|default: own|p\.default [!=]== undefined|"type", (?:"state"|"of", "note"), "default"|default (?:と|か) initial|JSON\.stringify\(s\.default\)/,
    reason: "公開入力と状態の標準値の項目（default）。テーマの名前ではない",
  },
  {
    word: "default",
    files: /^contracts\/normalize\.ts$/,
    code: /^"default",$/,
    reason: "公開入力の標準値の項目（default）。テーマの名前ではない",
  },
  {
    word: "default",
    files: /^flow\/(?:place|read)\.ts$/,
    code: /literal\((?:specOf\(input\)|states\[k\]\?)\.default\);$/,
    reason: "公開入力と状態の標準値の項目（default）。テーマの名前ではない",
  },
  {
    word: "default",
    files:
      /^(?:contracts\/materials\.ts|renderers\/web\/material\/index\.tsx)$/,
    code: /"required", "default", "min"|\["default", "min", "max"\]|required と default は|`default が|\b(?:x|p)\.default\b/,
    reason: "質感の値の標準値の項目（default）。テーマの名前ではない",
  },
  {
    word: "Identifier",
    files: /^flow\/read\.ts$/,
    code: /^case "Identifier":(?: \{)?$|\(\?:MemberExpression\|Identifier\)|\b(?:n|at|f|id|to|x|callee)\??\.type [!=]== "Identifier"/,
    reason: "定義の本文を読む構文木の種類。部品の名前ではない",
  },
  {
    word: "default",
    files: /^renderers\/web\/compose\.ts$/,
    code: /arguments await break case catch class/,
    reason: "JavaScript の予約語の一覧。テーマの名前ではない",
  },
  {
    word: "default",
    files:
      /^(?:build\/words|registry\/string-usage|renderers\/web\/compose)\.ts$/,
    code: /specOf\(x\)\.default|\(x as InputSpec\)\.default|said\(x\.default|\(\?:export\|default\|async|includes\("default"\)|\{ default: d, type \}/,
    reason: "入力の標準値の項目と、JavaScript の予約語。テーマの名前ではない",
  },
  {
    word: "default",
    files: /^renderers\/web\/built-in\/structure\.ts$/,
    code: /cursor:default\}/,
    reason: "CSS のポインターの形。テーマの名前ではない",
  },
  {
    word: "Identifier",
    files: /^(?:build\/(?:generate|rules)|flow\/source)\.ts$/,
    code: /(?:\.type [!=]==|\{ type:|case) "Identifier"|"JSXIdentifier" \|\| n\?\.type === "Identifier"/,
    reason: "構文の木の節の種類。部品の名前ではない",
  },
  {
    word: "Container",
    files: /^contracts\/root\.ts$/,
    code: /^export const rootPart = "Container";$/,
    reason:
      "すべての部品が持つ根の部位の名前。ここだけで決め、ほかは rootPart を参照する",
  },
  {
    word: "Text",
    files:
      /^(?:contracts\/attributes|generator\/design|resolver\/palette|renderers\/web\/bindings)\.ts$/,
    code: /: "Text";|role: "Text は|role === "Text"|^Text: (?:"color"|undefined),$/,
    reason: "属性の用途（Role）の名前。文字の部品の名前ではない",
  },
  {
    word: "Text",
    files: /^contracts\/style-properties\.ts$/,
    code: /^Flow: \{/,
    reason: "並べ方の値（文の流れに置く）。文字の部品の名前ではない",
  },
  {
    word: "Divider",
    files: /^contracts\/attributes\.ts$/,
    code: /Border\|Divider\|Line/,
    reason:
      "用途を書かない部位の標準（roleOf）。部位の名前の規則で、明示した role が優先する",
  },
  {
    word: "Accent",
    files: /^contracts\/attributes\.ts$/,
    code: /^"Accent",$/,
    reason: "状態として使う意味の種別の名前",
  },
  {
    word: "Spacing",
    files:
      /^(?:contracts\/style-properties|generator\/appearance)\.ts$|^viewer\/system\/(?:logical-book|semantic-book)\.tsx$/,
    code: /input: "Spacing"|export type Spacing=|kind === "Spacing"|"Type", "Spacing", "Dimensions"/,
    reason: "間隔の属性の型と、値の章の名前。段階と値は方針の spacing から読む",
  },
  {
    word: "Standard",
    files: /^viewer\/common\/index\.ts$/,
    code: /"Standard（CMP）"/,
    reason:
      "目次の区分の表示名（CMP は Standard、UDC は Custom）。名前空間ではない",
  },
  {
    word: "Card",
    files: /^viewer\/system\/(?:catalog-page|live|placed)\.tsx$/,
    code: /^Card: \(\) => \($|s\.Card && <s\.Card \/>|sample\.Card;|<Card \/>/,
    reason: "見本の契約（Sample）の項目。一覧に出す小さな見本を受け取る場所",
  },
  {
    word: "Badge",
    files: /^viewer\/system\/guides\.tsx$/,
    code: /guide\.Badge;|Badge && <Badge |^<Badge id=\{id\} \/>$/,
    reason: "案内の契約（Guide）の項目。状態の表示を受け取る場所",
  },
  {
    word: "Tree",
    files: /^viewer\/system\/palette-book\.tsx$/,
    code: /^<Tree (?:key=\{i\} )?p=\{p\} at=/,
    reason: "Color Palette の中で定義した、由来の経路の表示",
  },
  {
    word: "Dialog",
    files: /^viewer\/system\/palette-book\.tsx$/,
    code: /^<\/?Dialog/,
    reason: "Color Palette の中で定義した、色の詳細の表示",
  },
  {
    word: "crdd",
    files:
      /^(?:build\/samples\.ts|viewer\/(?:system\/icons|screens\/live-screen)\.tsx)$/,
    code: /from "@crdd\/design\/(?:live|guide|web|icons)"/,
    reason: "公開入口 @crdd/design の名前。ブランドの ID ではない",
  },
  {
    word: "crdd",
    files: /^flow\/read\.ts$/,
    code: /\(s\.source as Node\)\.value === "@crdd\/design"/,
    reason:
      "公開入口 @crdd/design から取り込んだ名前を見分ける。ブランドの ID ではない",
  },
  {
    word: "Change",
    files: /^build\/samples\.ts$/,
    code: /`on\$\{upper\(input\)\}Change`/,
    reason:
      "値の書き戻しを受ける、公開の通知の名前（on…Change）。役割の群ではない",
  },
  {
    word: "default",
    files: /^(?:build|contracts)\/samples?\.ts$/,
    code: /^default: _,$|spec\.default !== undefined/,
    reason: "公開入力の標準値の項目（default）。テーマの名前ではない",
  },
  {
    word: "Typography",
    files: /^(?:contracts\/guide\.ts|viewer\/system\/measures\.tsx)$/,
    code: /`Typography\.\$\{x\.(?:size|weight|line|family)\}\.|^<small>$/,
    reason:
      "ガイドの寸法表が、文字の値の種別を引く名前。段階と値は定義から読む",
  },
  {
    word: "Spacing",
    files: /^viewer\/system\/measures\.tsx$/,
    code: /^\{kind === "Spacing" && spacing && \($/,
    reason: "ガイドの寸法表の種別の名前。段階と値は定義から読む",
  },
];
type Found = {
  file: string;
  line: number;
  kind: string;
  word: string;
  code: string;
};
/** CSS と HTML の、注釈を除いた行ごとの本文。 */
const plain = (s: string) =>
  s
    .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, (m) =>
      "\n".repeat(m.split("\n").length - 1),
    )
    .split("\n");
/** 名前の書かれ方。string は文字列・正規表現・要素の本文、name はキー・プロパティ・要素の名前、class は class として渡す文字列、chain は連なるプロパティ、number は数値。
 *  変数を経由した class と文字列の連結で作る名前は、構文だけでは分からない。Builder の中で付けた識別子と CSS の変数名は、定義の名前を指すとは限らない。どちらも対象にしない。 */
type Seen = {
  how: "string" | "name" | "class" | "chain" | "number";
  text: string;
  line: number;
};
/** コードに書かれた名前を、構文の木から集める。注釈と型は見ない。 */
function written(file: string, body: string): Seen[] {
  const { program, errors } = treeOf(file, body),
    out: Seen[] = [],
    line = (at: number) => body.slice(0, at).split("\n").length;
  assert.deepEqual(errors, [], file);
  // biome-ignore lint/suspicious/noExplicitAny: 外部の構文の木は、種類を見てから読む
  (function visit(n: any, inClass: boolean): void {
    if (Array.isArray(n)) {
      for (const x of n) visit(x, inClass);
      return;
    }
    if (
      !n ||
      typeof n !== "object" ||
      /^TS(?!TypeAssertion).*(?:Type|Interface)/.test(n.type)
    )
      return;
    const put = (how: Seen["how"], text: string) =>
        out.push({ how, text, line: line(n.start) }),
      key = (k: Free) => k?.name ?? k?.value,
      classy = (k: Free) =>
        /^class(?:Name)?$/.test(key(k?.property ?? k) ?? ""),
      called = n.type === "CallExpression" ? key(n.callee?.property) : "",
      asClass =
        inClass ||
        (/^(?:JSXAttribute|Property)$/.test(n.type) &&
          /^class(?:Name)?$/.test(key(n.name ?? n.key) ?? "")) ||
        (n.type === "CallExpression" &&
          (n.callee?.object?.property?.name === "classList" ||
            called === "getElementsByClassName" ||
            (called === "setAttribute" && classy(n.arguments[0])))) ||
        (/^(?:Binary|Assignment)Expression$/.test(n.type) &&
          (classy(n.left) || classy(n.right)));
    if (n.type === "Literal") {
      const text = n.regex ? n.regex.pattern : n.value;
      if (typeof text === "string") {
        put("string", text);
        if (inClass) put("class", text);
      } else if (typeof text === "number") put("number", String(text));
    } else if (n.type === "TemplateElement") {
      put("string", n.value.cooked);
      if (inClass) put("class", n.value.cooked);
    } else if (n.type === "JSXText") put("string", n.value);
    else if (n.type === "JSXIdentifier") put("name", n.name);
    else if (n.type === "TSEnumMember") put("name", key(n.id) ?? "");
    else if (n.type === "MemberExpression" && !n.computed) {
      put("name", key(n.property) ?? "");
      const path: string[] = [];
      for (let at = n; at?.type === "MemberExpression"; at = at.object)
        path.unshift(at.computed ? "" : key(at.property));
      put("chain", path.join("."));
    } else if (
      n.type === "Property" &&
      !n.computed &&
      n.key.type === "Identifier"
    )
      put("name", n.key.name);
    for (const k in n)
      if (k !== "start" && k !== "end" && typeof n[k] === "object")
        visit(n[k], asClass);
  })(program, false);
  return out;
}
function names() {
  const table = new Map<string, Set<string>>(),
    add = (kind: string, ...words: string[]) => {
      const s = table.get(kind) ?? new Set<string>();
      for (const w of words) if (w) s.add(w);
      table.set(kind, s);
    };
  for (const id of ids) {
    const dir = join(definitions, id);
    add("ID", id);
    const md = ["component_definition.md"]
      .map((f) => join(dir, f))
      .find((f) => existsSync(f));
    if (md)
      add(
        "部品",
        /^- 技術キー: `Components\/(\w+)`/m.exec(read(md))?.[1] ?? "",
      );
    if (/^(?:CMP|UDC)-/.test(id) && existsSync(join(dir, "definition.ts"))) {
      // 描画は、部品と部位の名前から class を作る。
      const { owner, composition } = definitionOf(
        join(dir, "definition.ts"),
      ) as Definition;
      add(
        "部品の内部の class",
        ...partsIn(composition).map((x) => `${kebab(owner)}-${kebab(x)}`),
      );
    }
    if (/^UI-/.test(id) && existsSync(join(dir, "definition.ts"))) {
      const d = definitionOf(join(dir, "definition.ts")) as UIDefinition;
      add("名前空間", d.namespace);
      add("条件の値", String(d.conditions?.narrow?.maxWidth ?? ""));
    }
    for (const f of walk(dir).filter((f) => !/[\\/]Trials[\\/]/.test(f))) {
      const at = slash(relative(dir, f));
      if (/^Tokens\/.*\.tokens\.json$/.test(at))
        for (const r of rolesIn(JSON.parse(read(f)).Semantic.Base)) {
          add("役割", r);
          add(
            "役割の群",
            r.split(".").slice(0, -1).join("."),
            must(r.split(".")[0]),
          );
        }
      if (/^Brands\/[^/]+\/brand\.json$/.test(at)) {
        add("ブランド", must(at.split("/")[1]));
        add(
          "テーマ",
          ...Object.keys(
            (JSON.parse(read(f)) as { themes?: object }).themes ?? {},
          ),
        );
      }
    }
  }
  return table;
}
export function scan(
  files: readonly string[],
  table: ReadonlyMap<string, ReadonlySet<string>>,
): Found[] {
  const word = new Map(
      [...table].flatMap(([kind, s]) => [...s].map((w) => [w, kind] as const)),
    ),
    pattern = new RegExp(
      "(?<![\\w-])(?:" +
        [...word.keys()]
          .sort((a, b) => b.length - a.length)
          .map(
            (w) =>
              w.replace(/[.]/g, "\\.") +
              (word.get(w) === "条件の値"
                ? "(?=(?:px)?(?![\\w-]))"
                : "(?![\\w-])"),
          )
          .join("|") +
        ")",
      "g",
    ),
    out: Found[] = [];
  for (const file of files) {
    const body = read(file),
      lines = body.split("\n"),
      seen: Seen[] = file.endsWith(".css")
        ? // CSS では class の選択子と数値だけを見る。
          plain(body).flatMap((l, i) =>
            [
              ...l.matchAll(
                /\.[a-z][\w-]*|\[[^\]]*\]|\b\d{3,}(?=px)|--[\w-]+/gi,
              ),
            ].map((m) => ({ how: "string" as const, text: m[0], line: i + 1 })),
          )
        : file.endsWith(".html")
          ? plain(body).map((text, i) => ({
              how: "string" as const,
              text,
              line: i + 1,
            }))
          : written(file, body);
    for (const s of seen)
      for (const [w] of s.text.matchAll(pattern)) {
        const kind = must(word.get(w)),
          selector = new RegExp(
            `\\.${w}(?![\\w-])|class[~^$*|]?=["'\\\\]*${w}(?![\\w-])`,
          );
        if (
          kind === "部品の内部の class"
            ? s.how !== "class" && !selector.test(s.text)
            : s.how === "class" ||
              (s.how === "number" && kind !== "条件の値") ||
              // 同じ連なりを一度だけ数えるため、役割の名前で終わるものだけを見る。
              (s.how === "chain" &&
                (kind !== "役割" || !`.${s.text}`.endsWith(`.${w}`))) ||
              (s.how === "name" &&
                (w !== s.text || !/^(?:部品|ブランド|テーマ)$/.test(kind))) ||
              (file.endsWith(".css") &&
                kind !== "条件の値" &&
                !s.text.startsWith("["))
        )
          continue;
        out.push({
          file: slash(relative(join(builder, "src"), file)),
          line: s.line,
          kind,
          word: w,
          code: must(lines[s.line - 1]).trim(),
        });
      }
  }
  return out;
}
test("Builder のコードと配布の入口は、定義が所有する名前を持たない", () => {
  const entry = join(repository, "04_UI/02_Visual_Design.html"),
    files = [
      ...walk(join(builder, "src")),
      ...walk(join(builder, "bin")),
      join(repository, "template/tools/crdd-design-system-builder.ts"),
      ...(existsSync(entry) ? [entry] : []),
    ].filter((f) => /\.(?:tsx?|css|html)$/.test(f)),
    found = scan(files, names());
  const kept = (f: Found) =>
      allowed.filter(
        (a) => a.word === f.word && a.files.test(f.file) && a.code.test(f.code),
      ),
    left = found.filter(
      (f) =>
        !kept(f).length &&
        !(
          vocabulary.has(f.word) &&
          (drawers.test(f.file) || asked.test(f.code))
        ),
    );
  assert.deepEqual(
    left.map(
      (f) =>
        `${f.file}:${f.line} ${f.kind} ${f.word} … ${f.code.slice(0, 140)}`,
    ),
    [],
  );
  assert.deepEqual(
    allowed
      .filter((a) => !found.some((f) => kept(f).includes(a)))
      .map((a) => `使われていない許可 ${a.word}`),
    [],
  );
});
test("書き方を変えても、定義が所有する名前を見つける", () => {
  const root = area("names"),
    table = new Map([
      ["部品", new Set(["Placard"])],
      ["部品の内部の class", new Set(["placard-row"])],
      ["ブランド", new Set(["nova"])],
      ["テーマ", new Set(["dusk"])],
      ["条件の値", new Set(["880"])],
      ["役割", new Set(["Ground.Ink.Color"])],
      ["ID", new Set(["CMP-000901"])],
    ]);
  after(() => clean());
  const cases = [
    ["a.ts", "export const x={Placard:1}"],
    ["a.ts", "export const x={'Placard.Primary':1}"],
    ["a.ts", "export const f=(p:Record<string,unknown>)=>p.Placard"],
    ["a.ts", "export const f=(k:string)=>`$" + "{k}.Placard`"],
    ["a.ts", "export const f=(k:string)=>/^Placard$/.test(k)"],
    ["a.ts", "export const f=(k:string)=>k==='nova'"],
    ["a.tsx", "export const f=()=><Placard/>"],
    ["a.tsx", "export const f=()=><p>CMP-000901 を見る</p>"],
    ["a.tsx", "export const f=()=><p className='wide placard-row'/>"],
    [
      "a.tsx",
      "export const f=(n:string)=><p className={`$" + "{n} placard-row`}/>",
    ],
    ["a.ts", "export const s='.doc [class~=\"placard-row\"]'"],
    ["a.css", ".doc .placard-row{color:red}"],
    ["a.css", '[class~="placard-row"]{color:red}'],
    ["a.ts", "export const f=(n:number)=>n<=880"],
    ["a.ts", "export const q='(max-width:880px)'"],
    ["a.tsx", "export const f=()=><p style={{maxWidth:880}}/>"],
    ["a.css", "@media (max-width:880px){p{color:red}}"],
    ["a.ts", "export const x={nova:1}"],
    ["a.ts", "export const f=(b:Record<string,unknown>)=>b.dusk"],
    ["a.ts", "export const f=(r:any)=>r.Ground.Ink.Color"],
    ["a.ts", "export const f=(e:Element)=>e.className==='placard-row'"],
    ["a.ts", "export const f=(e:Element)=>{e.className='placard-row'}"],
    [
      "a.ts",
      "export const f=(e:Element)=>e.getElementsByClassName('placard-row')",
    ],
    [
      "a.ts",
      "export const f=(e:Element)=>e.setAttribute('class','placard-row')",
    ],
    ["a.ts", "export enum E{Placard}"],
    ["a.ts", "export const x=<unknown>'Placard'"],
    ["a.css", "[data-part=Placard]{color:red}"],
    ["a.css", "[data-theme=dusk]{color:red}"],
  ] as const;
  for (const [i, [name, body]] of cases.entries()) {
    const file = join(root, `${i}-${name}`);
    writeFileSync(file, `${body}\n`);
    assert.equal(scan([file], table).length, 1, body);
  }
  const clear = join(root, "clear.ts");
  writeFileSync(
    clear,
    "// Placard の注釈\nexport const placard='placardish'\nexport type Placard=string\n",
  );
  assert.deepEqual(scan([clear], table), []);
});
