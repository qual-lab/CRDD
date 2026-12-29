/**
 * @packageDocumentation
 * @responsibility 実物の定義の写しで、部品の技術名だけを変える。部位名・役割名の Text（共通契約の語）と、文章の中の語は変えない。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { must } from "../../src/contracts/must.ts";
import { definitionOf } from "../../src/registry/collect.ts";
import {
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { walk } from "./area.ts";
/** 部品名として現れる場所：所有者の指定、型の引数、取り込み、要素、論理 ID、生成物の所在。 */
const patterns = (key: string): [RegExp, string][] => [
  [
    new RegExp(`((?:owner|from|of)[:=] ?\\{?['"\`])${key}(?=['"\`.])`, "g"),
    "$1@",
  ],
  // 範囲の基準（@部品.Variant）。
  [new RegExp(`(['"]@)${key}(?=\\.)`, "g"), "$1@"],
  [
    new RegExp(
      "((?:appear\\(|Appearance<|Styled<|Look<|Props<|named\\()['\"])" +
        key +
        "(?=['\"])",
      "g",
    ),
    "$1@",
  ],
  [new RegExp(`(Components[./-])${key}(?=[./\`\\-"'\\s?#)])`, "g"), "$1@"],
  [
    new RegExp(
      '("Components":\\s*\\{(?:(?!\\n {4}\\}).)*?\\n {6}")' +
        key +
        '(?=": \\{)',
      "gs",
    ),
    "$1@",
  ],
  [new RegExp(`(@ui/\\w+/)${key}(?=['/])`, "g"), "$1@"],
  [new RegExp(`(</?)${key}(?=[\\s>/])`, "g"), "$1@"],
  [new RegExp(`(export function )${key}(?=[(<])`, "g"), "$1@"],
  [new RegExp(`(\\./)${key}(?=\\.tsx)`, "g"), "$1@"],
];
/** 部品の Variant の名前。構成を作る関数へ「部品.Variant」の文字として渡した参照を、部位の経路と区別する。 */
function variantsOf(root: string): ReadonlyMap<string, readonly string[]> {
  return new Map(
    readdirSync(join(root, "04_UI/Definitions"))
      .filter((id) => /^(?:CMP|UDC)-/.test(id))
      .map((id) => join(root, "04_UI/Definitions", id, "definition.ts"))
      .filter((f) => existsSync(f))
      .map((f) => {
        const { owner, styles } = definitionOf(f) as {
          owner: string;
          styles: object;
        };
        return [owner, Object.keys(styles)] as const;
      }),
  );
}
const low = (s: string) => must(s[0]).toLowerCase() + s.slice(1);
export function rename(
  root: string,
  names: Readonly<Record<string, string>>,
): number {
  let changed = 0;
  const variants = variantsOf(root);
  for (const file of walk(join(root, "04_UI/Definitions"))) {
    if (
      !/\.(?:tsx?|json|md|html|css)$/.test(file) ||
      /[\\/]Trials[\\/](?!records\.html$)/.test(file)
    )
      continue;
    const old = readFileSync(file, "utf8");
    let text = old;
    for (const [from, to] of Object.entries(names)) {
      if (!text.includes(from)) continue;
      for (const [pattern, into] of patterns(from))
        text = text.replace(pattern, into.replace("@", to));
      const styles = variants.get(from) ?? [];
      if (styles.length)
        text = text.replace(
          new RegExp(`(['"\`])${from}(?=\\.(?:${styles.join("|")})\\1)`, "g"),
          `$1${to}`,
        );
      // 製品の見本が持つ、部品の技術名の一覧。
      if (/[\\/]UI-\d{6}[\\/]Samples[\\/]/.test(file))
        text = text.replace(
          new RegExp(`(?<=[[,]\\s*)'${from}'(?=\\s*[,\\]])`, "g"),
          `'${to}'`,
        );
      // 部品をまとめて取り込む文。
      text = text.replace(
        /import(?: type)? \{[^}]*\} from '(?:@ui\/|@crdd\/design\/parts)[^']*'/g,
        (m) =>
          m.replace(
            new RegExp(`(?<![\\w.])${from}(?!\\w)(?=[^}]*\\})`, "g"),
            to,
          ),
      );
    }
    if (text !== old) {
      writeFileSync(file, text);
      changed++;
    }
    const name = basename(file);
    // 描画の接続のファイル名は、技術名の先頭を小文字にした名前と決まっている。
    for (const [from, to] of Object.entries(names))
      for (const [a, b] of [
        [`${from}.tsx`, `${to}.tsx`],
        [`${low(from)}.web.ts`, `${low(to)}.web.ts`],
      ])
        if (name === a) renameSync(file, join(dirname(file), must(b)));
  }
  return changed;
}
