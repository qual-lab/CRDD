/**
 * 文言の一覧。
 *
 * @responsibility 意味 ID ごとに、書いた場所と、そこから画面・UI まで届く経路を、辞書・利用箇所・利用関係から求める。翻訳の一覧と閲覧画面は、同じ結果を読む。手で書く利用の台帳は持たない。
 * @trace ARCH-000003
 */
import { must } from "../contracts/must.ts";
import {
  resolveString,
  type StringEntry,
  type Strings,
  sourceNames,
} from "../contracts/strings.ts";
import {
  type StringReport,
  type StringUse,
  similarStrings,
} from "./string-usage.ts";
import type { Usage } from "./usage.ts";
export type StringRow = StringEntry & {
  id: string;
  /** 参照を書いた場所。直接の利用は、これだけを数える。 */
  uses: readonly Omit<StringUse, "id">[];
  /** 書いた定義から、それを置く部品・画面・UI への経路。先頭が書いた定義。置く先のない定義だけなら空。 */
  routes: readonly (readonly string[])[];
};
export type StringIndex = {
  strings: Strings;
  rows: readonly StringRow[];
  /** 定義の ID → 名前。 */
  names: Readonly<Record<string, string>>;
  /** 人が見直す候補。生成は止めない。 */
  review: {
    unused: readonly string[];
    same: readonly (readonly string[])[];
    near: readonly (readonly string[])[];
    literals: readonly { owner: string; at: string; text: string }[];
  };
};
/** 置く側へたどった経路。循環は、同じ定義へ戻ったところで止める。 */
function routesOf(
  start: string,
  users: ReadonlyMap<string, readonly string[]>,
): readonly (readonly string[])[] {
  const out: (readonly string[])[] = [],
    walk = (path: readonly string[]): void => {
      const next = (users.get(must(path.at(-1))) ?? []).filter(
        (u) => !path.includes(u),
      );
      if (!next.length) {
        if (path.length > 1) out.push(path);
        return;
      }
      for (const u of next) walk([...path, u]);
    };
  walk([start]);
  return out;
}
export function stringIndex(
  strings: Strings,
  report: StringReport,
  usage: Usage,
): StringIndex {
  const users = new Map<string, string[]>(),
    add = (to: string, user: string) => {
      const list = users.get(to) ?? [];
      if (!list.includes(user)) users.set(to, [...list, user]);
    };
  for (const { id, relations } of [
    ...usage.parts.map((p) => ({ id: p.part.id, relations: p.relations })),
    ...usage.views,
  ])
    for (const r of relations) if (r.kind === "compose") add(r.id, id);
  // 画面・UI を置く関係は、部品の利用関係とは別に持つ。
  for (const v of usage.views) for (const x of v.views) add(x, v.id);
  const routes = new Map<string, readonly (readonly string[])[]>(),
    from = (owner: string) => {
      const known = routes.get(owner) ?? routesOf(owner, users);
      routes.set(owner, known);
      return known;
    };
  const rows = Object.entries(strings.entries).map(([id, entry]) => {
    const uses = report.uses
      .filter((u) => u.id === id)
      .map(({ id: _, ...u }) => u);
    return {
      id,
      ...entry,
      uses,
      routes: [...new Set(uses.map((u) => u.owner))].flatMap(from),
    };
  });
  return {
    strings,
    rows,
    names: Object.fromEntries([
      ...usage.parts.map((p) => [p.part.id, p.part.key]),
      // 画面の名前は、ID から始まることがある。
      ...usage.views.map((v) => [
        v.id,
        v.name.startsWith(v.id)
          ? v.name.slice(v.id.length).replace(/^[\s：:]+/, "")
          : v.name,
      ]),
    ]),
    review: {
      unused: rows.filter((r) => !r.uses.length).map((r) => r.id),
      ...similarStrings(strings),
      literals: report.literals,
    },
  };
}
/** 表計算の一つの欄。式として読まれる書き出しは、文字として渡す。 */
const cell = (v: string): string =>
  `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
/** 翻訳する人へ渡す一覧。辞書は書き換えない。 */
export function translationSheet(
  index: StringIndex,
  at: { brand: string; locale: string },
): string {
  const lines = index.rows.map((r) => {
    const { text, source } = resolveString(index.strings, at, r.id);
    return [
      r.id,
      r.owner,
      r.draft,
      source === "Draft" ? "" : text,
      sourceNames[source],
      r.description,
      Object.entries(r.parameters)
        .map(
          ([k, p]) =>
            `{${k}} ${p.type}${p.example ? ` 例 ${p.example}` : ""}${p.note ? ` ${p.note}` : ""}`,
        )
        .join("\n"),
      r.uses
        .map(
          (u) =>
            `${u.owner} ${index.names[u.owner] ?? ""} ${u.at}${u.when ? `（${u.when}）` : ""}`,
        )
        .join("\n"),
    ]
      .map(cell)
      .join(",");
  });
  return `\ufeff${[
    [
      "意味ID",
      "所有",
      "仮文言（原文）",
      `訳 ${at.locale}`,
      "状態",
      "意味と使う場面",
      "引数",
      "使う場所",
    ]
      .map(cell)
      .join(","),
    ...lines,
  ].join("\r\n")}\r\n`;
}
