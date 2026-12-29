/**
 * 部品の公開 Interface と、差し込み先の要求への適合。
 *
 * @responsibility 定義の公開入力・公開の処理・通知から、外へ約束するものだけを取り出し、差し込む中身が要求に合うかを調べる。内部の状態・算出値・処理の本体・描画の技術は含めない。適合は型の検査で、継承・利用関係には数えない。
 * @trace ARCH-000003
 */
import type { Definition } from "./attributes.ts";
import type { MethodSpec } from "./composition.ts";
import {
  type Contract,
  callable,
  demands,
  type InputSpec,
  type Inputs,
  inputShape,
  isEventType,
  isSlot,
  isSlots,
  type Look,
  mismatch,
  opened,
  type Pact,
  passed,
  type Shape,
  shapeOf,
  specOf,
} from "./shape.ts";
export type Interface = {
  /** 見た目の指定。選べる Variant を持つ。部品だけが持つ。 */
  appearance?: { variants: readonly string[] };
  properties: Readonly<Record<string, InputSpec>>;
  events: Readonly<Record<string, InputSpec>>;
  methods: Readonly<Record<string, Contract>>;
};
/** 公開した処理の、約束だけ。 */
export const openMethods = (
  methods: Readonly<Record<string, MethodSpec>> | undefined,
): Readonly<Record<string, Contract>> =>
  Object.fromEntries(
    Object.entries(methods ?? {}).flatMap(([k, m]) => {
      const { public: open, run: _, ...rest } = m;
      return open ? [[k, rest]] : [];
    }),
  );
/** 公開入力と処理から作る Interface。 */
export function interfaceOf(
  inputs: Inputs | undefined,
  methods: Readonly<Record<string, MethodSpec>> | undefined,
): Interface {
  const all = Object.entries(inputs ?? {}).map(
    ([k, x]) => [k, specOf(x)] as const,
  );
  return {
    properties: Object.fromEntries(all.filter(([, s]) => !isEventType(s.type))),
    events: Object.fromEntries(all.filter(([, s]) => isEventType(s.type))),
    methods: openMethods(methods),
  };
}
/** 部品の Interface。 */
export const promisesOf = (d: Definition): Interface => ({
  appearance: { variants: d.variants ?? ["Primary"] },
  ...interfaceOf(d.inputs, d.methods),
});
/** 差し込む中身が、外へ見せているもの。型の名前には、所有者の名前が付いている（要求を書いた側の型は、そのままの名前）。 */
export type Content = {
  methods: Readonly<Record<string, Contract>>;
  /** 公開していない処理の名前。足りない理由の説明にだけ使う。 */
  hidden?: readonly string[];
  /** 中身が接続した通知の名前。 */
  heard: ReadonlySet<string>;
};
const text = (m: Contract) =>
  `(${(m.args ?? []).join(",")})=>${m.returns ?? "なし"}`;
/** 受ける側 own を、wanted の約束で呼べない理由。受ける側に、省ける引数が増えていてもよい。渡した値を受けない（引数が少ない）のもよい。 */
export function unfit(
  own: Contract,
  wanted: Contract,
  look: Look,
): string | undefined {
  const takes = own.args ?? [],
    gives = wanted.args ?? [],
    shape = (t: string) => wide(shapeOf(t), look),
    no = (why: string) => `${why} ${text(own)} → ${text(wanted)}`;
  if (takes.slice(gives.length).some((t) => !t.endsWith("?")))
    return no("引数が多い");
  for (const [i, t] of takes.slice(0, gives.length).entries()) {
    const why = mismatch(shape(gives[i] ?? "unknown"), shape(t), look);
    if (why) return no(`引数が合わない（${why}）`);
  }
  if (wanted.returns !== undefined) {
    // 「?」は、答えが undefined のことがある約束。答えを返さない処理とは、生成する型でも区別する。
    if (own.returns === undefined) return no("値を返さない");
    const why = mismatch(shape(own.returns), shape(wanted.returns), look);
    if (why) return no(`戻り値が合わない（${why}）`);
  }
  return;
}
/** 名前付きの型まで開いた形。 */
export const wide = (s: Shape, look: Look): Shape => {
  const [one] = s.any,
    t = s.any.length === 1 && one && look(one.name);
  return t ? opened(s, { [one.name]: t }) : s;
};
/** 差し込み先の要求と、中身を比べる。served は、中身が対応している契約の名前。 */
export function fit(
  wanted: InputSpec,
  content: Content,
  look: Look,
): { wrong: readonly string[]; served: readonly string[] } {
  const wrong: string[] = [],
    served: string[] = [];
  const methods = (
    list: Readonly<Record<string, Contract>>,
    name: string,
  ): void => {
    for (const [k, m] of Object.entries(list)) {
      const own = Object.hasOwn(content.methods, k)
        ? content.methods[k]
        : undefined;
      if (!own)
        wrong.push(
          content.hidden?.includes(k)
            ? `${name}の処理を公開していない ${k}（外から呼ぶ処理には public: true を書く）`
            : `${name}の処理がない ${k}`,
        );
      else {
        const why = unfit(own, m, look);
        if (why) wrong.push(`${name}の処理の型が違う ${k}：${why}`);
      }
    }
  };
  for (const [k, e] of Object.entries(wanted.events ?? {}))
    if (!e.optional && !content.heard.has(k))
      wrong.push(`中身が接続していない通知 ${k}`);
  methods(wanted.methods ?? {}, "差し込み先が求める公開");
  for (const [name, p] of Object.entries(wanted.supports ?? {})) {
    const own = Object.keys(p.methods ?? {}).filter((k) =>
        Object.hasOwn(content.methods, k),
      ),
      heard = Object.keys(p.events ?? {}).filter((k) => content.heard.has(k));
    // 公開の処理も、接続した通知もなければ、契約に対応しない中身として扱う。
    if (!own.length && !heard.length) continue;
    served.push(name);
    methods(p.methods ?? {}, `${name} `);
    for (const [k, e] of Object.entries(p.events ?? {}))
      if (!e.optional && !heard.includes(k))
        wrong.push(`${name} の通知を接続していない ${k}`);
  }
  return { wrong, served };
}
/** 記録の中の差し込み先・通知を、そのまま渡せない理由。中身を受け取る形は、記録の外から変えられない。 */
export const fieldWrong =
  (look: Look) =>
  (from: InputSpec, to: InputSpec): string | undefined => {
    if (isEventType(from.type) && isEventType(to.type))
      return from.type.endsWith("?") && !to.type.endsWith("?")
        ? "省略できる通知を、省略できない通知へ渡している"
        : unfit(from, to, look);
    if (!isSlot(from.type) || !isSlot(to.type))
      return "差し込み先・通知と、値の違い";
    return demands(from) === demands(to)
      ? relayed(from, to, look)[0]
      : "中身への要求の有無が違う";
  };
/** 自身の差し込み先 from で受けた中身を、ほかの差し込み先 to へそのまま渡せない理由。
 *  中身は from の要求に合うことだけが分かっている。to が渡す値で中身が働き、to が求めるものを中身が必ず備えることを、向きを付けて調べる。 */
export function relayed(
  from: InputSpec,
  to: InputSpec,
  look: Look,
): readonly string[] {
  const wrong: string[] = [],
    gives = passed(to),
    list = (s: InputSpec) => isSlots(s.type);
  if (from.type.endsWith("?") && !to.type.endsWith("?"))
    wrong.push("省略できる中身を、省略できない差し込み先へ渡している");
  if (list(from) !== list(to))
    // 要求のない並びは、続けて置く一つの中身として渡せる。
    return !list(to) && !demands(from) && !demands(to) && to.count === undefined
      ? wrong
      : [...wrong, "並びの差し込み先と、一つの差し込み先の違い"];
  if (to.count !== undefined && from.count !== to.count)
    wrong.push(
      `必要な数は ${to.count}（渡す側の宣言は ${from.count ?? "数を決めていない"}）`,
    );
  for (const [k, x] of Object.entries(passed(from))) {
    const own = gives[k];
    if (isEventType(x.type)) {
      if (!own || !isEventType(own.type))
        wrong.push(`中身が使う通知を、渡す先が受けない ${k}`);
      else {
        const why = unfit(own, x, look);
        if (why) wrong.push(`通知の型が違う ${k}：${why}`);
      }
      continue;
    }
    const wanted = wide(inputShape(x, {}), look);
    if (!own) {
      if (!wanted.optional) wrong.push(`中身が使う値を、渡す先が渡さない ${k}`);
      continue;
    }
    const why = isEventType(own.type)
      ? "値ではなく通知"
      : mismatch(wide(inputShape(own, {}), look), wanted, look);
    if (why) wrong.push(`中身へ渡す値の型が違う ${k}：${why}`);
  }
  // 中身が必ず備えるものと、契約に対応したときだけ備えるもの。対応の組み合わせのどれでも、to の要求に合うこと。
  const sure = {
      methods: from.methods ?? {},
      heard: Object.entries(from.events ?? {}).flatMap(([k, e]) =>
        e.optional ? [] : [k],
      ),
    },
    maybe = Object.keys(from.events ?? {});
  for (const p of [{}, ...Object.values(from.supports ?? {})] as Pact[])
    for (const heard of [sure.heard, maybe])
      wrong.push(
        ...fit(
          to,
          {
            methods: { ...sure.methods, ...p.methods },
            heard: new Set([
              ...heard,
              ...Object.entries(p.events ?? {}).flatMap(([k, e]) =>
                e.optional ? [] : [k],
              ),
            ]),
          },
          look,
        ).wrong,
      );
  return [...new Set(wrong)];
}

/** 中身への要求に現れる型の名前。渡すもの・求める処理の名前ごと。 */
export const demandTypes = (
  s: InputSpec,
): readonly (readonly [string, readonly string[]])[] => {
  const of = (c: Contract) => [
    ...(c.args ?? []),
    ...(c.returns === undefined ? [] : [c.returns]),
  ];
  return [
    ...Object.entries(passed(s)).map(
      ([k, x]) => [k, isEventType(x.type) ? of(x) : [x.type]] as const,
    ),
    ...Object.entries(callable(s)).map(([k, m]) => [k, of(m)] as const),
  ];
};
/** 部品が受ける差し込み先。記録の項目に書いたものも含む。 */
export const slotsIn = (
  d: Definition,
): readonly (readonly [string, InputSpec])[] => [
  ...Object.entries(promisesOf(d).properties).flatMap(([k, s]) =>
    isSlot(s.type) ? [[`${d.owner}.${k}`, s] as const] : [],
  ),
  ...Object.entries(d.types ?? {}).flatMap(([name, t]) =>
    [t].flat().flatMap((r) =>
      typeof r === "object"
        ? Object.entries(r as Record<string, unknown>).flatMap(([k, x]) => {
            const s =
              typeof x === "string"
                ? { type: x }
                : Array.isArray(x)
                  ? undefined
                  : (x as InputSpec);
            return s && isSlot(s.type) ? [[`${name}.${k}`, s] as const] : [];
          })
        : [],
    ),
  ),
];
