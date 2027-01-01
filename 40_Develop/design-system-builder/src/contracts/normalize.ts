/**
 * 5概念の定義から、検査と生成が使う正規形への変換。
 *
 * @responsibility 書いた場所から決まる情報（Variant の一覧・使う部品の一覧・公開入力と通知の区別）を導き、同じことを二か所へ書かせない。値の意味は変えず、決められない書き方は場所を示して止める。
 * @trace ARCH-000003
 */

import type {
  Attribute,
  Inheritance,
  Definition as Normal,
  Use,
} from "./attributes.ts";
import { askingOf, type Declared } from "./asking.ts";
import type {
  Concepts,
  Definition,
  Extend,
  Messages,
  Method,
  Named,
  Placed,
  Property,
  ScreenDefinition,
  UIDefinition,
} from "./authoring.ts";
import { isBuiltIn } from "./built-in.ts";
import {
  assignedOf,
  type Composed,
  type Condition,
  isMarker,
  type Placed as Laid,
  type MethodSpec,
  placeConditions,
  type Run,
  reserved,
  type StateSpec,
  setterOf,
  type Value,
} from "./composition.ts";
import { movedText } from "./moved.ts";
import { isRecord, must } from "./must.ts";
import { warn } from "./notice.ts";
import type { ScreenDefinition as NormalScreen } from "./screen.ts";
import {
  eventSpec,
  type InputSpec,
  isEventType,
  isSlot,
  type Pact,
  specOf,
  type TypeName,
} from "./shape.ts";
import type { UIDefinition as NormalUI } from "./ui.ts";
/** 「値.項目」の、値の名前。 */
export const headOf = (path: string): string => must(path.split(".")[0]);
/** 名前のない根の配置を、利用関係と構造の表示で示す名前。 */
export const rootPlace = "Root";
/** 書ける項目だけがあること。以前の書き方の項目には、移した先を示す。 */
function only(
  value: Readonly<Record<string, unknown>>,
  fields: readonly string[],
  at: string,
): void {
  const extra = Object.keys(value).filter((k) => !fields.includes(k));
  if (extra.length)
    throw Error(`定義にない項目 ${at} ${extra.map(movedText).join("・")}`);
}
/** 部品の描画どうしが使う名前。公開入力と重なると、照合から外れて誤りに気付けない。 */
const drawn = ["appearance", "ref", "key", "derived"];
const concepts = [
  "types",
  "interfaces",
  "properties",
  "events",
  "methods",
  "composition",
];
const notice = ["args", "returns", "optional", "note", "variants"],
  promise = ["args", "returns", "note"],
  slotSpec = ["properties", "events", "methods", "supports", "count"];
type Pacts = Readonly<Record<string, Pact>>;
/** 名前の付いた契約の書き方。 */
function checkPacts(pacts: Pacts, at: string): void {
  for (const [name, p] of Object.entries(pacts)) {
    const where = `${at} の interfaces.${name}`;
    if (!isRecord(p)) throw Error(`契約の書き方が不正 ${where}`);
    if (!/^[A-Z][A-Za-z0-9]*$/.test(name))
      throw Error(`契約の名前の書き方が不正 ${where}`);
    only(p, ["methods", "events", "note"], where);
    if (!Object.keys({ ...p.methods, ...p.events }).length)
      throw Error(`契約に、処理も通知もない ${where}`);
    checkDemand(p, where);
  }
}
/** 中身への要求の書き方。値・通知・処理の名前は、互いに重ならない。 */
function checkDemand(
  s: Pick<InputSpec, "properties" | "events" | "methods">,
  where: string,
): void {
  for (const [k, x] of Object.entries(s.events ?? {}))
    only(x, notice, `${where} の events.${k}`);
  for (const [k, x] of Object.entries(s.methods ?? {}))
    only(x, promise, `${where} の methods.${k}`);
  for (const [k, x] of Object.entries(s.properties ?? {})) {
    if (typeof x !== "string")
      only(x, ["type", "of", "note"], `${where} の properties.${k}`);
    if (/\b(?:event|slot)\b/.test(specOf(x).type))
      throw Error(
        `中身へ渡す値に、通知・差し込み先は書けない ${where} の properties.${k}（通知は events に書く）`,
      );
  }
}
/** 契約の名前の並びを、その中身へ置き換える。 */
function agreed(
  supports: unknown,
  where: string,
  pacts: Pacts,
  used: Set<string>,
): Pacts {
  if (!Array.isArray(supports) || !supports.length)
    throw Error(`supports は、契約の名前を並べる ${where}`);
  return Object.fromEntries(
    (supports as readonly string[]).map((n) => {
      const found = Object.hasOwn(pacts, n) ? pacts[n] : undefined;
      if (!found) throw Error(`契約がない ${where} ${n}（interfaces に書く）`);
      used.add(n);
      return [n, found];
    }),
  );
}
/** 配置に書いた契約の名前を、その中身へ置き換える。 */
function pactsIn<T>(v: T, at: string, pacts: Pacts, used: Set<string>): T {
  if (Array.isArray(v)) return v.map((x) => pactsIn(x, at, pacts, used)) as T;
  if (!isRecord(v)) return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [
      k,
      k === "supports" && ("of" in v || "part" in v)
        ? agreed(x, `${at} ${String(v.part ?? "")}`, pacts, used)
        : pactsIn(x, at, pacts, used),
    ]),
  ) as T;
}
/** 差し込み先の宣言。契約の名前を、その中身へ置き換える。 */
function slotOf(
  p: Omit<InputSpec, "supports"> & { supports?: unknown },
  where: string,
  pacts: Pacts,
  used: Set<string>,
): InputSpec {
  const { supports, ...rest } = p,
    extra = slotSpec.filter((k) => k in p);
  if (extra.length && !isSlot(p.type))
    throw Error(
      `${extra.join("・")} は、差し込み先（slot）だけに書く ${where}`,
    );
  if (p.count !== undefined && !(Number.isInteger(p.count) && p.count > 0))
    throw Error(`必要な数（count）は正の整数で書く ${where}`);
  checkDemand(p, where);
  if (supports === undefined) return rest;
  const made = agreed(supports, where, pacts, used),
    names = [p, ...Object.values(made)].flatMap((x) => [
      ...Object.keys((x as InputSpec).properties ?? {}),
      ...Object.keys(x.events ?? {}),
      ...Object.keys(x.methods ?? {}),
    ]),
    twice = names.filter((n, i) => names.indexOf(n) !== i);
  if (twice.length)
    throw Error(`中身への要求の名前が二つある ${where} ${twice.join("・")}`);
  return { ...rest, supports: made };
}
type Made = Required<
  Pick<
    Composed,
    "states" | "conditions" | "computed" | "typed" | "values" | "methods"
  >
> & { inputs: Record<string, TypeName | InputSpec> };
/** 型の項目が、型の名前か差し込み先の宣言で書いてあること。候補の一覧は、名前を付けた型として分ける。 */
function checkTypes(types: Concepts["types"], at: string): void {
  for (const [name, t] of Object.entries(types ?? {}))
    if (isRecord(t))
      for (const [k, x] of Object.entries(t))
        if (isRecord(x) && isSlot(String(x.type)))
          slotOf(x as InputSpec, `${at} の types.${name}.${k}`, {}, new Set());
        else if (
          // 通知は、渡す値と返す値の型を添えて書ける。
          !(isRecord(x) && isEventType(String(x.type))) &&
          typeof x !== "string"
        )
          throw Error(
            `型の項目は型の名前で書く ${at} の types.${name}.${k}（候補の一覧は、別の型として名前を付ける）`,
          );
}
/** 値・通知・処理を、正規形の区分へ分ける。 */
function valuesOf(
  d: Omit<Concepts, "composition">,
  at: string,
  used = new Set<string>(),
): Made {
  const inputs: Record<string, TypeName | InputSpec> = {},
    states: Record<string, StateSpec> = {},
    conditions: Record<string, Condition> = {},
    computed: Record<string, NonNullable<Composed["computed"]>[string]> = {},
    typed: Record<string, TypeName> = {},
    values: Record<string, Value> = {},
    methods: Record<string, MethodSpec> = {},
    names = new Map<string, string>(),
    pacts = d.interfaces ?? {};
  checkTypes(d.types, at);
  checkPacts(pacts, at);
  const take = (name: string, what: string): void => {
    const old = names.get(name);
    if (old) throw Error(`同じ名前が二つある ${at} ${name}（${old}・${what}）`);
    if ((reserved as readonly string[]).includes(name) && what !== "slot")
      throw Error(`処理が受け取る決まった名前は付けられない ${at} ${name}`);
    if (drawn.includes(name))
      throw Error(`描画が使う決まった名前は付けられない ${at} ${name}`);
    names.set(name, what);
  };
  const split = (name: string, p: Property): void => {
    const where = `${at} の properties.${name}`;
    if (typeof p === "string") {
      if (/\bevent\b/.test(p)) throw Error(`通知は events に書く ${where}`);
      inputs[name] = p;
      return;
    }
    if (!isRecord(p)) throw Error(`値の書き方が不正 ${where}`);
    if ("get" in p) {
      only(p, ["get", "type", "note"], where);
      const { get, type } = p;
      if (typeof get === "function") {
        computed[name] = get as (typeof computed)[string];
        if (type !== undefined) typed[name] = type;
      } else if (isMarker(get)) values[name] = get;
      else throw Error(`算出値は、関数か宣言式で書く ${where}`);
      return;
    }
    if ("state" in p) {
      only(
        p,
        ["type", "state", "default", "initial", "resets", "remember", "note"],
        where,
      );
      if (p.remember && p.resets)
        throw Error(
          `名前で覚える状態は、ほかの値で初期値へ戻せない（remember と resets） ${where}`,
        );
      if (p.initial && p.default !== undefined)
        throw Error(`初期値が二つある（default と initial） ${where}`);
      if (!p.initial && p.default === undefined && !p.type.endsWith("?"))
        throw Error(`初期値がない（default か initial） ${where}`);
      const { state: _, ...rest } = p;
      states[name] = rest as StateSpec;
      take(setterOf(name), "更新関数");
      return;
    }
    if ("condition" in p) {
      only(p, ["type", "condition", "note"], where);
      if (
        !Object.hasOwn(placeConditions, p.condition) ||
        p.type !== placeConditions[p.condition]
      )
        throw Error(
          `置いた場所の条件は ${Object.entries(placeConditions)
            .map(([k, t]) => `${k}（${t}）`)
            .join("・")} だけ ${where}`,
        );
      conditions[name] = p.condition;
      return;
    }
    only(
      p,
      [
        "type",
        "of",
        "note",
        "default",
        "requires",
        "excludes",
        "variants",
        ...slotSpec,
      ],
      where,
    );
    if (/\bevent\b/.test(p.type)) throw Error(`通知は events に書く ${where}`);
    inputs[name] = slotOf(p, where, pacts, used);
  };
  for (const [name, p] of Object.entries(d.properties ?? {})) {
    take(
      name,
      /^slot(?:\[\])?\??$/.test(
        typeof p === "string" ? p : String((p as { type?: string }).type),
      ) && !(isRecord(p) && "get" in p)
        ? "slot"
        : "properties",
    );
    split(name, p);
  }
  for (const [name, e] of Object.entries(d.events ?? {})) {
    take(name, "events");
    const where = `${at} の events.${name}`;
    only(e, notice, where);
    inputs[name] = eventSpec(e);
  }
  for (const [name, m] of Object.entries<Method>(d.methods ?? {})) {
    const where = `${at} の methods.${name}`;
    take(name, "methods");
    if (typeof m === "function") {
      if (m.length > 1)
        throw Error(
          `起きた操作の値を受け取る処理は args と run で書く ${where}`,
        );
      methods[name] = { run: m as Run };
    } else {
      only(m, ["args", "returns", "note", "public", "run"], where);
      const { public: open, run } = m as MethodSpec;
      if (open !== undefined && open !== true)
        throw Error(`public は true だけを書く ${where}`);
      if (run === undefined) throw Error(`処理の本体（run）がない ${where}`);
      if (typeof run !== "function")
        throw Error(`処理の本体（run）は関数で書く ${where}`);
      methods[name] = m as MethodSpec;
    }
  }
  for (const [name, s] of Object.entries(states))
    for (const k of s.resets ?? [])
      if (
        [states, computed, values, methods].some((x) =>
          Object.hasOwn(x, headOf(k)),
        )
      )
        throw Error(
          `状態を戻す値は、外から渡るものだけ ${at} の properties.${name} ${k}`,
        );
  for (const [name, x] of Object.entries(inputs)) {
    const s = specOf(x),
      paired = [...(s.requires ?? []), ...(s.excludes ?? [])];
    if (paired.length && !s.type.endsWith("?"))
      throw Error(
        `組にする入力は、省ける値だけに書く ${at} の properties.${name}`,
      );
    for (const k of paired)
      if (
        k === name ||
        !Object.hasOwn(inputs, k) ||
        !specOf(must(inputs[k])).type.endsWith("?") ||
        paired.indexOf(k) !== paired.lastIndexOf(k)
      )
        throw Error(
          `組にする相手は、ほかの省ける公開入力・通知だけ ${at} の properties.${name} → ${k}`,
        );
  }
  for (const n of Object.keys(pacts))
    if (!used.has(n))
      warn(
        "unused",
        at,
        "interfaces",
        n,
        "どの差し込み先・配置も supports に書かない",
      );
  return { inputs, states, conditions, computed, typed, values, methods };
}
const filled = (made: Partial<Made>): Partial<Made> =>
  Object.fromEntries(
    Object.entries(made).filter(([, v]) => Object.keys(v).length),
  );
/** その Variant で成り立ち得る条件か。Variant だけでは決まらない条件は undefined。 */
function holds(t: unknown, variant: string): boolean | undefined {
  if (!isMarker(t)) return;
  switch (t.$) {
    case "equals":
      return isMarker(t.of) && t.of.$ === "bind" && t.of.path === "variant"
        ? isMarker(t.to)
          ? undefined
          : t.to === variant
        : undefined;
    case "not": {
      const x = holds(t.of, variant);
      return x === undefined ? x : !x;
    }
    case "all":
    case "any": {
      const list = t.of.map((x) => holds(x, variant)),
        end = t.$ === "any";
      return list.includes(end)
        ? end
        : list.includes(undefined)
          ? undefined
          : !end;
    }
    default:
      return;
  }
}
/** 配置を指す名前。同じ部位を、条件を分けて二か所に置くときだけ id を書く。 */
function idIn(n: Record<string, unknown>, part: string, at: string): string {
  if (n.id === undefined) return part;
  if (n.id === part || !/^[A-Z]\w*$/.test(String(n.id)))
    throw Error(`配置の名前は part に書く ${at} ${part} の id ${String(n.id)}`);
  return String(n.id);
}
/** 配置に書いた部品を集め、配置には名前だけを残す。一部の Variant だけに置く部品は、その Variant の公開入力にだけ現れる。 */
function placesOf(
  root: Placed,
  at: string,
  all: readonly string[],
): { uses: Use[]; laid: Laid } {
  const uses: Use[] = [],
    seen = new Set<string>();
  const claim = (part: string, where: string): void => {
    if (seen.has(part))
      throw Error(
        `配置の名前が二つある ${where} ${part}（別の配置には、別の名前を付ける）`,
      );
    seen.add(part);
  };
  const add = (
    x: Named,
    where: string,
    within: readonly string[],
    assigned: readonly string[] = [],
    id = x.part,
  ): string => {
    only(x, ["part", "of", "omit", "root"], where);
    claim(id, where);
    // 部品が違っても、同じ Variant に重ならなければ、別の置き場所として持つ。
    const body = ({ of, omit, root }: Omit<Use, "part">) =>
        JSON.stringify([of, omit, root]),
      known = uses.findIndex(
        (u) =>
          u.part === x.part &&
          (body(u) === body(x) ||
            within.some((v) => (u.variant ?? all).includes(v))),
      ),
      was = uses[known];
    // 同じ部位の二つ目の置き場所。見た目の公開入力は一つで、どちらにも同じ値が届く。
    if (was) {
      if (body(was) !== body(x))
        throw Error(
          `同じ部位の置き場所で、置く部品か omit が違う ${where} ${x.part}（別の部位には、別の名前を付ける）`,
        );
      const { variant, ...rest } = was,
        list = variant && [...new Set([...variant, ...within])];
      uses[known] = {
        ...rest,
        places: [...(was.places ?? []), id],
        ...(list && list.length < all.length ? { variant: list } : {}),
        ...(assigned.length || was.assigned?.length
          ? { assigned: [...new Set([...(was.assigned ?? []), ...assigned])] }
          : {}),
      };
      return x.part;
    }
    uses.push({
      ...x,
      places: [id],
      ...(within.length < all.length ? { variant: within } : {}),
      ...(assigned.length ? { assigned } : {}),
    });
    return x.part;
  };
  /** 値の中に置いた中身（nodes）。 */
  const value = (v: unknown, within: readonly string[]): unknown =>
    Array.isArray(v)
      ? v.map((x) => value(x, within))
      : isMarker(v) && v.$ === "nodes"
        ? { ...v, nodes: v.nodes.map((n) => node(n as Placed, false, within)) }
        : isRecord(v)
          ? Object.fromEntries(
              Object.entries(v).map(([k, x]) => [k, value(x, within)]),
            )
          : v;
  function node(
    given: Placed,
    top: boolean,
    outer: readonly string[] = all,
  ): Laid {
    const n = given as Record<string, unknown>,
      within = outer.filter((v) => holds(n.when, v) !== false),
      out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(n))
      out[k] =
        k === "children" || k === "group"
          ? (v as readonly Placed[]).map((x) => node(x, false, within))
          : k === "slots"
            ? Object.fromEntries(
                Object.entries(v as Record<string, readonly Placed[]>).map(
                  ([s, list]) => [s, list.map((x) => node(x, false, within))],
                ),
              )
            : k === "omit"
              ? v
              : value(v, within);
    if ("again" in n || (!("of" in n) && !("part" in n))) return out as Laid;
    const { of, omit, root } = n as Partial<Named>,
      part = (n.part ?? "") as string;
    if (of === undefined) throw Error(`置く部品がない（of） ${at} ${part}`);
    if (isBuiltIn(of)) {
      // 組み込みは部品ではないため、利用する部品の表に入れない。
      if (!part)
        throw Error(`組み込みの要素には、配置の名前（part）が要る ${at} ${of}`);
      if (omit) throw Error(`組み込みの要素に omit は書けない ${at} ${part}`);
      claim(idIn(n, part, at), at);
      return out as Laid;
    }
    if (!part && !top)
      throw Error(`配置の名前（part）を省けるのは根だけ ${at} ${of}`);
    if (part === rootPlace)
      throw Error(
        `配置の名前に使えない（名前のない根を示す名前） ${at} ${part}`,
      );
    const id = idIn(n, part, at);
    add(
      {
        part,
        of,
        ...(omit ? { omit } : {}),
        ...(root ? { root } : {}),
      },
      at,
      within,
      assignedOf(n.appearance as Value | undefined),
      id,
    );
    for (const k of ["of", "omit", "root"]) delete out[k];
    return { ...out, part, ...(part ? {} : { id: rootPlace }) } as Laid;
  }
  const laid = node(root, true);
  return { uses, laid };
}
const listOf = (key: string): readonly string[] =>
  key.split(",").map((x) => x.trim());
/** 部品の定義。 */
export function normalize(d: Definition): Normal {
  const at = d.owner;
  only(d, ["kind", "owner", "layout", "contrast", "styles", ...concepts], at);
  if (!isRecord(d.styles)) throw Error(`見た目（styles）がない ${at}`);
  if (!isRecord(d.composition)) throw Error(`構成（composition）がない ${at}`);
  const variants = [...new Set(Object.keys(d.styles).flatMap(listOf))],
    attributes: Attribute[] = [],
    inherits: Inheritance[] = [],
    selects: Record<string, Readonly<Record<string, string | boolean>>> = {};
  let standard: string | undefined;
  for (const [key, s] of Object.entries(d.styles)) {
    const list = listOf(key);
    only(s, ["extends", "select", "tokens"], `${at} の styles.${key}`);
    if (new Set(list).size !== list.length || list.some((v) => !v))
      throw Error(`Variant の重複・欠落 ${at} の styles.${key}`);
    for (const t of s.tokens ?? []) {
      if ("variant" in t)
        throw Error(`Variant は styles のキーに書く ${at} ${t.part}`);
      attributes.push({ ...t, variant: list });
    }
    for (const x of [s.extends ?? []].flat() as readonly Extend[]) {
      only(x, ["from", "parts", "reason"], `${at} の styles.${key} の extends`);
      const [from, to] = x.from.includes(".")
        ? (x.from.split(".") as [string, string])
        : [at, x.from];
      for (const variant of list)
        inherits.push({ ...x, variant, from, fromVariant: to });
    }
    for (const v of list) {
      if (s.select) {
        if (selects[v]) throw Error(`Variant を選ぶ値が二つある ${at}.${v}`);
        selects[v] = s.select;
        if (!Object.keys(s.select).length) standard ??= v;
      }
    }
  }
  const used = new Set<string>(),
    composition = pactsIn(d.composition, at, d.interfaces ?? {}, used),
    { inputs, methods, ...rest } = valuesOf(d, at, used),
    placed = placesOf(composition, at, variants),
    uses = placed.uses.map((u) => ({ ...u, variant: u.variant ?? variants }));
  return {
    kind: d.kind,
    owner: d.owner,
    attributes,
    variants,
    ...(inherits.length ? { inherits } : {}),
    ...(uses.length ? { uses } : {}),
    ...(standard ? { standard } : {}),
    // 標準だけを示したときは、Variant の名前で選ぶ。
    ...(Object.values(selects).some((x) => Object.keys(x).length)
      ? { selects }
      : {}),
    ...(d.layout ? { layout: d.layout } : {}),
    ...(d.contrast ? { contrast: d.contrast } : {}),
    ...(d.types ? { types: d.types } : {}),
    inputs,
    ...filled(rest),
    ...(Object.keys(methods).length ? { methods } : {}),
    ...(d.interfaces ? { pacts: d.interfaces } : {}),
    composition: placed.laid,
  };
}
/** UI・画面に共通の部分。置いた部品の値は公開 Props（appearance）で渡すため、omit は書けない。 */
function composedOf(
  own: Concepts & Declared & { messages?: Messages },
  at: string,
): Composed {
  if (!isRecord(own.composition))
    throw Error(`構成（composition）がない ${at}`);
  const { d, asking } = askingOf(own, at);
  const used = new Set<string>(),
    composition = pactsIn(
      d.composition as Placed,
      at,
      d.interfaces ?? {},
      used,
    ),
    messages = d.messages && pactsIn(d.messages, at, d.interfaces ?? {}, used),
    { inputs, ...rest } = valuesOf(d, at, used);
  return {
    ...(d.types ? { types: d.types } : {}),
    inputs,
    ...filled(rest),
    ...(messages
      ? { messages: messages as NonNullable<Composed["messages"]> }
      : {}),
    ...(d.interfaces ? { pacts: d.interfaces } : {}),
    ...(asking ? { asking } : {}),
    composition: composition as Laid,
  };
}
/** 描く UI だけが書く項目。 */
const asks = ["messages", "guards", "asking"],
  viewed = ["name", "surface", ...asks, ...concepts];
export function normalizeUI(d: UIDefinition, at: string): NormalUI {
  if (!isRecord(d)) return d as NormalUI;
  const all = Object.entries(d),
    rest = Object.fromEntries(
      all.filter(([k]) => !viewed.includes(k)),
    ) as NormalUI;
  if (d.composition === undefined) {
    const extra = all.flatMap(([k]) => (viewed.includes(k) ? [k] : []));
    if (extra.length)
      throw Error(
        `構成（composition）のない UI に、描くための項目がある ${at} ${extra.join("・")}`,
      );
    return rest;
  }
  return {
    ...rest,
    view: {
      name: d.name as string,
      ...(d.surface === undefined ? {} : { surface: d.surface }),
      ...composedOf(d, at),
    },
  };
}
export function normalizeScreen(d: ScreenDefinition, at: string): NormalScreen {
  if (!isRecord(d)) return d as NormalScreen;
  only(d, ["id", "name", ...asks, ...concepts], at);
  return { id: d.id, name: d.name, ...composedOf(d, at) };
}
