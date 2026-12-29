/**
 * デザイン定義の入口。
 *
 * @responsibility 描画（renderers）と生成物を読まずに、部品の構造・公開属性・参照・値を取り出す。別の環境へ実装する人・AI はここから読む。コマンドからは design-system-builder の describe で読む。
 * @trace ARCH-000003
 */

import { prefix, steps } from "@product/roles";
import { idOf, type Role, type Side, within } from "../contracts/attributes.ts";
import type { Formula } from "../contracts/color.ts";
import { type Environment, environmentKey } from "../contracts/environment.ts";
import { dig, evaluator, type Values } from "../contracts/evaluate.ts";
import { must } from "../contracts/must.ts";
import {
  choicesOf,
  isSolid,
  isToken,
  type Property,
  given as resolved,
  typeOf,
} from "../contracts/style-properties.ts";
import {
  followed,
  solve,
  type Token,
  type TokenType,
  units,
} from "../contracts/token-types.ts";
import { logical } from "../registry/logical.ts";
import {
  type Condition,
  conditioned,
  type Resolved,
  resolve,
  thresholds,
} from "../resolver/resolve.ts";
import { generate } from "./appearance.ts";

export type { Condition };
export { evaluator, generate, logical, resolve, thresholds };

const { px: _, ...relative } = units;
/** 値の読み方のうち、値だけでは分からないこと。 */
export const meanings = {
  "WidthMode・HeightMode":
    "Auto は置いた場所に任せる。Hug は中身の大きさ。Fill は親の残りの領域を埋める。Fixed は同じ部位の Width・Height に固定し、ほかの方式では Width・Height は効かない",
  "WidthWeight・HeightWeight":
    "並びの向きと同じ軸の Fill が、残りを分け合う比。合計は問わない。0 は残りを受け取らない（場所は残る）。ほかの方式では効かない",
  Visibility:
    "Hidden は場所だけを残す。Collapsed は場所も間隔も空ける。どちらも実体と入力の途中を保ち、操作・Tab の移動・読み上げから外す",
  Scroll:
    "溢れたときだけ、その方向へ送る。None は送らない。Scrollbar の Hidden はバーを描かないだけで、送る動作は止めない",
  Placement:
    "Inline は同じ行に並べる。Below はほかの領域の後の行を幅いっぱいに使う",
  ...relative,
  narrow:
    "表示領域の幅が " +
    thresholds.narrow.maxWidth +
    "px 以下。部品を置いた場所の幅ではない",
  coarse: "指などの粗い入力",
  優先順:
    "使う場所の指定、部品の ID にテーマが書いた差、幅・入力方式の条件、ブランド・テーマの標準の順に優先する。幅と入力方式の両方が一致したときは、入力方式の値を使う。共通の役割では、条件の値がブランド・テーマの値に優先する。辺・行・列の値は軸の値に優先する",
  role: "Text は文字と図柄、Surface は面、Line は線、Ring は外側に重ねる焦点の枠（寸法に含めない）、Size は部位の大きさ",
} as const;
/** 論理 ID の、指定した環境と条件での値。直接の参照を順にたどり、値を決めた所の値を返す。 */
export function valueAt(
  r: Resolved,
  id: string,
  { brand, theme }: Environment,
  condition: Condition = {},
): Token {
  const base = r.semantic[brand]?.[theme];
  if (!base || !r.differences[brand]?.[theme])
    throw Error(`ブランド・テーマがない ${brand}/${theme}`);
  const at = r.near(id),
    found =
      condition.narrow || condition.coarse
        ? conditioned(r, { brand, theme }, condition)[at]
        : at === "brand.mark"
          ? r.marks[brand]
          : (base.tokens[at] ?? base.usage[at]);
  if (!found) throw Error(`論理 ID がない ${id}`);
  return found;
}
/** 直接の参照先を、値を決める所まで順に並べる。テーマが差を書いた場所では、その差の参照先へ進む。 */
export function routeOf(
  r: Resolved,
  id: string,
  { brand, theme }: Environment,
): string[] {
  const list = [id],
    changed = must(must(r.differences[brand])[theme]),
    { declarations } = must(must(r.semantic[brand])[theme]);
  for (let at = id; ; ) {
    // 共通の役割の先も、ほかの役割を参照している間は進む。式はその場所で新しい値を作るので、そこで止まる（材料は derivedOf）。
    const own = changed[at],
      next = at.startsWith(prefix)
        ? followed(must(declarations[at]).$value)
        : own
          ? followed(own.$value)
          : cells().get(at)?.alias || (cells().get(at)?.color ?? "");
    if (!next) return list;
    list.push(next);
    at = next;
  }
}
/** 色が式で決まるときの式。テーマが書いた式の中の具体的な色も含む。 */
export const derivedOf = (
  r: Resolved,
  id: string,
  { brand, theme }: Environment,
): Formula | undefined =>
  must(must(r.semantic[brand])[theme]).formulas[r.near(id)];
let all: Map<string, { alias: string; color?: string }> | undefined;
const cells = () =>
  (all ??= new Map(
    [...logical.nodes.values()].flatMap((n) =>
      [...n.slots.values()].flatMap((s) =>
        Object.entries(s.cells).map(
          ([state, c]) => [idOf(n, s.path, state), c] as const,
        ),
      ),
    ),
  ));
export type Attribute = {
  id: string;
  path: string;
  state: string;
  type: TokenType;
  role?: Role;
  side?: Side;
  choices?: readonly string[];
  /** own 自身、variant 派生元の Variant、inherit 継承、use 構成部位の利用先。 */
  origin: string;
  /** 直接の参照を順にたどった経路（自身を含む）。末尾が値を決めた所。 */
  route: readonly string[];
  /** 経路の末尾が式で決まるときの式。材料の割合と参照先を持つ。 */
  formula?: Formula;
  /** changed は、テーマのファイルがこの ID に直接差を書いたもの（参照先の値の違いは含まない）。given は使う場所の指定で決まった値。 */
  changed?: true;
  given?: true;
  value: Token["$value"];
};
/** 部品の一つの Variant を、環境と条件を決めて取り出す。given は使う場所の指定（appearance と同じ形）。 */
export function describe(
  r: Resolved,
  owner: string,
  variant: string,
  environment: Environment,
  condition: Condition = {},
  given?: Values,
) {
  const node = logical.nodes.get(`${owner}.${variant}`),
    definition = logical.definitions.find((d) => d.owner === owner);
  if (!node || !definition)
    throw Error(`部品・Variant がない ${owner}.${variant}`);
  if (!r.differences[environment.brand]?.[environment.theme])
    throw Error(
      `ブランド・テーマがない ${environment.brand}/${environment.theme}`,
    );
  const said = new Map<string, unknown>();
  if (given) {
    const wrong: string[] = [],
      { evaluate } = evaluator(generate(logical, r).contract, (m) =>
        wrong.push(m),
      );
    // 部品が構成部位へ渡す標準は指定に数えない。指定がないときの同じ場所の値と比べ、変わったものと、明示したものだけを数える。
    const walk = (
      of: string,
      at: string,
      input: Values | undefined,
      plain: Values | undefined,
    ) => {
      const [o, v] = of.split(".") as [string, string],
        key = environmentKey(environment),
        e = evaluate(o, v, input, key),
        before = evaluate(o, v, plain, key);
      for (const [path, value] of Object.entries(e.chosen))
        if (
          value !== before.chosen[path] ||
          dig(given, (at + path).split(".")) !== undefined
        )
          said.set(at + path, value);
      for (const [part, [to]] of Object.entries(e.node.u ?? {}))
        if (e.input[part])
          walk(to, `${at + part}.`, e.child(part), before.child(part));
    };
    walk(`${owner}.${variant}`, "", given, undefined);
    if (wrong.length) throw Error(wrong.join("\n"));
  }
  const literal = (value: unknown, property: Property): Token["$value"] => {
    const to = resolved(property, value, steps),
      at = (id: string) => valueAt(r, id, environment, condition).$value;
    return "id" in to
      ? at(to.id)
      : (solve(typeOf(property), to.value, ({ id }) =>
          at(id),
        ) as Token["$value"]);
  };
  const source = (from: string) => {
    const route = from ? routeOf(r, from, environment) : [],
      formula = from
        ? derivedOf(r, must(route.at(-1)), environment)
        : undefined;
    return { route, ...(formula ? { formula } : {}) };
  };
  const attributes: Attribute[] = [...node.slots.values()].flatMap((slot) =>
    Object.keys(slot.cells).map((state) => {
      const id = idOf(node, slot.path, state),
        path = slot.path + (state ? `.${state}` : ""),
        choices = choicesOf(slot.property),
        value = said.get(path);
      return {
        id,
        path: slot.path,
        state,
        type: slot.type,
        ...(slot.role ? { role: slot.role } : {}),
        ...(slot.side ? { side: slot.side } : {}),
        ...(choices.length ? { choices } : {}),
        origin: slot.origin,
        ...source(
          value === undefined
            ? id
            : isToken(value)
              ? value
              : isSolid(value)
                ? value.color
                : "",
        ),
        ...(must(
          must(r.written[environment.brand])[environment.theme],
        ).includes(id)
          ? { changed: true as const }
          : {}),
        ...(value !== undefined ? { given: true as const } : {}),
        value:
          value === undefined
            ? valueAt(r, id, environment, condition).$value
            : literal(value, slot.property),
      };
    }),
  );
  return {
    id: `Semantic.${node.kind}.${owner}.${variant}`,
    environment,
    condition: { narrow: !!condition.narrow, coarse: !!condition.coarse },
    layout: (definition.layout ?? [])
      .filter((x) => !x.variant || [x.variant].flat().includes(variant))
      .map(({ variant: _, ...x }) => x),
    uses: Object.fromEntries(
      [...node.uses].map(([part, of]) => [
        part,
        {
          of,
          ...(node.omits.has(part)
            ? { omits: must(node.omits.get(part)) }
            : {}),
          ...(node.assigned.has(part)
            ? { assigned: must(node.assigned.get(part)) }
            : {}),
        },
      ]),
    ),
    inherits: node.bases,
    own: [
      ...new Set(
        [...node.slots.values()]
          .filter((s) => !within(node, s.path))
          .map((s) => s.path.slice(0, s.path.lastIndexOf("."))),
      ),
    ],
    attributes,
  };
}
