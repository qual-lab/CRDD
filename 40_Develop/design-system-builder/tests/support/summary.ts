/**
 * @packageDocumentation
 * @responsibility 大量の値を、全部を書き出さずに照合する。一つずつ検査して要約だけを残し、違いは、欠落・件数・属性の顔ぶれ・順序・内容に分けて示す。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の観測
 * @boundary N/A: 純粋な計算
 */
import { createHash } from "node:crypto";
export type Attribute = {
  id: string;
  path: string;
  state: string;
  route: readonly string[];
  value: unknown;
};
export type Described = { attributes: readonly Attribute[] };
/** 一つの「部品.Variant・環境・条件」の要約。どれが違うかで、違いの種類が分かる。 */
export type Summary = {
  count: number;
  /** 属性の顔ぶれ。並びにはよらない。 */
  names: string;
  /** 属性の並び。 */
  order: string;
  /** 属性の中身。並びにはよらない。 */
  content: string;
  /** 属性以外（継承・配置・自身の部位など）の中身と並び。 */
  rest: string;
};
const digest = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 32);
export function summarize(v: Described): Summary {
  const { attributes, ...rest } = v,
    ids = attributes.map((a) => a.id);
  return {
    count: attributes.length,
    names: digest([...ids].sort()),
    order: digest(ids),
    content: digest(attributes.map((a) => JSON.stringify(a)).sort()),
    rest: digest(rest),
  };
}
const say = (v: unknown) => JSON.stringify(v) ?? "なし";
/** 実際の値の誤り。欠けた値・自身から始まらない経路・重複を、条件と属性の ID で示す。 */
export function flaws(key: string, v: Described): string[] {
  const seen = new Set<string>(),
    found: string[] = [];
  if (!v.attributes.length) found.push(`${key} 属性が一つもない`);
  for (const a of v.attributes) {
    if (a.value === undefined || a.value === null)
      found.push(`${key} ${a.id} 値：期待 解決した値／実際 ${say(a.value)}`);
    if (a.route[0] !== a.id)
      found.push(
        `${key} ${a.id} 経路の始まり：期待 ${a.id}／実際 ${say(a.route[0])}`,
      );
    if (seen.has(a.id)) found.push(`${key} ${a.id} 重複している`);
    seen.add(a.id);
  }
  return found;
}
export type Difference = { key: string; kinds: readonly string[] };
const kinds = {
  count: "件数",
  names: "属性の顔ぶれ",
  order: "順序",
  content: "内容",
  rest: "属性以外",
} as const;
/** 要約の表どうしの違い。expected にしかない項目は欠落、actual にしかない項目は余分とする。 */
export function compare(
  expected: Readonly<Record<string, Summary>>,
  actual: Readonly<Record<string, Summary>>,
): Difference[] {
  const found: Difference[] = [];
  for (const key of new Set([
    ...Object.keys(expected),
    ...Object.keys(actual),
  ])) {
    const a = expected[key],
      b = actual[key];
    if (!a || !b) found.push({ key, kinds: [a ? "欠落" : "余分"] });
    else {
      const names = (Object.keys(kinds) as (keyof typeof kinds)[])
        .filter((k) => a[k] !== b[k])
        .map((k) => kinds[k]);
      if (names.length) found.push({ key, kinds: names });
    }
  }
  return found;
}
/** 違いのあった一件の、属性ごとの期待値と実値。 */
export function explain(
  key: string,
  expected: Described,
  actual: Described,
): string[] {
  const found: string[] = [],
    by = (v: Described) => new Map(v.attributes.map((a) => [a.id, a])),
    a = by(expected),
    b = by(actual),
    line = (what: string, x: unknown, y: unknown) =>
      found.push(`${key} ${what}：期待 ${say(x)}／実際 ${say(y)}`);
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(id) as Record<string, unknown> | undefined,
      y = b.get(id) as Record<string, unknown> | undefined;
    if (!x || !y) {
      line(id, x?.value, y?.value);
      continue;
    }
    for (const field of new Set([...Object.keys(x), ...Object.keys(y)]))
      if (say(x[field]) !== say(y[field]))
        line(`${id} ${field}`, x[field], y[field]);
  }
  for (const [side, v] of [
    ["期待", expected],
    ["実際", actual],
  ] as const) {
    const twice = v.attributes.filter(
      (x, i) => v.attributes.findIndex((y) => y.id === x.id) !== i,
    );
    for (const x of twice) found.push(`${key} ${x.id} ${side}の側で重複`);
  }
  const at = expected.attributes.findIndex(
    (x, i) => x.id !== actual.attributes[i]?.id,
  );
  if (!found.length && at >= 0)
    line(
      `${at + 1} 番目の属性`,
      expected.attributes[at]?.id,
      actual.attributes[at]?.id,
    );
  const { attributes: _, ...p } = expected as Record<string, unknown> &
      Described,
    { attributes: __, ...q } = actual as Record<string, unknown> & Described;
  for (const field of new Set([...Object.keys(p), ...Object.keys(q)]))
    if (say(p[field]) !== say(q[field])) line(field, p[field], q[field]);
  return found;
}
