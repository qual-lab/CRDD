/**
 * 公開入力（appearance）の型・公開契約と、論理 Token の一覧を、定義の展開結果から作る。
 *
 * @responsibility 描き方（CSS・React）は参照しない。部品の属性を足すと、型・Viewer の一覧と、その部品を使うすべての構成部位がここから追従する。
 * @trace ARCH-000003
 */

import { steps } from "@product/roles";
import {
  idOf,
  type Node,
  type Slot,
  type Structure,
  within,
} from "../contracts/attributes.ts";
import type { Contract } from "../contracts/evaluate.ts";
import { must } from "../contracts/must.ts";
import {
  choicesOf,
  inputRule,
  inputRules,
  keywordProperties,
  optional,
  type Rule,
  type RuleName,
  supplied,
} from "../contracts/style-properties.ts";
import {
  movable,
  relativeUnits,
  type Size,
  type TokenType,
  tokenTypes,
} from "../contracts/token-types.ts";
import { logical } from "../registry/logical.ts";
import { type Resolved, resolve as solve } from "../resolver/resolve.ts";

type Input = Pick<
  Resolved,
  "entries" | "near" | "semantic" | "defaultBrand" | "defaultMode"
>;
const show = (source: string | undefined, alias: string) =>
  source?.startsWith("@")
    ? `${source.slice(1)} の状態を参照`
    : source?.startsWith("~")
      ? `${source.slice(1)} を参照`
      : alias || (source === supplied ? "テーマが決める値" : source) || "";
const refOf = (id: string) => id.split(".").slice(2, 4).join(".");
const quoted = (list: readonly (string | boolean)[]) =>
  list.map((x) => (typeof x === "string" ? `'${x}'` : String(x)));
/** 公開入力の規則の型。型は規則から作り、値を受ける判定と同じ範囲だけを書けるようにする。 */
const ruleText = (rule: ReturnType<typeof inputRule>) =>
  [
    ...(rule.solid ? ["Solid"] : []),
    ...(rule.number ? ["number"] : rule.zero ? ["0"] : []),
    ...(rule.auto ? ["'Auto'"] : []),
    ...(rule.steps ? ["Space"] : rule.none ? ["'None'"] : []),
    ...quoted(rule.choices ?? []),
    ...(rule.time ? ["{value:number;unit:'ms'}"] : []),
    ...(rule.list ? ["readonly Movable[]"] : []),
    ...(rule.units
      ? [
          "Relative",
          ...rule.units
            .filter((u) => !(relativeUnits as readonly string[]).includes(u))
            .map((u) => `{value:number;unit:'${u}'}`),
        ]
      : []),
    tokenTypes[rule.type].token,
  ].join("|");
/** 名前を付けて示す、寸法の規則。 */
const lengths = (Object.entries(inputRules) as [RuleName, Rule][]).filter(
  ([, r]) => r.units || r.steps,
);
const inputText = (rule: ReturnType<typeof inputRule>, property: string) =>
  rule.type === "keyword"
    ? `Keyword['${property}']`
    : lengths.some(([name]) => name === rule.name)
      ? rule.name
      : ruleText(rule);
export function generate(s: Structure = logical, input: Input = solve()) {
  const physical = new Set(input.entries.map((e) => e.key)),
    base = must(must(input.semantic[input.defaultBrand])[input.defaultMode]);
  const types = new Map<string, Set<string>>();
  const register = (type: string, key: string) => {
    const list = types.get(type) ?? new Set();
    list.add(key);
    types.set(type, list);
  };
  for (const [key, t] of Object.entries(base.tokens)) register(t.$type, key);
  // 列挙値の実際の値。標準と違うテーマだけを、テーマごとの値として持つ。
  const read = (t: { $value: unknown }) => {
    const v = t.$value as Size | string | boolean;
    // 指定なしを読み分ける寸法は、指定の有無だけを持つ。値は CSS の変数から追従する。
    if (typeof v !== "object") return v;
    return (Array.isArray(v) ? !v.length : v.unit === "none")
      ? "None"
      : "Given";
  };
  const values = (key: string) => {
    const standard = read(must(base.usage[key])),
      themes = Object.fromEntries(
        Object.entries(input.semantic).flatMap(([brand, modes]) =>
          Object.entries(modes).flatMap(([theme, m]) =>
            read(must(m.usage[key])) === standard
              ? []
              : [[`${brand}/${theme}`, read(must(m.usage[key]))]],
          ),
        ),
      );
    return {
      k: standard,
      ...(Object.keys(themes).length ? { e: themes } : {}),
    };
  };
  /** 標準が親の寸法いっぱい（100%）か。テーマが実寸を決めているときは、そのテーマを除く。 */
  const full = ({ property }: Slot, id: string) => {
    if (property !== "Width" && property !== "Height") return {};
    const at = physical.has(id) ? id : input.near(id),
      all = Object.entries(input.semantic).flatMap(([brand, modes]) =>
        Object.entries(modes).map(([theme, m]) => {
          const v = must(m.usage[at] ?? m.tokens[at]).$value as {
            value: number;
            unit: string;
          };
          return [
            `${brand}/${theme}`,
            v.unit === "%" && v.value === 100,
          ] as const;
        }),
      ),
      list = all.flatMap(([k, on]) => (on ? [k] : []));
    return list.length ? { r: list.length === all.length ? true : list } : {};
  };
  /** 別の部品から受け継いだ属性の、直接の継承元（部品.Variant）。同じ所有者の派生は根までたどる。 */
  const inherited = (node: Node, path: string): string | undefined => {
    const slot = must(node.slots.get(path)),
      to = slot.over ?? slot.from;
    if (!to) return;
    const ref = refOf(to);
    return ref.split(".")[0] === node.owner
      ? slot.over && !slot.initial
        ? undefined
        : inherited(must(s.nodes.get(ref)), path)
      : slot.origin === "use"
        ? undefined
        : ref;
  };
  /** 構成部位・根に置いた部品が、何も渡さないときに使う標準の ID。 */
  const standard = (node: Node, { path, origin }: Slot, state: string) => {
    const whole =
      origin === "use" && node.whole && s.nodes.get(node.whole)?.slots.has(path)
        ? node.whole
        : undefined;
    const cut = path.indexOf("."),
      to = must(s.nodes.get(whole ?? must(node.uses.get(path.slice(0, cut)))));
    return idOf(to, whole ? path : path.slice(cut + 1), state);
  };
  /** 自身の Token を持たない状態の参照先。 */
  const nears = (states: readonly string[], ids: readonly string[]) => {
    const list = states.flatMap((state, i) => {
      const id = must(ids[i]);
      return physical.has(id) ? [] : [[state, input.near(id)] as const];
    });
    return !list.length
      ? {}
      : { n: states[0] ? Object.fromEntries(list) : must(list[0])[1] };
  };
  const table: Record<string, Record<string, Record<string, unknown>>> = {},
    shapes: string[] = [],
    list: Record<string, readonly string[]> = {};
  for (const d of s.definitions) {
    const variants: string[] = [];
    for (const variant of d.variants ?? []) {
      const node = must(s.nodes.get(`${d.owner}.${variant}`));
      if (!node.slots.size) continue;
      const a: Record<string, unknown> = {},
        m: Record<string, unknown> = {},
        u: Record<string, readonly string[]> = {},
        parts = new Map<string, string[]>();
      for (const slot of node.slots.values()) {
        const cut = slot.path.lastIndexOf("."),
          part = slot.path.slice(0, cut),
          states = Object.keys(slot.cells),
          plain =
            slot.type === "keyword" ||
            slot.type === "boolean" ||
            optional(slot.property);
        const ids = states.map((state) => idOf(node, slot.path, state)),
          { near } = input;
        for (const id of ids) {
          register(
            slot.type === "keyword" ? `keyword:${slot.property}` : slot.type,
            id,
          );
          list[id] = [
            slot.type,
            physical.has(id) ? "" : input.near(id),
            slot.origin,
          ];
        }
        const nested = within(node, slot.path);
        if (nested || slot.origin === "use") {
          // 利用先の標準と違う値だけを渡す。参照するだけの場所は、値を持つ Token を参照先として残す。
          const passed = states.filter(
              (state, i) =>
                near(must(ids[i])) !== near(standard(node, slot, state)),
            ),
            follow = passed.filter((state) => must(slot.cells[state]).follow);
          if (passed.length)
            m[slot.path] = {
              ...(states[0] ? { s: passed } : {}),
              ...(follow.length ? { f: follow } : {}),
              ...(plain && physical.has(must(ids[0]))
                ? values(must(ids[0]))
                : {}),
              ...nears(
                passed,
                passed.map((state) => idOf(node, slot.path, state)),
              ),
            };
          if (nested) continue;
        }
        const first = must(slot.cells[must(states[0])]),
          follow = Object.fromEntries(
            states.flatMap((state) => {
              const f = must(slot.cells[state]).follow;
              return f && "state" in f ? [[state, f.state]] : [];
            }),
          );
        const from = inherited(node, slot.path),
          type = inputText(inputRule(slot.property, part), slot.property);
        a[slot.path] = {
          t: slot.type,
          ...(states[0] ? { s: states } : {}),
          ...(Object.keys(follow).length ? { f: follow } : {}),
          ...(first.follow && "property" in first.follow
            ? { y: first.follow.property }
            : {}),
          ...(plain && physical.has(must(ids[0])) ? values(must(ids[0])) : {}),
          ...full(slot, must(ids[0])),
          ...(from ? { i: from } : {}),
          ...nears(states, ids),
        };
        const rows = parts.get(part) ?? [];
        parts.set(part, rows);
        const note = (state: string) =>
          "/** 標準：" +
          show(must(slot.cells[state]).source, must(slot.cells[state]).alias) +
          " */";
        rows.push(
          states[0]
            ? slot.property +
                "?:{" +
                states
                  .map((state) => `${note(state)} ${state}?:${type}|undefined`)
                  .join(";") +
                "}|undefined"
            : `${note("")} ${slot.property}?:${type}|undefined`,
        );
      }
      for (const [part, of] of node.uses) {
        const slot = [...node.slots.values()].find(
          (x) => x.path.startsWith(`${part}.`) && within(node, x.path),
        );
        // 派生元・継承元から受け継いだ構成部位は、その場所の Token を通してから利用先へつながる。
        const via =
          slot && (slot.origin === "use" ? node.whole : refOf(slot.from));
        u[part] = via && s.nodes.get(via)?.uses.has(part) ? [of, via] : [of];
      }
      // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
      (table[d.owner] ??= {})[variant] = {
        a,
        ...(Object.keys(u).length ? { u } : {}),
        ...(Object.keys(m).length ? { m } : {}),
        ...(node.omits.size ? { x: Object.fromEntries(node.omits) } : {}),
        ...(node.whole ? { o: node.whole } : {}),
      };
      variants.push(
        "  " +
          variant +
          ":{\n" +
          [...new Set([...parts.keys(), ...node.uses.keys()])]
            .map((part) => {
              const of = node.uses.get(part),
                [owner, name] = of?.split(".") ?? [];
              return (
                "   " +
                part +
                "?:(" +
                [
                  ...(parts.has(part)
                    ? [`{\n    ${must(parts.get(part)).join("\n    ")}\n   }`]
                    : []),
                  ...(of
                    ? [
                        node.omits.has(part)
                          ? "Without<Appearances['" +
                            owner +
                            "']['" +
                            name +
                            "']," +
                            must(node.omits.get(part))
                              .map((k) => `'${k}'`)
                              .join("|") +
                            ">"
                          : `Appearances['${owner}']['${name}']`,
                      ]
                    : []),
                ].join("&") +
                ")|undefined"
              );
            })
            .join("\n") +
          "\n  }",
      );
    }
    if (variants.length)
      shapes.push(` ${d.owner}:{\n${variants.join("\n")}\n }`);
  }
  const contract: Contract = {
    steps,
    shared: Object.fromEntries(
      [...types]
        .filter(([t]) => !t.startsWith("keyword:"))
        .map(
          ([t, l]) =>
            [t, [...l].filter((k) => k.startsWith("Semantic.Base."))] as const,
        )
        .filter(([, l]) => l.length),
    ),
    published: table as unknown as Contract["published"],
  };
  const union = (type: string) =>
    [...(types.get(type) ?? [])].map((k) => `'${k}'`).join("|") || "never";
  return {
    list,
    contract,
    text: [
      "// 生成物。定義（CMP・UDC の definition.ts）から design-system-builder が作る。手で変更しない。",
      ...(Object.keys(tokenTypes) as TokenType[])
        .filter((type) => type !== "keyword")
        .map((type) => `export type ${tokenTypes[type].token}=${union(type)}`),
      "/** 間隔の段階。None と 0 は間隔なし。 */",
      "export type Space=" +
        ["'None'", ...Object.keys(steps).map((k) => `'${k}'`)].join("|"),
      "/** 相対値。% の基準は描画先の親の寸法、lh は置いた場所の一行の高さ、em は置いた場所の文字の大きさ、ch は数字の 0 の幅、dvh は表示領域の高さの 100 分の 1。 */",
      `export type Relative={value:number;unit:${quoted(relativeUnits).join("|")}}`,
      "/** 状態の間と表示の出入りで、途中の値を描ける属性。 */",
      `export type Movable=${quoted(movable).join("|")}`,
      "/** 共通の色で一色に塗る指定。solid(token('…')) で作る。 */",
      "export type Solid={kind:'solid';color:ColorToken}",
      "/** 寸法の受け方。順に、根の固定寸法、そのほかの寸法、上限・下限、間隔。 */",
      ...lengths.map(
        ([name, rule]) =>
          `export type ${name}=${ruleText({ ...rule, name, type: "dimension" } as ReturnType<typeof inputRule>)}`,
      ),
      "export type Keyword={" +
        keywordProperties
          .map(
            (k) =>
              k +
              ":" +
              [
                ...quoted(choicesOf(k)),
                ...(types.get(`keyword:${k}`) ? [union(`keyword:${k}`)] : []),
              ].join("|"),
          )
          .join(";") +
        "}",
      "/** 公開しない経路（部品が描かない部位）を除いた利用先の属性。 */",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: 生成する TypeScript の型の文字列
      "type Below<P extends string,K extends string>=K extends `${P}.${infer R}`?R:never",
      "export type Without<T,K extends string>={[P in keyof T as P extends K?never:[Below<P&string,K>] extends [never]?P:[keyof Without<NonNullable<T[P]>,Below<P&string,K>>] extends [never]?never:P]:[Below<P&string,K>] extends [never]?T[P]:Without<NonNullable<T[P]>,Below<P&string,K>>|undefined}",
      "/** 所有者 → Variant → 部位 → 属性（状態がある属性は状態ごと）。構成部位は利用先の公開属性をそのまま持つ。省略・undefined は標準値のまま。 */",
      `export interface Appearances{\n${shapes.join("\n")}\n}`,
      "/** 共通の値（Base）の型。型を通らない値を適用時に見分ける。 */",
      `export const shared=${JSON.stringify(contract.shared)} as const`,
      `export const steps=${JSON.stringify(steps)} as const`,
      "/** 公開契約の対応表。項目の意味は contracts/evaluate.ts の型が持つ。 */",
      `export const published:unknown=${JSON.stringify(table)}`,
      "",
    ].join("\n"),
  };
}
/** 公開契約と論理 Token の一覧の本文。書き出す場所は呼び出し側が決める。 */
export function published(): { appearance: string; logical: string } {
  const { text, list } = generate();
  // 論理 Token の一覧。id → [型, 自身の値を持たないときに同じ値を持つ Token, 由来]。値は semantic.tokens.json の、その Token が持つ。
  const logicalText =
    "{\n" +
    Object.entries(list)
      .map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`)
      .join(",\n") +
    "\n}\n";
  return { appearance: text, logical: logicalText };
}
