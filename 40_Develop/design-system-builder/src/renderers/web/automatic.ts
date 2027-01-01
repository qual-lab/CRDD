/**
 * 属性と配置の自動の接続。
 *
 * @responsibility 構成の組み込みの要素へ、部品自身の属性を結ぶ。結ぶ先は、同じ名前の配置・根の面・値の参照（style）だけで決め、一つに決まらないものは、部品と属性を示して止める。部品の名前ごとの例外を持たない。
 * @trace ARCH-000003
 */
import {
  type Attribute,
  type Definition,
  roleOf,
} from "../../contracts/attributes.ts";
import { isBuiltIn, surfaceParts } from "../../contracts/built-in.ts";
import {
  isMarker,
  type PartNode,
  type Value,
} from "../../contracts/composition.ts";
import { isRecord, must } from "../../contracts/must.ts";
import type { Plan, Resolved } from "../../contracts/placement.ts";
import { rootPart } from "../../contracts/root.ts";
import { isProperty, type Property } from "../../contracts/style-properties.ts";
import {
  type CssTarget,
  common,
  distances,
  drawnBy,
  type Kind,
  layers,
  markOf,
  roleIn,
  rootable,
  sideIn,
  transforms,
} from "./bindings.ts";
import type { Connection } from "./connect.ts";
import { stateful } from "./states.ts";

export const kebab = (s: string) =>
  s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
/** 組み込みの要素の配置か。 */
export const isBuilt = (r: Resolved): boolean =>
  r.kind === "part" && isBuiltIn((r.node as PartNode).of);
const nodeOf = (r: Resolved) => r.node as PartNode;
export const nameOf = (r: Resolved): string => nodeOf(r).part;
/** 組み込みの種類。塗りと線の描き方だけが違う。 */
export const kindOf = (r: Resolved): Kind => {
  const { of, props } = nodeOf(r);
  return of === "@Shape"
    ? "Shape"
    : of === "@Region"
      ? "Region"
      : of === "@Image"
        ? "Image"
        : of === "@Input" && /^(Checkbox|Radio)$/.test(String(props?.role))
          ? "Mark"
          : "Text";
};
/** 構成の中の配置と、外側の配置。inner は、組み込みの要素の直の子として描かれるか。 */
export type Spot = {
  r: Resolved;
  up: Spot | undefined;
  /** up の要素の、すぐ内側の要素か。間に置いた部品があると、間の要素の数は分からない。 */
  close: boolean;
};
export function spotsOf(p: Plan): readonly Spot[] {
  const list: Spot[] = [];
  const look = (r: Resolved, up: Spot | undefined, close: boolean): void => {
    // 起点の範囲と、送りの棒は、要素を持たない。
    const own =
        isBuilt(r) &&
        !/^(Target|ScrollBar)$/.test(String(nodeOf(r).props?.role)),
      spot = own ? { r, up, close } : undefined;
    if (spot) list.push(spot);
    const placed = r.kind === "part" && !isBuilt(r);
    if (placed) list.push({ r, up, close });
    const next = spot ?? up,
      near = spot ? true : close && !placed;
    for (const s of r.slots.values())
      for (const n of s.nodes) look(n, next, near);
    for (const n of r.inner) look(n, next, near);
  };
  look(p.root, undefined, false);
  return list;
}
/** 要素の名前。根は部品の名前、ほかは部品と配置の名前。 */
export const classFor = (owner: string, p: Plan, r: Resolved): string =>
  r === p.root
    ? kebab(owner)
    : // 同じ部位を二か所に置いたものは、配置の ID で分ける。
      `${kebab(owner)}-${kebab(isBuilt(r) ? (r.id ?? nameOf(r)) : nameOf(r))}`;
/** 状態の名前 → その状態を示せる要素か。 */
const has = (r: Resolved, ...names: readonly string[]) =>
  names.some((k) => nodeOf(r).props?.[k] !== undefined);
/** 役割の候補。 */
function rolesOf(v: Value | undefined): readonly string[] {
  if (typeof v === "string") return [v];
  return isMarker(v) && v.$ === "choose"
    ? [...rolesOf(v.to), ...rolesOf(v.other)]
    : [];
}
const pressable = ["Button", "Link", "Option", "Tab", "MenuItem"];
const operable = (r: Resolved) =>
  nodeOf(r).of === "@Input" ||
  has(r, "onPress", "onDrag") ||
  rolesOf(nodeOf(r).props?.role).some((x) => pressable.includes(x));
const simple: Readonly<Record<string, (r: Resolved) => boolean>> = {
  Default: () => true,
  Hover: operable,
  Pressed: operable,
  Disabled: (r) => has(r, "disabled"),
  Selected: (r) => has(r, "pressed", "selected", "current", "checked"),
  ReadOnly: (r) => has(r, "readOnly"),
  Invalid: (r) => has(r, "invalid"),
  Focus: (r) => operable(r) || has(r, "tabStop", "onKey", "onFocus"),
  Expanded: (r) => has(r, "expanded"),
};
const needs = (state: string): readonly string[] | undefined =>
  Object.hasOwn(simple, state)
    ? [state]
    : /^Selected(Hover|Pressed|Disabled)$/.test(state)
      ? ["Selected", state.slice(8)]
      : undefined;
/** 種別を示す要素の属性。kind に、論理部位の名前ごとに書いたものは、その部位だけが読む。 */
function kindAt(r: Resolved, part: string): string | undefined {
  const { kind } = nodeOf(r).props ?? {};
  if (kind === undefined) return;
  if (isMarker(kind) || typeof kind !== "object" || Array.isArray(kind))
    return "data-kind";
  return kind && Object.hasOwn(kind, part)
    ? `data-kind-${part.toLowerCase()}`
    : undefined;
}
const chain = (from: Spot): readonly Spot[] => {
  const list: Spot[] = [];
  for (let at: Spot | undefined = from; at; at = at.up)
    if (isBuilt(at.r)) list.push(at);
  return list;
};
/** 状態の源になる配置から、対象の配置までの選択子。 */
function selector(
  one: (s: Spot) => string,
  to: Spot,
  part: string,
  state: string,
  all: readonly Spot[],
): string | undefined {
  const at = one(to),
    need = needs(state);
  if (state === "Default" || !state) return at;
  const above = chain(to),
    from = above.find((x) =>
      need
        ? need.every((n) => must(simple[n])(x.r))
        : kindAt(x.r, part) !== undefined,
    );
  if (from) {
    const on = need
      ? stateful(one(from), state)
      : `${one(from)}[${kindAt(from.r, part)}=${state.toLowerCase()}]`;
    if (from === to) return on;
    const path: string[] = [at];
    for (let x: Spot = to; x !== from; x = must(x.up))
      path.unshift(
        `${isBuilt(must(x.up).r) && x.up !== from ? one(must(x.up)) : ""}${x.close ? ">" : " "}`,
      );
    return on + path.join("");
  }
  // 入力を包む領域は、中のただ一つの入力の状態を映す。
  const inner = all.filter(
    (x) =>
      x !== to &&
      nodeOf(x.r).of === "@Input" &&
      chain(x).includes(to) &&
      need?.every((n) => must(simple[n])(x.r)),
  );
  if (!need || inner.length !== 1) return;
  const source = one(must(inner[0]));
  if (need.length === 1 && /^(Hover|Pressed)$/.test(state))
    return `${at}:not(:has(${source}:disabled)):is(${state === "Hover" ? ":hover,[data-state=hover]" : ":active,[data-state=press]"})`;
  // 選択中の Hover・Pressed は、選択を中の入力が、触れているかを領域が示す。
  if (need.length > 1 && /(Hover|Pressed)$/.test(state))
    return stateful(
      `${at}:has(${stateful(source, "Selected")})`,
      state.slice(8),
    );
  return `${at}:has(${stateful(source, state)})`;
}
/** 配置の appearance の、一つの値の場所。 */
type Written = {
  spot: Spot;
  /** 重ねる論理部位（Border など）。面そのものは空。 */
  layer: string;
  property: Property;
  value: Value;
  /** 中の行へ渡す字下げか。この要素の幅は変えない。 */
  inner?: boolean;
};
const isLayer = (k: string) => (layers as readonly string[]).includes(k);
/** 組み込みの配置に直に書いた値。条件で選ぶ塊は、実行時に描くため開かない。 */
function writtenIn(spot: Spot): readonly Written[] {
  const list: Written[] = [],
    walk = (v: Value | undefined, layer: string): void => {
      if (!v || typeof v !== "object" || isMarker(v)) return;
      for (const [k, x] of Object.entries(v as Record<string, Value>))
        if (!layer && isLayer(k)) walk(x, k);
        else if (k === "Indent")
          list.push({ spot, layer, property: "Width", value: x, inner: true });
        else if (isProperty(k))
          list.push({ spot, layer, property: k, value: x });
    };
  walk(nodeOf(spot.r).appearance, "");
  return list;
}
/** 値の中で参照する、自身の属性。 */
function stylesIn(v: unknown, found: Set<string> = new Set()) {
  if (Array.isArray(v)) for (const x of v) stylesIn(x, found);
  else if (v && typeof v === "object") {
    const m = v as { $?: string; path?: string };
    if (m.$ === "style" && m.path) found.add(m.path);
    for (const x of Object.values(v)) stylesIn(x, found);
  }
  return found;
}
/** 構成が読む自身の属性。値の参照（style）と、指定の有無（given）。 */
export function ownPathsIn(v: unknown): readonly string[] {
  if (Array.isArray(v)) return v.flatMap(ownPathsIn);
  if (!v || typeof v !== "object") return [];
  const m = v as { $?: string; path?: string };
  return [
    ...((m.$ === "style" || m.$ === "given") && m.path ? [m.path] : []),
    ...Object.values(v).flatMap(ownPathsIn),
  ];
}
/** 直に書いた参照（その場所の CSS へ結ぶもの）を除いた、実行時の値。 */
export function runtimeOf(v: Value | undefined): Value | undefined {
  if (!v || typeof v !== "object" || isMarker(v) || Array.isArray(v)) return v;
  const kept = Object.entries(v as Record<string, Value>).flatMap(([k, x]) => {
    const direct = isMarker(x) && x.$ === "style",
      left = direct ? undefined : isLayer(k) ? runtimeOf(x) : x;
    return left === undefined ? [] : [[k, left] as const];
  });
  return kept.length ? (Object.fromEntries(kept) as Value) : undefined;
}
type Drawing = {
  spot: Spot;
  css: CssTarget | undefined;
  mark?: `data-${string}`;
};
/** 焦点を自身では受けず、中のただ一つの入力の焦点の線を描く領域。 */
export function ringed(d: Definition, p: Plan): ReadonlySet<Resolved> {
  if (!d.attributes.some((a) => a.part === "FocusRing")) return new Set();
  const spots = spotsOf(p),
    built = spots.filter((s) => isBuilt(s.r)),
    direct = built.filter((s) =>
      writtenIn(s).some(
        (w) =>
          isMarker(w.value) &&
          w.value.$ === "style" &&
          w.value.path.startsWith("FocusRing."),
      ),
    ),
    outer = built.filter((s) => !s.up);
  return new Set(
    (direct.length ? direct : outer).flatMap((s) =>
      !must(simple.Focus)(s.r) &&
      built.filter((x) => nodeOf(x.r).of === "@Input" && chain(x).includes(s))
        .length === 1
        ? [s.r]
        : [],
    ),
  );
}
/** 送りの棒の見た目だけを決める部品か。 */
export const isBar = (p: Plan): boolean =>
  isBuilt(p.root) && nodeOf(p.root).props?.role === "ScrollBar";
/** 送りの棒の接続。画面と、棒の見た目を指定した領域が根になり、その領域より内側では標準に戻す。 */
export function barred(d: Definition, p: Plan): Connection {
  const host = ".system,.system>*,[data-bars],[data-bars]>*",
    variants = d.variants ?? ["Primary"],
    at = nodeOf(p.root).props?.orientation,
    way = (v: string) => String(typeof at === "string" ? at : v).toLowerCase(),
    drawnOn = (name: string) =>
      Object.fromEntries(
        variants.map((v) => [v, `*::-webkit-scrollbar-${name}:${way(v)}`]),
      );
  return {
    owner: d.owner,
    bars: Object.fromEntries(variants.map((v) => [v, way(v)])),
    roots: Object.fromEntries(variants.map((v) => [v, host])),
    parts: {
      Container: "*::-webkit-scrollbar",
      Track: drawnOn("track"),
      Thumb: drawnOn("thumb"),
    },
  };
}
/** 根を組み込みの要素で描くか。 */
export const surfaced = (p: Plan): boolean =>
  spotsOf(p).some((s) => !s.up && isBuilt(s.r));
/** 配置の指定が、塗りか模様を直に書いているか。選び分けは、どちらの側も見る。中を読めない指定は、書いているものとして扱う。 */
const covered = (own: unknown): boolean =>
  isMarker(own)
    ? own.$ !== "choose" || [own.to, own.other].some(covered)
    : isRecord(own) &&
      (own.Pattern !== undefined ||
        (own.Fill !== undefined &&
          !(isMarker(own.Fill) && own.Fill.$ === "style")));

/** 組み込みの要素を持つ部品の接続。read は、計算と、置いた部品へ渡す値だけが読む属性。 */
export function automatic(
  d: Definition,
  p: Plan,
  lent: (path: string) => boolean,
  read: (path: string) => boolean,
): Connection {
  const spots = spotsOf(p),
    built = spots.filter((s) => isBuilt(s.r)),
    outer = built.filter((s) => !s.up),
    cls = (r: Resolved) => classFor(d.owner, p, r),
    by = new Map<string, Spot[]>(),
    written = built.flatMap(writtenIn),
    passed = new Set(
      spots.flatMap((s) => [
        ...stylesIn(
          isBuilt(s.r)
            ? runtimeOf(nodeOf(s.r).appearance)
            : nodeOf(s.r).appearance,
        ),
        ...stylesIn(nodeOf(s.r).props),
      ]),
    ),
    parts: Record<string, string> = {},
    css: Record<string, CssTarget> = {},
    marks: Record<string, `data-${string}`> = {},
    states: Record<string, Readonly<Record<string, string>>> = {},
    variants = d.variants ?? ["Primary"],
    several = variants.length > 1,
    unread: string[] = [],
    wrong: string[] = [];
  const surface = outer.filter((s) => nodeOf(s.r).root),
    root = surface.length ? surface : outer;
  for (const s of spots)
    by.set(nameOf(s.r), [...(by.get(nameOf(s.r)) ?? []), s]);
  const once = new Set<string>();
  for (const a of d.attributes) {
    const path = `${a.part}.${a.property}`;
    if (once.has(path)) continue;
    once.add(path);
    if (lent(path)) continue;
    const same = d.attributes.filter(
        (x) => x.part === a.part && x.property === a.property,
      ),
      where = `${d.owner} / ${path}`,
      direct = written.filter(
        (w) =>
          isMarker(w.value) && w.value.$ === "style" && w.value.path === path,
      ),
      named = by.get(a.part),
      onRoot = !named && (surfaceParts as readonly string[]).includes(a.part);
    const list: Drawing[] = direct.map((w) => {
      const role = roleIn(kindOf(w.spot.r), w.layer, w.property),
        side = sideIn(w.layer);
      return {
        spot: w.spot,
        css: w.inner
          ? "--indent"
          : drawnBy(kindOf(w.spot.r), {
              property: w.property,
              ...(role ? { role } : {}),
              ...(side ? { side } : {}),
            }),
        ...(markOf[w.property] && isRegion(w.spot.r)
          ? { mark: must(markOf[w.property]) }
          : {}),
      };
    });
    // 置き方・動き・出入りは、どの部品の根にも共通の描き方で描く。
    if (!direct.length && common(a.part, a.property)) continue;
    // 値として渡すと書いた属性は、同じ名前の配置へ自動で描かない。
    if (!direct.length && !passed.has(path) && (named || onRoot)) {
      const targets = named ?? root;
      const plain = same.every((x) => typeof x.source === "string");
      if (
        (onRoot || named?.every((s) => root.includes(s))) &&
        rootable(a.part, a.property) &&
        plain &&
        !needsOwn(d, a)
      )
        continue;
      for (const spot of targets)
        list.push({
          spot,
          css:
            (onRoot && distances[path]) ||
            drawnBy(isBuilt(spot.r) ? kindOf(spot.r) : "Text", {
              property: a.property,
              ...roleOfAttribute(a),
            }),
          ...(markOf[a.property] && isBuilt(spot.r) && isRegion(spot.r)
            ? { mark: must(markOf[a.property]) }
            : {}),
        });
    }
    if (!list.length) {
      if (passed.has(path) || read(path)) {
        if (same.some((x) => typeof x.source !== "string") && passed.has(path))
          wrong.push(
            `状態で変わる属性は、値として渡せない ${where}（値の参照を直に書く）`,
          );
        unread.push(path);
      } else if (!rootable(a.part, a.property) || !root.length)
        wrong.push(
          `属性を描く配置がない ${where}（同じ名前の配置か、値の参照 style('${path}') を書く）`,
        );
      continue;
    }
    const [first] = list as [Drawing];
    // 質感は塗りの上の一枚として敷く。要素へ直に書く塗りと模様は、その一枚ごと置き換えてしまう。
    if (a.property === "Material")
      for (const { spot } of list) {
        if (covered(nodeOf(spot.r).appearance))
          wrong.push(
            `質感を敷く領域へ、塗りか模様を直に書いている ${where} と、配置 ${nameOf(spot.r)}（塗りは自身の属性として書く）`,
          );
      }
    if (list.some((x) => x.css !== first.css || x.mark !== first.mark)) {
      wrong.push(`属性の描き方が一つに決まらない ${where}`);
      continue;
    }
    for (const { spot } of list)
      for (const w of written)
        if (
          w.spot === spot &&
          !w.inner &&
          !(isMarker(w.value) && w.value.$ === "style") &&
          (markOf[w.property] ??
            drawnBy(kindOf(spot.r), {
              property: w.property,
              ...(roleIn(kindOf(spot.r), w.layer, w.property)
                ? { role: must(roleIn(kindOf(spot.r), w.layer, w.property)) }
                : {}),
              ...(sideIn(w.layer) ? { side: must(sideIn(w.layer)) } : {}),
            })) === (first.mark ?? first.css)
        )
          wrong.push(
            `描画の接続が二重 ${where} と、配置 ${nameOf(spot.r)} の appearance の ${w.property}`,
          );
    if (first.mark) {
      if (same.some((x) => typeof x.source !== "string"))
        wrong.push(`状態で変えられない属性 ${where}`);
      marks[path] = first.mark;
      continue;
    }
    if (first.css === undefined) {
      wrong.push(`この場所では描けない属性 ${where}`);
      continue;
    }
    css[path] = first.css;
    // Variant によって持つ状態が違う属性は、Variant ごとの選択子で描く。ほかの Variant の規則で、値が消えないようにする。
    const kindsOf = (x: Attribute) =>
        typeof x.source === "string" ? "" : Object.keys(x.source).join(),
      every =
        !several ||
        (new Set(same.flatMap((x) => x.variant ?? variants)).size ===
          variants.length &&
          new Set(same.map(kindsOf)).size === 1),
      one = (s: Spot) =>
        `.${cls(s.r)}` +
        (every ? "" : isBuilt(s.r) ? "[data-variant=@variant]" : "-@variant");
    const listed = new Set(
        same.flatMap((x) =>
          typeof x.source === "string" ||
          ("value" in x.source && !("Default" in x.source))
            ? [""]
            : Object.keys(x.source),
        ),
      ),
      made: Record<string, string> = {};
    for (const state of listed) {
      // 同じ属性を描くどれかが示せればよい。示せない配置は、その状態にならない。
      const each = [
        ...new Set(
          list.flatMap(
            (x) => selector(one, x.spot, a.part, state, spots) ?? [],
          ),
        ),
      ];
      if (!each.length)
        wrong.push(
          `状態を示す配置がない ${where} ${state}（状態の入力を持つ配置の中に置くか、種別を kind で示す）`,
        );
      made[state] =
        each.length > 1 ? `:is(${each.join(",")})` : (each[0] ?? "");
    }
    // 根の要素だけに描くものは、Variant ごとの根として接続する（変形は根だけが持てる）。
    const only =
      !!transforms[a.property] &&
      list.length === 1 &&
      outer.length === 1 &&
      first.spot === outer[0];
    parts[path] = only
      ? "@root"
      : (made[""] ??
        made.Default ??
        (list.length > 1
          ? `:is(${list.map((x) => one(x.spot)).join(",")})`
          : one(first.spot)));
    if (Object.keys(made).some((k) => k && k !== "Default"))
      states[path] = made;
  }
  if (wrong.length)
    throw Error(`属性の接続が決まらない\n${[...new Set(wrong)].join("\n")}`);
  const holders = outer.map((s) => `.${cls(s.r)}`);
  return {
    owner: d.owner,
    ...(root.length ? { surface: true } : {}),
    roots: Object.fromEntries(
      holders.length
        ? variants.map((v) => [
            v,
            holders
              .map((x) => x + (several ? `[data-variant=${v}]` : ""))
              .join(","),
          ])
        : [],
    ),
    parts,
    css,
    ...(Object.keys(marks).length ? { marks } : {}),
    ...(Object.keys(states).length ? { states } : {}),
    ...(unread.length ? { read: unread } : {}),
  };
}
const isRegion = (r: Resolved) => nodeOf(r).of === "@Region";
/** 固定の寸法を自身で決める部品では、寸法をその要素へ直に描く。 */
const needsOwn = (d: Definition, a: Attribute) =>
  /^(Width|Height)$/.test(a.property) &&
  a.part === rootPart &&
  !d.attributes.some(
    (x) => x.part === rootPart && x.property === `${a.property}Mode`,
  );
const roleOfAttribute = (
  a: Attribute,
): Pick<Parameters<typeof drawnBy>[1], "role" | "side"> => {
  const role = a.role ?? roleOf(a.part, a.property);
  return { ...(role ? { role } : {}), ...(a.side ? { side: a.side } : {}) };
};
