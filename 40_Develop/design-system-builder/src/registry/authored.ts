/**
 * 人が書く設計のコードの置き場所と、取り込み。
 *
 * @responsibility 定義のフォルダーに書くコードは definition.ts だけで、定義がほかの定義や計算を値として取り込まないことを、読み込む前に確かめる。違反は、ID とファイルを示して止める。
 * @trace ARCH-000003
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { slash } from "../contracts/must.ts";

/** 調べない、定義のフォルダーの直下のフォルダー。trials は採用前の試作、samples は見本で、置き方は生成と型検査の入口が確かめる。 */
const skipped: readonly string[] = ["trials", "samples"];
const code = /\.(?:[cm]?[jt]sx?|css|s[ac]ss|less)$/i;
/** 定義が値として取り込める入口。 */
const entrance = "@crdd/design";
/** 注釈と文字列を読み飛ばしながら、先頭の宣言の取り込み（書き出しを含む）と、動的な取り込みを読む。 */
const token =
  /\/\*[\s\S]*?\*\/|\/\/[^\n]*|`(?:\\[\s\S]|[^\\`])*`|\b(?:import|export)\b(\s*type\b(?!\s*(?:,|from\b)))?\s*([\w$*{][^'"`;()=]*?)\s*\bfrom\s*(?:'([^'\n]+)'|"([^"\n]+)")|\bimport\s*(?:'([^'\n]+)'|"([^"\n]+)")|\bimport\s*(\()|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g;
/** 取り込み先。from は値、types は型だけの取り込み。dynamic は、動的な取り込みがあるか。 */
export function valuesFrom(text: string): {
  from: readonly string[];
  types: readonly string[];
  dynamic: boolean;
} {
  const from: string[] = [],
    types: string[] = [];
  let dynamic = false;
  for (const [, type, clause, a, b, c, d, call] of text.matchAll(token)) {
    if (call) dynamic = true;
    const source = a ?? b ?? c ?? d;
    if (!source) continue;
    if (type) {
      types.push(source);
      continue;
    }
    const list = (clause ?? "").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ""),
      named = (/\{([^}]*)\}/.exec(list)?.[1] ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter((x) => x && !/^type\s+(?!as\b)/.test(x)),
      whole = list.replace(/\{[^}]*\}/, "").replace(/[\s,]/g, "");
    // 型だけを並べた取り込みは、値を使わない。
    (clause !== undefined && !named.length && !whole ? types : from).push(
      source,
    );
  }
  return { from, types, dynamic };
}
/** 定義のフォルダーの、definition.ts のほかに書いたコード。 */
function besides(dir: string): readonly string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => !skipped.includes(e.name.toLowerCase()))
    .flatMap((e) =>
      e.isDirectory()
        ? readdirSync(join(dir, e.name), { recursive: true, encoding: "utf8" })
            .map((f) => `${e.name}/${slash(f)}`)
            .filter((f) => code.test(f))
        : code.test(e.name) && e.name !== "definition.ts"
          ? [e.name]
          : [],
    )
    .sort();
}
/** 一つの定義のフォルダー（CMP・UDC・UI・SCR）を確かめる。 */
export function checkAuthored(dir: string): void {
  const id = basename(dir),
    file = join(dir, "definition.ts"),
    more = besides(dir);
  if (more.length)
    throw Error(
      `設計の定義は definition.ts だけに書く ${more.map((f) => `${id}/${f}`).join("・")}`,
    );
  if (!existsSync(file)) return;
  const { from, dynamic } = valuesFrom(readFileSync(file, "utf8")),
    wrong = from.filter((x) => x !== entrance);
  if (dynamic)
    throw Error(`定義は、ファイルを動的に取り込めない ${id}/definition.ts`);
  if (wrong.length)
    throw Error(
      `定義は、ほかの定義や計算を値として取り込めない ${id}/definition.ts → ${wrong.join("・")}（値として使えるのは ${entrance} だけ。型の取り込みはよい）`,
    );
}
