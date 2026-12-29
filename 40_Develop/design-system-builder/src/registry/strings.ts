/**
 * 文言の辞書の読込と検査。
 *
 * @responsibility 各 UI の意味の定義と、ブランド・ロケールごとの訳を継承元から順に読み、書き間違いを場所と一緒にまとめて止める。訳がないことは誤りにしない。描画（Web）は読まない。
 * @trace ARCH-000003
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "../contracts/json.ts";
import { warn } from "../contracts/notice.ts";
import {
  type Dictionary,
  type Parameter,
  type StringEntry,
  type Strings,
  stringKey,
  textWrong,
} from "../contracts/strings.ts";
import type { UI } from "./collect.ts";

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const entryFields = ["draft", "description", "parameters"],
  parameterFields = ["type", "example", "note"];
/** ロケールの書き方が BCP 47 の標準形か。 */
const isLocale = (locale: string): boolean => {
  try {
    return Intl.getCanonicalLocales(locale)[0] === locale;
  } catch {
    return false;
  }
};
/** 引数の宣言。型の名前だけか、例・説明を添えた形で書く。 */
function parameterOf(v: unknown): Parameter | undefined {
  const p = typeof v === "string" ? { type: v } : v;
  return object(p) &&
    /^(?:number|text|list)$/.test(String(p.type)) &&
    Object.entries(p).every(
      ([k, x]) => parameterFields.includes(k) && typeof x === "string",
    )
    ? (p as Parameter)
    : undefined;
}
/** beside は、構成が ID で置いた画面などが属する、継承の外の UI。自身の文言だけを使い、この製品の文言は上書きしない。 */
export function stringsOf(
  chain: readonly UI[],
  beside: readonly UI[],
  brands: Readonly<Record<string, { locales?: readonly string[] }>>,
): Strings {
  const wrong: string[] = [],
    entries: Record<string, StringEntry> = {},
    dictionaries: Dictionary[] = [],
    all = [
      ...chain.slice(0, 1),
      ...beside.filter((u) => !chain.includes(u)),
      ...chain.slice(1),
    ],
    defaultLocale =
      chain.findLast((u) => u.definition.defaultLocale)?.definition
        .defaultLocale ?? "und",
    owner = chain.at(-1)?.id ?? "";
  const load = (file: string, name: string): Record<string, unknown> => {
    try {
      const v = parse(readFileSync(file, "utf8"), name);
      if (object(v)) return v;
      wrong.push(`${name}：意味 ID をキーにした一覧で書く`);
    } catch (e) {
      wrong.push((e as Error).message);
    }
    return {};
  };
  if (!isLocale(defaultLocale))
    wrong.push(
      `${owner}/definition.ts：ロケールの書き方が不正 ${defaultLocale}`,
    );
  for (const ui of all) {
    const name = `${ui.id}/Strings/strings.json`,
      file = join(ui.dir, "Strings/strings.json");
    if (!existsSync(file)) continue;
    for (const [key, raw] of Object.entries(load(file, name))) {
      const id = `${ui.namespace}.${key}`,
        no = (why: string) => {
          wrong.push(`${name} ${key}：${why}`);
        };
      if (!stringKey.test(id)) {
        no("意味 ID の書き方が不正（英大文字で始まる語を「.」でつなぐ）");
        continue;
      }
      if (all.some((u) => key.split(".")[0] === u.namespace)) {
        no("名前空間を付けず、この UI の中の名前だけを書く");
        continue;
      }
      if (!object(raw)) {
        no("draft と description を書く");
        continue;
      }
      const extra = Object.keys(raw).filter((k) => !entryFields.includes(k)),
        given = raw.parameters ?? {},
        parameters: Record<string, Parameter> = {};
      if (extra.length) no(`定義にない項目 ${extra.join("・")}`);
      if (!object(given)) no("引数は、名前と型で書く");
      else
        for (const [k, v] of Object.entries(given)) {
          const p = parameterOf(v);
          if (!/^[a-z][A-Za-z0-9]*$/.test(k)) no(`引数の名前が不正 ${k}`);
          else if (!p) no(`引数の型は number・text・list のどれか ${k}`);
          else parameters[k] = p;
        }
      const why =
        raw.draft === undefined
          ? "仮文言（draft）がない"
          : textWrong(raw.draft, parameters);
      if (why) no(`draft ${why}`);
      const { description } = raw;
      if (description !== undefined && typeof description !== "string")
        no("description は文字で書く");
      else if (!description?.trim())
        warn(
          "reason",
          ui.id,
          "Strings/strings.json",
          id,
          "意味と利用場面の説明（description）がない",
        );
      entries[id] = {
        owner: ui.id,
        namespace: ui.namespace,
        file: name,
        draft: String(raw.draft ?? ""),
        description: String(description ?? ""),
        parameters,
      };
    }
  }
  const named = new Map<string, Set<string>>();
  for (const [at, ui] of all.entries()) {
    const inner = all.slice(0, at),
      root = join(ui.dir, "Brands");
    for (const brand of existsSync(root) ? readdirSync(root).sort() : []) {
      const dir = join(root, brand, "Strings");
      if (!existsSync(dir)) continue;
      // 継承の外の UI だけが持つブランドは、この製品では選べない。
      if (!Object.hasOwn(brands, brand)) continue;
      for (const f of readdirSync(dir).sort()) {
        // OS や編集ソフトが置くファイルは、辞書ではない。
        if (!f.endsWith(".json")) continue;
        const name = `${ui.id}/Brands/${brand}/Strings/${f}`,
          locale = f.replace(/\.json$/, "");
        if (!isLocale(locale)) {
          wrong.push(
            `${name}：ファイルの名前は「ロケール.json」（例 ja-JP.json）`,
          );
          continue;
        }
        const texts: Record<string, string> = {};
        for (const [key, text] of Object.entries(load(join(dir, f), name))) {
          const own = `${ui.namespace}.${key}`,
            inherited = inner.some((u) => key.startsWith(`${u.namespace}.`)),
            id = Object.hasOwn(entries, own) && !inherited ? own : key,
            entry =
              id === own || (inherited && chain.includes(ui))
                ? entries[id]
                : undefined;
          if (!entry) {
            wrong.push(
              `${name} ${key}：意味 ID の定義がない（継承元の文言は、名前空間を付けて書く）`,
            );
            continue;
          }
          const why = textWrong(text, entry.parameters);
          if (why) wrong.push(`${name} ${key}：${why}`);
          else texts[id] = text as string;
        }
        dictionaries.push({
          owner: ui.id,
          namespace: ui.namespace,
          brand,
          locale,
          file: name,
          texts,
        });
        if (!named.has(brand)) named.set(brand, new Set());
        named.get(brand)?.add(locale);
      }
    }
  }
  const locales = Object.fromEntries(
    Object.entries(brands).map(([brand, b]) => {
      for (const l of b.locales ?? [])
        if (!isLocale(l))
          wrong.push(`Brands/${brand}/brand.json：ロケールの書き方が不正 ${l}`);
      return [
        brand,
        [
          ...new Set([
            defaultLocale,
            ...(b.locales ?? []),
            ...(named.get(brand) ?? []),
          ]),
        ],
      ];
    }),
  );
  if (wrong.length) throw Error(`文言の定義が不正\n${wrong.join("\n")}`);
  return { owner, entries, dictionaries, locales, defaultLocale };
}
