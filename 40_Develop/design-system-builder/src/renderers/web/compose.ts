/**
 * 構成の定義から Web の描画を作る。
 *
 * @responsibility 検査を終えた配置を、型付きの React のコードと描画先の接続へ変える。部品の名前と見た目の値は持たない。
 * @trace ARCH-000003
 */

import type { Asking } from "../../contracts/asking.ts";
import type { Definition, Structure } from "../../contracts/attributes.ts";
import { isReference } from "../../contracts/built-in.ts";
import {
  type Act,
  type Bind,
  type Composed,
  type Condition,
  type Each,
  type Event,
  isMarker,
  isStr,
  type Marker,
  type PartNode,
  placeConditions,
  raised,
  type SlotNode,
  type Str,
  setterOf,
  type Test,
  type Value,
} from "../../contracts/composition.ts";
import { openMethods } from "../../contracts/interface.ts";
import { must } from "../../contracts/must.ts";
import {
  entriesOf,
  mentions,
  outside,
  type Plan,
  plan,
  type Resolved,
  raises,
  type Slot,
  subjectOf,
  type Target,
} from "../../contracts/placement.ts";
import { motionPart, rootPart } from "../../contracts/root.ts";
import {
  type Contract,
  callable,
  demands,
  elementOf,
  type InputSpec,
  type Inputs,
  isEventType,
  isSlot,
  isSlots,
  passed,
  shapeOf,
  speaks,
  specOf,
  type TypeName,
  type Types,
} from "../../contracts/shape.ts";
import { adopt } from "./adopt.ts";
import {
  automatic,
  barred,
  classFor,
  isBar,
  isBuilt,
  ownPathsIn,
  ringed,
  runtimeOf,
  spotsOf,
  surfaced,
} from "./automatic.ts";
import { rootable } from "./bindings.ts";
import type { Connection } from "./connect.ts";

/** 起きた操作の、at 番目の値の名前。定義の名前は英小文字で始まるため、下線で始まる名前とは重ならない。 */
const raisedName = (at: number) => `_raised${at}`;
/** 引数の名前に使えない、JavaScript と React の語。 */
const words = new Set(
  "arguments await break case catch class const continue debugger default delete do else enum eval export extends false finally for function if implements import in instanceof interface key let new null package private protected public ref return static super switch this throw true try typeof undefined var void while with yield".split(
    " ",
  ),
);
/** 置いた場所の条件を読む式。 */
function conditionRead(on: Condition, need: (what: string) => string): string {
  switch (on) {
    case "Narrow":
      return `${need("useNarrow")}()`;
    case "Layer":
      return `${need("useFloated")}()`;
    case "ModalBlocked":
      return "_modal.blocked";
    case "Pressable":
      return `${need("usePressable")}()`;
    case "Locale":
      return `${need("useLocale")}()`;
    case "Brand":
      return `${need("useBrandAsset")}()`;
    case "Field":
      return `${need("useField")}()!==undefined`;
  }
}
/** 名前のない根に置いた部品か。 */
const isWhole = (r: Resolved) =>
  r.kind === "part" && !(r.node as PartNode).part;
/** 算出値と処理が、styles.<部位>.<属性> で読む自身の属性。 */
export function stylesReadBy(d: Definition): ReadonlySet<string> {
  const runs = [
      ...Object.values(d.computed ?? {}),
      ...Object.values(d.methods ?? {}).flatMap((m) => (m.run ? [m.run] : [])),
    ],
    found = new Set<string>();
  for (const f of runs)
    for (const m of String(f).matchAll(
      /\bstyles\.([A-Z]\w*(?:\??\.[A-Z]\w*)+)/g,
    ))
      found.add(must(m[1]).replaceAll("?", ""));
  return found;
}
/** styles の型。一部の Variant だけが持つ属性は、ないことがある。 */
function stylesType(d: Definition, paths: readonly string[]): string {
  const variants = d.variants ?? ["Primary"],
    walk = (list: readonly (readonly string[])[], at: string): string =>
      `{${[...new Set(list.map(([k]) => must(k)))]
        .map((k) => {
          const inner = list.filter((x) => x[0] === k).map((x) => x.slice(1)),
            path = at ? `${at}.${k}` : k;
          if (inner.some((x) => x.length))
            return `readonly ${k}:${walk(inner, path)}`;
          const held = d.attributes.filter(
              (a) => `${a.part}.${a.property}` === path,
            ),
            every =
              new Set(held.flatMap((a) => a.variant ?? variants)).size ===
              variants.length;
          const kind = path.endsWith(".Fill") ? "string" : "number";
          return `readonly ${k}${every ? "" : "?"}:${kind}${every ? "" : "|undefined"}`;
        })
        .join(";")}}`;
  return walk(
    paths.map((x) => x.split(".")),
    "",
  );
}
/** すべての部品の接続を、構成から作る。 */
export function complete(whole: Structure): Connection[] {
  const { definitions, nodes } = adopt(
    whole,
    new Set(
      whole.definitions.flatMap((d) =>
        surfaced(plan(subjectOf(d), entriesOf(whole.definitions)))
          ? [d.owner]
          : [],
      ),
    ),
  );
  const entry = entriesOf(definitions);
  return definitions.map((d) => {
    /** 根の大きさの実寸は、根の共通の描き方で受け継ぐか、この部品の要素へ直に描くかを、この部品の構成が決める。 */
    const lent = (path: string) => {
      const list = (d.variants ?? []).flatMap(
          (v) => nodes.get(`${d.owner}.${v}`)?.slots.get(path) ?? [],
        ),
        part = path.slice(0, path.lastIndexOf("."));
      return (
        list.length > 0 &&
        list.every(
          (x) =>
            x.initial &&
            (!rootable(part, x.property) || x.property.endsWith("Mode")),
        )
      );
    };
    const p = plan(subjectOf(d), entry);
    if (isBar(p)) return barred(d, p);
    const used = stylesReadBy(d),
      strange = [...used, ...ownPathsIn(d.composition)].filter(
        (path) =>
          !(d.variants ?? ["Primary"]).some((v) =>
            nodes.get(`${d.owner}.${v}`)?.slots.has(path),
          ),
      );
    if (strange.length)
      throw Error(
        `構成と処理が読む、自身の属性がない ${d.owner} ${[...new Set(strange)].join("・")}`,
      );
    return automatic(d, p, lent, (path) => used.has(path));
  });
}
/** 生成する一件。component は部品の定義、ないときは UI・画面。 */
export type Drawing = {
  name: string;
  subject: Composed;
  plan: Plan;
  component?: Definition;
  /** 処理・call・最初の焦点が使う配置。 */
  reached: ReadonlySet<string>;
  /** 処理が一覧で読む契約 → 対応する配置。 */
  gathers: ReadonlyMap<string, readonly string[]>;
  /** 表示が確定した後の処理を予約するか。 */
  defers: boolean;
  /** 参照の名前（入口 → import 元）。 */
  module: (target: Pick<Target, "owner">) => string;
  /** 型の所有者 → import 元。 */
  owner: (owner: string) => string;
  /** 定義の関数と、定義が名前付きで公開するものを写したモジュール（rules.ts）。 */
  rules: string;
  /** 部品の定義にある名前付きの型。 */
  typesOf: (owner: string) => Types | undefined;
  /** 定義が default のほかに名前付きで公開するもの。部品の公開入口からも使える。 */
  exposes: readonly string[];
  /** Variant ごとに、それを選ぶ入力の値。 */
  selects: (owner: string) => Definition["selects"];
  /** 置いた領域の、送りの棒の見た目だけを決める部品か。 */
  bars: (owner: string) => boolean;
  /** 部品の中で、面の質感を描く要素の名前（選択子）。 */
  clad: (owner: string) => readonly string[];
  /** どれかのブランド・テーマで、その部品.Variant（part があれば、その部位）が動かす属性を持つか。 */
  moves: (owner: string, variant: string, part?: string) => boolean;
};
export function draw(g: Drawing): string {
  const { name, subject, plan: p, component } = g,
    {
      inputs = {},
      types = {},
      states = {},
      conditions = {},
      computed = {},
      typed: told = {},
      methods = {},
    } = subject,
    acting = [computed, methods].some((x) => Object.keys(x).length),
    /** 置いた側から呼べる処理。 */
    offered = openMethods(methods),
    open = Object.keys(offered).length > 0,
    { values } = p,
    imports = new Map<string, Set<string>>(),
    typed = new Map<string, Set<string>>(),
    web = "@crdd/design/web";
  const need = (from: string, what: string) => {
    if (!imports.has(from)) imports.set(from, new Set());
    must(imports.get(from)).add(what);
    return what;
  };
  const needType = (from: string, what: string) => {
    if (!typed.has(from)) typed.set(from, new Set());
    must(typed.get(from)).add(what);
    return what;
  };
  const tsName = (n: string): string => {
    switch (n) {
      case "text":
        return "string";
      case "str":
        return `${needType(web, "Str")}|string`;
      case "number":
        return "number";
      case "boolean":
        return "boolean";
      case "slot":
        return needType("react", "ReactNode");
      case "empty":
        return "null";
      case "unknown":
        return "unknown";
      case "IconKey":
        return needType("@crdd/design/icons", "IconKey");
      case "Press":
      case "Color":
      case "BrandAsset":
        return needType(web, n);
      // ID（系列など）ごとの数。値がないこと（null・省略）を 0 と分ける。
      case "Amounts":
        return "Readonly<Record<string,number|null|undefined>>";
    }
    if (Object.hasOwn(types, n)) return n;
    const [owner, type] = n.split(".");
    // 別の部品の同じ名前の型と重ならないよう、所有者の名前を付けて取り込む。
    if (owner && type) {
      // 選択肢だけの型は、値の一覧で書く。
      const known = g.typesOf(owner)?.[type];
      if (Array.isArray(known) && known.every((x) => typeof x !== "object"))
        return `(${known.map((x) => JSON.stringify(x)).join("|")})`;
      needType(g.owner(owner), `${type} as ${owner}_${type}`);
      return `${owner}_${type}`;
    }
    throw Error(`構成が不正\n${name}：型がない ${n}`);
  };
  const ts = (n: TypeName) => {
    const s = shapeOf(n);
    return s.any
      .map((x) =>
        x.list
          ? `readonly ${x.name === "str" ? `(${tsName(x.name)})` : tsName(x.name)}[]`
          : tsName(x.name),
      )
      .join("|");
  };
  const field = (k: string, t: TypeName) =>
    `${k}${t.endsWith("?") ? "?" : ""}:${ts(t)}${t.endsWith("?") ? "|undefined" : ""}`;
  /** 差し込み先の型。要求のある差し込み先は、受け取るものを名前で読む関数になる。 */
  const slotType = (s: InputSpec): string => {
    if (isSlots(s.type)) return `readonly (${slotType(elementOf(s))})[]`;
    const node = () => needType("react", "ReactNode"),
      offered = callable(s);
    if (demands(s))
      return `((slot:{${[
        ...Object.entries(passed(s)).map(([k, x]) => typedField(k, x)),
        ...(Object.keys(offered).length
          ? [
              `ref?:${needType("react", "RefCallback")}<${handleType(offered)}>|undefined`,
            ]
          : []),
      ].join(";")}})=>${node()})`;
    if (s.count === 1) return needType("react", "ReactElement");
    return s.count === undefined
      ? node()
      : `readonly [${Array.from({ length: s.count }, node).join(",")}]`;
  };
  /** 公開入力・渡す値の、名前と型。標準値のある入力は省ける。 */
  const typedField = (k: string, s: InputSpec): string => {
    if (isEventType(s.type)) return eventType(k, s);
    const optional = s.type.endsWith("?") || s.default !== undefined,
      type = isSlot(s.type)
        ? slotType(s)
        : s.of
          ? s.of.map((x) => JSON.stringify(x)).join("|")
          : ts(s.type);
    return `${k}${optional ? "?" : ""}:${type}${optional ? "|undefined" : ""}`;
  };
  const typeText = (t: Types[string]): string =>
    Array.isArray(t)
      ? (t as readonly unknown[])
          .map((x) =>
            typeof x !== "object"
              ? JSON.stringify(x)
              : `{${Object.entries(x as Record<string, unknown>)
                  .map(([k, v]) =>
                    typeof v === "string"
                      ? `readonly ${field(k, v)}`
                      : `readonly ${k}:${(v as string[]).map((y) => JSON.stringify(y)).join("|")}`,
                  )
                  .join(";")}}`,
          )
          .join("|")
      : `{${Object.entries(t as Record<string, TypeName | InputSpec>)
          .map(([k, v]) => `readonly ${typedField(k, specOf(v))}`)
          .join(";")}}`;
  const bound = (b: Bind) => {
    const [head = "", ...rest] = b.path.split("."),
      steps = p.loose.get(b) ?? [];
    return (
      // 組み合わせた値は、使う場所で求める。条件が成り立たない場所の値を先に計算しないため。
      (Object.hasOwn(values, head)
        ? `(${js(values[head])})`
        : p.called.has(head)
          ? `_shown.${head}`
          : head) +
      // 条件で確かめた算出値も、操作の中では言語の型が覚えていない。
      (rest.length &&
      !steps[0] &&
      p.called.has(head) &&
      told[head]?.endsWith("?")
        ? "!"
        : "") +
      rest.map((k, i) => `${steps[i] ? "?." : "."}${k}`).join("")
    );
  };
  /** 公開の処理を呼ぶ式。 */
  const reachCall = (e: Act): string => {
    const [id = "", method = ""] = e.path.split(".");
    return `_places.children.${id}${p.maybe.has(e) ? "?." : "."}${method}${p.unsure.has(e) ? "?." : ""}(${argsOf(e).map(js).join(",")})`;
  };
  const fire = (e: Act): string => {
    if (e.$ === "call") return reachCall(e);
    const f = bound({ $: "bind", path: e.path });
    return `${f}${p.maybe.has(e) ? "?." : ""}(${argsOf(e).map(js).join(",")})`;
  };
  /** 引数を書かない操作には、起きた操作の値をそのまま渡す。 */
  const argsOf = (e: Act): readonly Value[] =>
    e.args ??
    (e.$ === "call"
      ? []
      : Array.from({ length: p.wants.get(e) ?? 0 }, (_, at) => raised(at)));
  /** 起きた操作が決めた数の値だけを渡す。 */
  const trimmed = (m: Event | Bind, f: string): string => {
    const { count, maybe } = must(p.trims.get(m)),
      names = Array.from({ length: count }, (_, i) => raisedName(i)).join(",");
    return `(${maybe ? `${f}&&` : ""}((${names})=>${f}(${names})))`;
  };
  /** 並びの項目に渡す処理へ、何をするかを決める値を添える。同じなら、項目を描き直さずに済む。
   *  値を返す処理は、描くときに読まれることがあるため、描くたびに違うものとして扱う。
   *  算出値を渡す処理も同じ。比べるために、操作のときまで求めない値を先に求めない。
   *  項目の値は、描くときに読む。項目の中の、読むときに初めて求める値を処理へ渡すと、描くときに求める。 */
  const tie = (m: Event, code: string): string => {
    const own = Object.hasOwn(methods, m.path) ? methods[m.path] : undefined,
      args = argsOf(m);
    if (
      !repeating ||
      own?.returns !== undefined ||
      mentions(args, Object.keys(computed)) ||
      args.some((x) => raises(x).length && !(isMarker(x) && x.$ === "raised"))
    )
      return code;
    const by = [
      own
        ? JSON.stringify(`${name}.${m.path}`)
        : bound({ $: "bind", path: m.path }),
      ...args.map((x) =>
        isMarker(x) && x.$ === "raised" ? JSON.stringify(x) : js(x),
      ),
    ];
    return `${need(web, "tied")}(${code},[${by.join(",")}])`;
  };
  /** 起きた操作の値を受け取る引数。 */
  const params = (events: readonly Act[]) => {
    const at = events.flatMap((e) => argsOf(e).flatMap(raises));
    return at.length
      ? Array.from({ length: Math.max(...at) + 1 }, (_, i) =>
          raisedName(i),
        ).join(",")
      : "";
  };
  /** 繰り返す並び。 */
  const listed = (e: Each): string =>
    `${js(e.of)}${e.only === undefined ? "" : `.filter((${e.as})=>${js(e.key)}===${js(e.only)})`}`;
  function js(v: Value): string {
    if (v === undefined) return "undefined";
    if (!isMarker(v)) {
      if (Array.isArray(v))
        return `[${(v as readonly Value[]).map(js).join(",")}]`;
      return v && typeof v === "object"
        ? `{${Object.entries(v)
            .map(([k, x]) => `${JSON.stringify(k)}:${js(x)}`)
            .join(",")}}`
        : JSON.stringify(v);
    }
    const m: Marker = v;
    switch (m.$) {
      case "bind": {
        // 条件で確かめた値も、操作の中では言語の型が覚えていない。
        const x = bound(m) + (p.sure.has(m) ? "!" : ""),
          to = p.relays.get(m);
        return to
          ? relay(x, to.from, to.to, !p.sure.has(m))
          : p.trims.has(m)
            ? trimmed(m, x)
            : said(m, x);
      }
      case "str":
        return said(m, meaning(m));
      case "event": {
        const f = bound({ $: "bind", path: m.path });
        return tie(
          m,
          m.args
            ? `${p.maybe.has(m) ? `${f}&&` : ""}((${params([m])})=>${fire(m)})`
            : p.trims.has(m)
              ? trimmed(m, f)
              : f,
        );
      }
      case "call":
        return `((${params([m])})=>${reachCall(m)})`;
      case "sequence":
        return `(${params(m.events)})=>{${m.events.map(fire).join(";")}}`;
      case "raised":
        return said(m, raisedName(m.at));
      case "choose":
        return `(${test(m.when)}?${js(m.to)}:${js(m.other)})`;
      case "concat":
        return `(""+${m.of.map(letters).join("+")})`;
      case "repeat":
        return exact(
          m,
          `${listed(m.each)}.map((${m.each.as}${m.each.index ? `,${m.each.index}` : ""})=>(${js(m.item)}))`,
        );
      case "nodes": {
        const filled = p.fills.get(m);
        return filled
          ? slot(filled)
          : value(m.nodes.map((n) => must(p.inner.get(n))));
      }
      case "style": {
        const at = m.path.lastIndexOf(".");
        return `(look.pick(${JSON.stringify(m.path.slice(0, at))},${JSON.stringify(m.path.slice(at + 1))}) as never)`;
      }
      default:
        return `(${test(m)})`;
    }
  }
  /** 文言そのもの。 */
  const meaning = ({ id, params }: Str): string =>
    `${need(web, "sayable")}(${JSON.stringify(id)}${params ? `,${js(params)}` : ""})`;
  /** 文字だけを受け取る場所では、文言を文へ解いて渡す。 */
  const said = (at: object, x: string): string => {
    if (!p.says.has(at)) return x;
    need(web, "useSay");
    return `_say(${x})`;
  };
  /** 展開して初めて数が決まる並び。 */
  const exact = (at: object, list: string): string => {
    const x = p.counts.get(at);
    return x
      ? `${need(web, "counted")}(${JSON.stringify(`${name} → ${x.name}`)},${x.count},${list})`
      : list;
  };
  /** 差し込まれた中身を、別の差し込み先の受け取り方に合わせる。要求のある差し込み先は関数、ない差し込み先は中身そのもの。 */
  function relay(
    x: string,
    from: InputSpec,
    to: InputSpec,
    loose: boolean,
  ): string {
    const [gives, takes] = [demands(from), demands(to)],
      maybe = loose && from.type.endsWith("?");
    if (gives === takes) return x;
    if (isSlots(from.type))
      return `${x}${maybe ? "?" : ""}.map(_x=>${takes ? "()=>_x" : "_x({})"})`;
    if (gives) return `${x}${maybe ? "?." : ""}({})`;
    return maybe ? `(${x}===undefined?undefined:()=>${x})` : `()=>${x}`;
  }
  /** つなげる文字の一つ。値がないときは、文字にしない。 */
  function letters(v: Value): string {
    if (v === undefined || v === null) return '""';
    // 組み合わせた値は、その式の中で確かめる。
    if (isMarker(v) && v.$ === "bind")
      return Object.hasOwn(values, v.path)
        ? letters(values[v.path])
        : `(${said(v, bound(v))}??"")`;
    if (isMarker(v) && v.$ === "choose")
      return `(${test(v.when)}?${letters(v.to)}:${letters(v.other)})`;
    return js(v);
  }
  /** 比べる値。条件の式では、値があることの印（!）は要らない。 */
  const plain = (v: Value) =>
    isMarker(v) && v.$ === "bind" ? bound(v) : js(v);
  function test(t: Test): string {
    switch (t.$) {
      case "present": {
        const x = plain(t.of),
          kind = p.tests.get(t);
        return kind === "slot"
          ? `${need(web, "present")}(${x})`
          : kind === "open"
            ? `${need(web, "filled")}(${x})`
            : kind === "text" || kind === "str"
              ? `(${x}!=null&&(${x} as unknown)!=="")`
              : kind === "list"
                ? `(${x}!=null&&${x}.length>0)`
                : `${x}!=null`;
      }
      case "equals":
        return `${plain(t.of)}===${plain(t.to)}`;
      case "not":
        return `!(${test(t.of)})`;
      case "all":
        return `(${t.of.map(test).join("&&")})`;
      case "any":
        return `(${t.of.map(test).join("||")})`;
      case "given":
        return `look.given(${JSON.stringify(t.path)})`;
      default:
        return `!!${isMarker(t) && t.$ === "bind" ? bound(t) : js(t)}`;
    }
  }
  /** 要素の中の文字。続きの文字は、つなげずに並べる。 */
  const written = (v: Value): string =>
    isMarker(v) && v.$ === "concat" ? v.of.map(written).join("") : `{${js(v)}}`;
  const built = component && spotsOf(p).some((x) => isBuilt(x.r)),
    /** 局所変数を持つ、いちばん外側の組み込みの要素。 */
    holders = new Set(
      spotsOf(p).flatMap((x) => (!x.up && isBuilt(x.r) ? [x.r] : [])),
    ),
    /** 大きさ・置き方と、置いた側の結び付きを受ける要素。 */
    bodies = new Set(
      holders.has(p.root)
        ? [p.root]
        : [...holders].filter((r) => (r.node as PartNode).root),
    ),
    rings = component && built ? ringed(component, p) : new Set<Resolved>(),
    /** 面の質感を描く要素の名前。 */
    faces = component && built ? g.clad(component.owner) : [],
    fixed: string[] = [],
    kept: string[] = [];
  // 根に置いた部品と、大きさを引き受ける部位は、大きさと置き方を自身で受ける。
  const delegated = isWhole(p.root) || !!component?.uses?.some((u) => u.root);
  if (built && !delegated && !bodies.size && holders.size === 1)
    bodies.add(must([...holders][0]));
  if (component && built) {
    const wrong = spotsOf(p).filter(
      (x) => isBuilt(x.r) && (x.r.node as PartNode).root && !holders.has(x.r),
    );
    if (wrong.length)
      throw Error(
        `大きさを受ける領域が、最も外側の組み込みの要素ではない ${component.owner} ${wrong.map((x) => x.r.id).join("・")}`,
      );
    if (holders.has(p.root) && (p.root.node as PartNode).root)
      throw Error(
        `大きさを受ける領域は、根の要素が決まる構成では書かない ${component.owner} ${p.root.id}`,
      );
    if (!bodies.size && !delegated)
      throw Error(
        `大きさを受ける領域（root）がない ${component.owner}：${[...holders].map((r) => r.id).join("・")}`,
      );
  }
  const several = (component?.variants?.length ?? 0) > 1;
  const attr = (k: string, v: string) => ` ${k}={${v}}`;
  /** 公開の処理を呼ぶ配置の入口。 */
  const content = "_content",
    /** 差し込み先へ、公開の処理を渡す配置。 */
    serving = new Set<Resolved>();
  const entrance = (r: Resolved): string => {
    const x = refOf(r);
    return x ? attr("ref", x) : "";
  };
  const refOf = (r: Resolved): string => {
    const id = r.id ?? "",
      n = r.node as PartNode;
    if (!g.reached.has(id)) return serving.has(r) ? content : "";
    const { keys, whole } = must(p.places.get(id)),
      first = n.initialFocus,
      // 最初に焦点を移す配置だけが、置き直しを見分ける。
      renewed = first && whole.length;
    return `_places.ref(${[
      JSON.stringify(id),
      ...(keys.length || first || serving.has(r)
        ? [`[${keys.map(js).join(",")}]`]
        : []),
      ...(first || serving.has(r)
        ? [first ? (first === true ? "true" : test(first)) : "false"]
        : []),
      ...(serving.has(r) ? [content] : renewed ? ["undefined"] : []),
      ...(renewed ? [`[${whole.map(js).join(",")}]`] : []),
    ].join(",")})`;
  };
  const isBarred = (r: Resolved) =>
    r.kind === "part" && !!r.target && !isBuilt(r) && g.bars(r.target.owner);
  const inside = (list: readonly Resolved[]) =>
    list
      .filter((r) => !isBarred(r))
      .map(child)
      .join("");
  /** 中に置いた送りの棒の見た目。 */
  const barsOf = (r: Resolved): string => {
    const list = (r.slots.get("children")?.nodes ?? []).filter(isBarred);
    return list.length && component
      ? `{${list
          .map((x) => {
            const t = must(x.target);
            return `...${need(web, "appear")}(${JSON.stringify(t.owner)},${JSON.stringify(t.variant)},look.part(${JSON.stringify((x.node as PartNode).part)})).style`;
          })
          .join(",")}}`
      : "";
  };
  /** 描くときに変わらない見た目は、一度だけ作る。 */
  const constant = (v: Value): string => {
    const found = JSON.stringify(v),
      at = fixed.indexOf(found);
    needType("@crdd/design/built-in", "Look");
    return `_look${at < 0 ? fixed.push(found) - 1 : at}`;
  };
  /** 置いた部品へ渡す指定。描くときに変わらないもの（条件で選ぶときは、その一つ一つ）は、同じ実体を渡し続ける。同じ実体には、見た目の計算を一度だけ行う。 */
  const settledLook = (r: Resolved): string =>
    r.kind === "part" ? settled(r, (r.node as PartNode).appearance) : "";
  const settled = (r: Resolved, v: PartNode["appearance"]): string => {
    if (isMarker(v) && v.$ === "choose") {
      const one = (x: unknown) =>
        settled(r, x as PartNode["appearance"]) || "undefined";
      return `(${test(v.when)}?${one(v.to)}:${one(v.other)})`;
    }
    const text = assigned(r, v);
    if (!text || !steady(v)) return text;
    const at = kept.indexOf(text);
    return `_given${at < 0 ? kept.push(text) - 1 : at}`;
  };
  const steady = (v: unknown): boolean =>
    !v ||
    typeof v !== "object" ||
    (!isMarker(v as Value) && Object.values(v).every(steady));
  /** 名前や説明として指される配置の、要素の ID。 */
  const idFor = (id: string, keys: readonly Value[]) => {
    const own = `${need(web, "idOf")}(_id,${[JSON.stringify(id), ...keys.map(js)].join(",")})`;
    // 置いた側が根へ ID を付けたときは、根を指す接続も、その ID を使う。
    return [...bodies].some((r) => r.id === id) ? `(derived?.id??${own})` : own;
  };
  const pointed = (r: Resolved) => {
    const id = r.id ?? "",
      keys = p.referred.get(id);
    return keys && idFor(id, keys);
  };
  /** 配置を名前で指す入力の値。 */
  function refers(v: Value): string {
    if (isMarker(v) && v.$ === "choose")
      return `(${test(v.when)}?${refers(v.to)}:${refers(v.other)})`;
    if (Array.isArray(v))
      return `[${v.map(refers).join(",")}].filter(Boolean).join(" ")||undefined`;
    return v === undefined
      ? "undefined"
      : idFor(String(v), must(p.referred.get(String(v))));
  }
  /** 並びのすべてを名前で指す入力の値。 */
  function every(v: Value): string {
    if (isMarker(v) && v.$ === "choose")
      return `(${test(v.when)}?${every(v.to)}:${every(v.other)})`;
    const rows = eachOf(p.root, String(v));
    return rows
      ? `${js(rows.of)}.map((${rows.as}${rows.index ? `,${rows.index}` : ""})=>${refers(v)}).join(" ")`
      : refers(v);
  }
  const eachOf = (r: Resolved, id: string): PartNode["each"] => {
    if (r.id === id) return (r.node as PartNode).each;
    for (const s of r.slots.values())
      for (const x of s.nodes) {
        const found = eachOf(x, id);
        if (found) return found;
      }
    return undefined;
  };
  /** 組み込みの要素。 */
  function primitive(r: Resolved, key: string): string {
    const n = r.node as PartNode,
      name = must(n.of).slice(1),
      tag = `_${name}`,
      look = runtimeOf(n.appearance),
      whole = bodies.has(r),
      id = pointed(r),
      // 根の属性は、すべてを受け継いで自身に書いていなくても、利用側から指定できる。
      marks = [
        ...(whole ? [rootPart] : []),
        ...(!(whole && n.part === rootPart) &&
        component?.attributes.some((a) => a.part === n.part)
          ? [n.part]
          : []),
      ];
    const laid = inside(r.slots.get("children")?.nodes ?? []),
      bars = barsOf(r);
    need("@crdd/design/built-in", `${name} as ${tag}`);
    const clothed =
      component && faces.includes(`.${classFor(component.owner, p, r)}`);
    if (clothed) need("@crdd/design/material", "Material as _Material");
    if (n.identity !== undefined && !key) key = ` key={${js(n.identity)}}`;
    return (
      `<${tag}${key}` +
      (component
        ? ` name=${JSON.stringify(classFor(component.owner, p, r))}`
        : "") +
      (several ? " variant={variant}" : "") +
      (rings.has(r) ? " ringed" : "") +
      (clothed ? " material={_Material}" : "") +
      (component && holders.has(r)
        ? whole
          ? " look={look.root()} derived={derived}"
          : " look={look.own}"
        : "") +
      (component && marks.length
        ? ` marks={{${marks.map((x) => `...look.data(${JSON.stringify(x)})`).join(",")}}}`
        : "") +
      (id ? attr("id", id) : "") +
      (bars ? attr("bars", bars) : "") +
      Object.entries(n.props ?? {})
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) =>
          attr(k, k === "owns" ? every(v) : isReference(k) ? refers(v) : js(v)),
        )
        .join("") +
      (look === undefined
        ? ""
        : attr("appearance", steady(look) ? constant(look) : js(look))) +
      entrance(r) +
      (laid
        ? `>${n.props?.reserve === undefined ? laid : `{()=><>${laid}</>}`}</${tag}>`
        : "/>")
    );
  }
  /** 置いた部品の根へ渡す、この部品での名前と結び付き。 */
  function handed(r: Resolved): string {
    if (!built && !(component && isWhole(r))) return "";
    const n = r.node as PartNode,
      id = pointed(r);
    if (component && isWhole(r))
      return holders.size ? "" : " derived={derived}";
    const own = component?.attributes.some((a) => a.part === n.part);
    const bars = barsOf(r);
    if (!own && !id && !bars) return "";
    // Variant によって描き方が違う属性は、名前に Variant を足したほうで選ぶ。
    const cls = component ? classFor(component.owner, p, r) : "",
      named = several
        ? `${JSON.stringify(`${cls} ${cls}-`)}+variant`
        : JSON.stringify(cls);
    return ` derived={${need(web, "dress")}(${own ? named : '""'}${id || bars ? `,${id ?? "undefined"}` : ""}${bars && `,${bars}`})}`;
  }
  /** 並びの項目として置いた部品。 */
  const items: string[] = [];
  const keptAs = (name: string): string => {
    const at = items.indexOf(name);
    need(web, "kept");
    return `_Item${at < 0 ? items.push(name) - 1 : at}`;
  };
  /** 並びの項目の中を書き出しているか。 */
  let repeating = false;
  /** 並びの項目の中として書き出す。 */
  const repeated = <T>(each: unknown, write: () => T): T => {
    const was = repeating;
    repeating ||= !!each;
    try {
      return write();
    } finally {
      repeating = was;
    }
  };
  /** 要素。key は繰り返しの安定キー。 */
  function element(r: Resolved, key: string): string {
    if (isBuilt(r)) return primitive(r, key);
    const n = r.node as PartNode;
    const t = must(r.target),
      own = n.identity === undefined ? "" : js(n.identity),
      // 置いた画面・UI が覚えることは、外している間も、置いた側が配置ごとに持つ。繰り返しの中は、一件ごとに自身で持つ。
      holder =
        t.id !== undefined &&
        !n.each &&
        !p.places.get(r.id ?? "")?.keys.length &&
        need(web, "PlaceScope"),
      at = key || (own && ` key={${own}}`),
      enter = holder
        ? `<${holder}${at} place=${JSON.stringify(n.part)}${own && ` own={${own}}`}>`
        : "",
      leave = holder ? `</${holder}>` : "";
    key = holder ? "" : at;
    const plain = need(g.module(t), t.owner),
      // 並びの項目と、項目の中の、中身を差し込まない部品は、変わっていなければ描き直さない。
      tag = n.each || (repeating && !r.slots.size) ? keptAs(plain) : plain,
      use = component?.uses?.find((u) => u.part === n.part),
      nested = r.slots.get("children"),
      flat = nested && !nested.asks,
      given = settledLook(r);
    // 並びで受ける中身は、一つだけでも並びにして渡す。
    const [sole, ...others] = nested?.nodes ?? [],
      list = t.inputs?.children,
      alone =
        sole?.kind === "part" &&
        !others.length &&
        !(sole.node as PartNode).when &&
        !(sole.node as PartNode).each &&
        list !== undefined &&
        isSlots(specOf(list).type);
    const inner = flat
      ? alone
        ? `{[${core(sole, ' key="0"').code}]}`
        : inside(nested.nodes)
      : "";
    return (
      enter +
      `<${tag}${key}${n.variant === undefined ? variantOf(t) : attr("variant", js(n.variant))}` +
      (component && isWhole(r)
        ? ` appearance={look.whole(${given})}`
        : component
          ? ` appearance={look.part(${JSON.stringify(n.part)}${use?.root ? ',"along"' : given ? ",undefined" : ""}${given && `,${given}`})}`
          : n.appearance === undefined
            ? ""
            : attr("appearance", js(n.appearance))) +
      Object.entries(n.props ?? {})
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => attr(k, js(v)))
        .join("") +
      [...r.slots]
        .filter(([k]) => k !== "children")
        .map(([k, s]) => attr(k, slot(s)))
        .join("") +
      handed(r) +
      entrance(r) +
      (nested && !flat
        ? `>{${slot(nested)}}</${tag}>`
        : inner
          ? `>${inner}</${tag}>`
          : "/>") +
      leave
    );
  }
  /** 部品の配置が、その場で決めた見た目の値。型は、置いた部品の公開入力で確かめる。 */
  function assigned(r: Resolved, v: PartNode["appearance"]): string {
    if (!component || v === undefined) return "";
    const t = must(r.target);
    return `(${js(v)}) satisfies ${needType(web, "Appearance")}<${JSON.stringify(t.owner)},${JSON.stringify(t.variant)}>|undefined`;
  }
  function variantOf(t: Target): string {
    if (t.variants.length < 2) return "";
    return Object.entries(
      g.selects(t.owner)?.[t.variant] ?? { variant: t.variant },
    )
      .map(([k, v]) => attr(k, JSON.stringify(v)))
      .join("");
  }
  /** 差し込む中身。要求のある差し込み先では、使うものだけを名前で受け取る。 */
  const slot = (s: Slot): string => {
    const { asks, reads, serves, count, nodes, items } = s,
      [only] = nodes;
    if (items) return exact(s, `[${items.map(item).join(",")}]`);
    if (serves && only) serving.add(only);
    const made =
      count !== undefined && count > 1 && only?.kind !== "slot"
        ? `[${nodes.map((n) => whole(n, "null")).join(",")}]`
        : value(nodes);
    if (!asks) return made;
    const taken = [...reads, ...(serves ? [`ref:${content}`] : [])];
    return `(${taken.length ? `{${taken.join(",")}}` : ""})=>${made}`;
  };
  /** 並びの差し込み先の、要素一つ。並びと条件は、要素を作る前に決める。 */
  const item = (s: Slot): string => {
    const [r] = s.nodes,
      n = must(r).node as { when?: Test; each?: PartNode["each"] },
      { when, each: rows } = n;
    if (!when && !rows) return slot(s);
    if (s.serves && r) serving.add(r);
    const taken = [...s.reads, ...(s.serves ? [`ref:${content}`] : [])],
      key = rows && !s.asks ? ` key={${js(rows.key)}}` : "",
      made =
        (s.asks ? `(${taken.length ? `{${taken.join(",")}}` : ""})=>` : "") +
        repeated(rows, () => core(must(r), key).code),
      picked = (x: string) => (when ? `(${test(when)}?${x}:[])` : x);
    if (!rows) return `...${picked(`[${made}]`)}`;
    const args = `(${rows.as}${rows.index ? `,${rows.index}` : ""})`;
    return outside(n)
      ? `...${picked(`${js(rows.of)}.map(${args}=>${made})`)}`
      : `...${js(rows.of)}.flatMap(${args}=>${picked(`[${made}]`)})`;
  };
  /** 文字の式。続きの文字は、値のない部分が文字にならないように、つなげずに並べる。 */
  const lettered = (v: Value) =>
    isMarker(v) && v.$ === "concat"
      ? { text: false, code: `<>${written(v)}</>` }
      : { text: true, code: js(v) };
  /** 中身だけの式。text は文字の式、それ以外は要素。 */
  function core(r: Resolved, key = ""): { text: boolean; code: string } {
    const n = r.node;
    if ("again" in n)
      return { text: true, code: `_again_${n.again}(${js(n.of)})` };
    if (r.kind === "text")
      return "newline" in n
        ? { text: false, code: `<br${key}/>` }
        : lettered((n as { value: Value }).value);
    if (r.kind === "group")
      return {
        text: false,
        code: key
          ? `<${need("react", "Fragment")}${key}>${inside(must(r.slots.get("children")).nodes)}</Fragment>`
          : `<>${inside(must(r.slots.get("children")).nodes)}</>`,
      };
    if (r.kind === "slot") {
      const { slot: into, props = {} } = n as SlotNode,
        s = must(r.into),
        entered = Object.keys(callable(s)).length ? refOf(r) : "",
        list = [
          ...Object.keys(passed(s))
            .filter((k) => props[k] !== undefined)
            .map((k) => `${k}:${js(props[k])}`),
          ...(entered ? [`ref:${entered}`] : []),
        ];
      return {
        text: true,
        code: demands(s)
          ? into.includes(".")
            ? `${bound({ $: "bind", path: into })}?.({${list.join(",")}})`
            : `${into}${p.filled.has(n) ? "!" : s.type.endsWith("?") ? "?." : ""}({${list.join(",")}})`
          : into.includes(".")
            ? bound({ $: "bind", path: into })
            : `${into}${p.filled.has(n) ? "!" : ""}`,
      };
    }
    return { text: false, code: element(r, key) };
  }
  /** 出入りを動かす配置か。置いた場所の指定（画面では appearance）か、部品・利用の Token の実効値が、動かす属性を持つ。 */
  const moves = (r: Resolved): boolean => {
    if (r.kind !== "part" || !r.target) return false;
    const n = r.node as PartNode,
      { owner, variant } = r.target;
    const given = (n.appearance as { [motionPart]?: { Target?: unknown } })?.[
      motionPart
    ]?.Target;
    return (
      (given !== undefined && given !== "None") ||
      (component?.variants ?? (component ? ["Primary"] : [])).some((v) =>
        g.moves(must(component).owner, v, n.part),
      ) ||
      g.moves(owner, variant)
    );
  };
  /** 繰り返しと条件を含む式。 */
  function whole(r: Resolved, other: string): string {
    const n = r.node as { when?: Test; each?: PartNode["each"] },
      before = outside(n),
      made = (key = "") => {
        const c = core(r, key);
        if (!n.when || before) return c.code;
        const code = `(${test(n.when)}?${c.code}:${other})`;
        return !n.each && moves(r)
          ? `<${need(web, "Presence")}>{${code}}</Presence>`
          : code;
      };
    if (!n.each) return made();
    if (r.kind === "text")
      throw Error(`構成が不正\n${name}：文字だけの繰り返しは group で囲む`);
    const list = listed(n.each),
      lined = (of: string) =>
        `${of}.map((${must(n.each).as}${n.each?.index ? `,${n.each.index}` : ""})=>${item})`,
      item = repeated(n.each, () => made(` key={${js(must(n.each).key)}}`)),
      again = `_again_${n.each.as}`,
      // 中身を、項目の中の並びへもう一度使う繰り返しは、名前を付けた関数にする。
      rows = item.includes(`${again}(`)
        ? `(function ${again}(_list:typeof ${js(n.each.of)}):${needType("react", "ReactNode")}{return ${lined("_list")}})(${list})`
        : lined(list);
    return before ? `(${test(must(n.when))}?${rows}:${other})` : rows;
  }
  function child(r: Resolved): string {
    const n = r.node as { when?: Test; each?: unknown },
      c = n.when || n.each ? undefined : core(r);
    return c && !c.text ? c.code : `{${c ? c.code : whole(r, "null")}}`;
  }
  /** 差し込む中身の値。どの中身も条件で消えるときは undefined（差し込み先が領域ごと省ける）。 */
  function value(list: readonly Resolved[]): string {
    const [one] = list;
    if (!one) return "undefined";
    if (list.length === 1) return whole(one, "undefined");
    const whens = list.map((r) =>
        (r.node as { each?: unknown }).each
          ? undefined
          : (r.node as { when?: Test }).when,
      ),
      all = `<>${inside(list)}</>`;
    return whens.every((w) => w !== undefined)
      ? `(${whens.map((w) => test(must(w))).join("||")}?${all}:undefined)`
      : all;
  }
  const body = child(p.root).replace(/^\{(.*)\}$/s, "$1");
  // UI と画面は、位置・比率と領域の名前を、置いた実体ごとに分ける。
  const view = component ? name : `${name}Body`,
    // UI が外観を適用する範囲の、ブランド・テーマ・狭い幅。
    laid = Object.keys(p.also).length
      ? `<${need(web, "DesignRoot")} size="Viewport"${Object.entries(p.also)
          .map(([k, v]) => attr(k, js(v)))
          .join("")}>${body.startsWith("<") ? body : `{${body}}`}</DesignRoot>`
      : body;
  const names = Object.keys(inputs),
    /** 描画の外に一度だけ置く宣言。 */
    shared: string[] = [],
    lines: string[] = [];
  if (component) {
    const o = JSON.stringify(component.owner),
      v = several
        ? "variant"
        : JSON.stringify(component.variants?.[0] ?? "Primary");
    lines.push(` const look=${need(web, "appear")}(${o},${v},appearance)`);
  }
  function typeOf(t: TypeName): string {
    return ts(t) + (t.endsWith("?") ? "|undefined" : "");
  }
  function signature(
    args: readonly TypeName[] = [],
    returns?: TypeName,
    first?: string,
  ): string {
    return `(${[
      ...(first ? [first] : []),
      ...args.map((a, i) => {
        // 後ろに省けない引数があると、途中の引数は省けない。値がないことは型で示す。
        const name = `value${i || ""}`;
        return args.slice(i).every((x) => x.endsWith("?"))
          ? field(name, a)
          : `${name}:${typeOf(a)}`;
      }),
    ].join(",")})=>${returns === undefined ? "void" : typeOf(returns)}`;
  }
  const isKind = (
      k: string,
      kind: RegExp,
      from: Readonly<Record<string, TypeName | InputSpec>>,
    ) => kind.test(specOf(must(from[k])).type),
    readable: Readonly<Record<string, TypeName | InputSpec>> = {
      // 選ばれている Variant。Variant が一つの部品には、見分ける値がない。
      ...(several
        ? { variant: { type: "text", of: must(component?.variants) } }
        : {}),
      ...inputs,
      ...Object.fromEntries(
        Object.entries(conditions).map(([k, on]) => [k, placeConditions[on]]),
      ),
      ...states,
    },
    // 通知と差し込む内容は、算出値へ渡さない。並びの差し込みは、数と順序を数えられるように渡す。
    // 値を返す通知（置いた側への問い合わせ）は、算出値からも読める。
    asked = (k: string) =>
      isKind(k, /^event\??$/, readable) &&
      specOf(must(readable[k])).returns !== undefined,
    scoped = Object.keys(readable).filter(
      (k) => asked(k) || !isKind(k, /^(?:event|slot)\??$/, readable),
    ),
    /** 算出値と処理が読む、自身の属性。 */
    measured = component ? [...stylesReadBy(component)].sort() : [],
    notices = Object.keys(readable).filter(
      (k) => isKind(k, /^event\??$/, readable) && !asked(k),
    ),
    { asking } = subject,
    rules = [
      ...(acting ? ["getters as _getters", "methods as _methods"] : []),
      ...(asking
        ? [
            ...(asking.waits ? ["agreements as _agreements"] : []),
            ...(asking.guard && (!asking.guard.when || asking.guard.args)
              ? ["guard as _guard"]
              : []),
            ...(asking.through ? ["through as _through"] : []),
          ]
        : []),
      ...(Object.values(states).some((s) => s.initial)
        ? ["initials as _initials"]
        : []),
    ];
  if (p.referred.size) lines.push(` const _id=${need("react", "useId")}()`);
  /** 自分の中で開いた対話を、外の対話と見分ける。 */
  const scoping = Object.values(conditions).includes("ModalBlocked");
  if (scoping) {
    need(web, "ModalScope");
    lines.push(` const _modal=${need(web, "useModalScope")}()`);
  }
  for (const [k, on] of Object.entries(conditions))
    lines.push(` const ${k}=${conditionRead(on, (x) => need(web, x))}`);
  if (g.reached.size || g.gathers.size)
    lines.push(
      ` const _places=${need(web, "usePlaces")}<${name}Places>(${JSON.stringify(name)},{${[
        ...g.reached,
      ]
        .map((id) => {
          const x = must(p.places.get(id));
          return `${id}:"${x.keys.length ? "Each" : x.loose ? "Sometimes" : "Always"}"`;
        })
        .join(
          ",",
        )}}${g.gathers.size ? `,${JSON.stringify(Object.fromEntries(g.gathers))}` : ""})`,
    );
  if (g.defers) lines.push(` const _later=${need(web, "useAfterUpdate")}()`);
  for (const [k, s] of Object.entries(states)) {
    const first = s.initial
      ? `${need(web, "start")}(_initials.${k},{${scoped.filter((x) => !Object.hasOwn(states, x)).join(",")}})`
      : (JSON.stringify(s.default) ?? "undefined");
    if (s.remember !== undefined)
      lines.push(
        ` const [${k},${setterOf(k)}]=${need(web, "useKeptAs")}<${typeOf(s.type)}>(()=>${first},${JSON.stringify(`${name}.${k}`)},${s.remember})`,
      );
    else
      lines.push(
        ` const [${k},${setterOf(k)}]=${need(web, "useKept")}<${typeOf(s.type)}>(()=>${first},[${(s.resets ?? []).map((x) => x.replaceAll(".", "?.")).join(",")}])`,
      );
  }
  if (acting) {
    const told2 = (k: string) => (told[k] ? typeOf(told[k]) : "unknown");
    if (asking) askLines(asking);
    lines.push(
      ` const _shown=${need(web, "useBehaved")}({getters:${asking ? "_asks.getters" : "_getters"} satisfies {${Object.keys(
        computed,
      )
        .map((k) => `${k}:(scope:${name}Scope)=>${told2(k)}`)
        .join(
          ";",
        )}},methods:${asking ? "_asks.methods" : "_methods"} satisfies {${Object.entries(
        methods,
      )
        .map(
          ([k, m]) =>
            `${k}:${signature(m.args, m.returns, `scope:${name}Methods`)}`,
        )
        .join(
          ";",
        )}}},{${[...scoped, ...(measured.length ? [`styles:look.styles(${JSON.stringify(measured)})`] : [])].join(",")}},{${[
        ...Object.keys(states).map(setterOf),
        ...notices,
        ...(g.reached.size || g.gathers.size
          ? ["children:_places.children"]
          : []),
        ...(g.gathers.size ? ["supporters:_places.supporters"] : []),
        ...(g.defers ? ["afterUpdate:_later"] : []),
        ...(asking?.waits
          ? [
              `ask:(name:string,args?:unknown)=>setRequest(${need(web, "asked")}(${JSON.stringify(asking.space)},name,args) as never)`,
            ]
          : []),
      ].join(",")}})`,
    );
    if (open)
      lines.push(
        ` ${need(web, "useOffered")}(ref,{${Object.keys(offered)
          .map((k) => `${k}:_shown.${k}`)
          .join(",")}})`,
      );
  }
  /** 確認の宣言と、実行時の共通の処理をつなぐ。描画のたびに作らないよう、部品の外へ置く。 */
  function askLines({ answers, guard, through, waits, space }: Asking): void {
    const at = JSON.stringify(space),
      scope = `scope:${name}Methods`,
      getters = ["..._getters"],
      acts = ["..._methods"];
    if (waits) {
      const list = Object.entries(answers).map(([k, keys]) => {
        const rules = keys.map(
          (x) =>
            `${x}:(${scope},args:Asked<${JSON.stringify(k)}>)=>${x === "confirm" ? "void" : "boolean"}`,
        );
        return `${JSON.stringify(k)}:{${rules.join(";")}}`;
      });
      shared.push(`const _answers=_agreements satisfies {${list.join(";")}}`);
      if (Object.values(answers).some((x) => x.includes("still")))
        getters.push(`lapsed:${need(web, "lapsing")}(${at},_answers)`);
      acts.push(
        `settle:${need(web, "settling")}(${at},_answers${guard ? `,${JSON.stringify(guard.ask)}` : ""})`,
      );
    }
    if (guard) {
      const ask = JSON.stringify(guard.ask),
        purpose = must(
          (types[`${guard.ask}Args`] as Record<string, TypeName>).purpose,
        ),
        rules = [
          ...(guard.when ? [] : [`when:(${scope})=>boolean`]),
          ...(guard.args
            ? [`args:(${scope})=>Omit<Asked<${ask}>,"turn"|"purpose">`]
            : []),
        ];
      if (rules.length)
        shared.push(`const _leave=_guard satisfies {${rules.join(";")}}`);
      acts.push(
        `unsaved:(${scope})=>${guard.when ? `!!scope.${guard.when}` : "_leave.when(scope)"}`,
        `confirmLeave:(${scope},turn:string,purpose:${typeOf(purpose)})=>scope.ask(${ask},{${guard.args ? "..._leave.args(scope)," : ""}turn,purpose})`,
      );
    }
    if (through) {
      shared.push(
        `const _passing=${need(web, "passing")}(${JSON.stringify(through.pact)},_through.purpose,_methods.${through.method})`,
      );
      acts.push(
        `${through.method}:_passing.start`,
        "decideLeave:_passing.decide",
      );
    }
    shared.push(
      `const _asks={getters:{${getters.join(",")}},methods:{${acts.join(",")}}}`,
    );
  }
  function eventType(k: string, s: InputSpec): string {
    const f = signature(s.args, s.returns);
    return s.type === "event?" ? `${k}?:(${f})|undefined` : `${k}:${f}`;
  }
  /** 公開の処理の型。 */
  function handleType(
    list: Readonly<Record<string, Contract & { sure?: boolean }>>,
  ): string {
    return `{${Object.entries(list)
      .map(([k, m]) =>
        m.sure === false
          ? `${k}?:(${signature(m.args, m.returns)})|undefined`
          : `${k}:${signature(m.args, m.returns)}`,
      )
      .join(";")}}`;
  }
  const fields = (list: Inputs) =>
    Object.entries(list)
      .map(([k, x]) => {
        const s = specOf(x);
        return `${s.note ? ` /** ${s.note} */\n` : ""} ${typedField(k, s)}`;
      })
      .join("\n");
  const props = fields(
    Object.fromEntries(
      Object.entries(inputs).filter(
        ([k, x]) =>
          !specOf(x).variants &&
          !Object.values(component?.selects ?? {}).some((s) =>
            Object.hasOwn(s, k),
          ),
      ),
    ),
  );
  /** 組にする入力。渡さないか、相手とそろえて渡すかのどちらかにする。 */
  const paired = Object.entries(inputs)
    .map(([k, x]) => {
      const { requires = [], excludes = [] } = specOf(x);
      if (!requires.length && !excludes.length) return "";
      const needed = [k, ...requires].map((n) => {
        const s = specOf(must(inputs[n])),
          type = s.type.replace(/\?$/, "");
        return typedField(n, { ...s, type }).replace(/\?:/, ":");
      });
      return `&({${k}?:undefined}|{${[...needed, ...excludes.map((n) => `${n}?:undefined`)].join(";")}})`;
    })
    .join("");
  const scopedType = (k: string) => {
    const s = specOf(must(readable[k])),
      type = s.type.replace(/\?$/, "");
    if (asked(k)) return ` ${eventType(k, s)}`;
    // 標準値のある入力は、省かれたままにならない。
    const optional = s.type.endsWith("?") && s.default === undefined;
    return s.of
      ? ` ${k}${optional ? "?" : ""}:${s.of.map((y) => JSON.stringify(y)).join("|")}${optional ? "|undefined" : ""}`
      : ` ${field(k, optional ? s.type : type)}`;
  };
  const scopeText = rules.length
    ? `/** 算出値が読む値。 */\nexport type ${name}Scope={\n${[
        ...scoped.map(scopedType),
        ...(measured.length
          ? [
              ` /** 自身の属性の値。寸法は px、塗りは #RRGGBB か None。 */\n readonly styles:${stylesType(must(component), measured)}`,
            ]
          : []),
        ...Object.entries(told).map(([k, t]) => ` readonly ${field(k, t)}`),
      ].join("\n")}\n}\n` +
      `/** 処理が受け取るもの。値に、更新関数・通知・ほかの処理・置いた部品の公開の処理を加える。 */\nexport type ${name}Methods=${scoped.includes("children") ? `Omit<${name}Scope,"children">` : `${name}Scope`}&{\n${[
        ...Object.entries(states).map(
          ([k, s]) =>
            ` ${setterOf(k)}:${needType("react", "Dispatch")}<${needType("react", "SetStateAction")}<${typeOf(s.type)}>>`,
        ),
        ...notices.map((k) => ` ${eventType(k, specOf(must(readable[k])))}`),
        ...Object.entries(methods).map(
          ([k, m]) => ` ${k}:${signature(m.args, m.returns)}`,
        ),
        ` /** 置いた部品の公開の処理。 */\n children:${name}Places`,
        ...(p.supporters.size
          ? [
              ` /** 契約に対応する配置のうち、いま表示しているもの。置いた順に並び、place は配置を見分ける名前。 */\n supporters:{${[
                ...p.supporters,
              ]
                .map(
                  ([k, x]) =>
                    `readonly ${k}:readonly {readonly place:string;readonly methods:${handleType(x.pact.methods ?? {})}}[]`,
                )
                .join(";")}}`,
            ]
          : []),
        " /** 表示が確定した後に、一度だけ行う。その前に外れたら行わない。 */\n afterUpdate:(run:()=>void)=>void",
        ...(asking?.waits
          ? [
              " /** 確認を出す。答えの後に行うことは、その Message の confirm に書く。 */\n ask:<K extends keyof AskedArgs>(name:K,...args:undefined extends AskedArgs[K]?[]:[args:AskedArgs[K]])=>void",
            ]
          : []),
      ].join("\n")}\n}\n`
    : "";
  /** 確認の名前ごとの引数。 */
  const askedText = asking?.waits
    ? `/** 確認の名前と、出すときの引数。 */\ntype AskedArgs={${[
        ...Object.keys(asking.answers),
        ...(asking.guard ? [asking.guard.ask] : []),
      ]
        .map(
          (k) =>
            `${k}:${Object.hasOwn(types, `${k}Args`) ? `${k}Args` : "undefined"}`,
        )
        .join(
          ";",
        )}}\nexport type Asked<K extends keyof AskedArgs>=AskedArgs[K]\n`
    : "";
  const placesText =
    rules.length || g.reached.size
      ? `/** 置いた部品の公開の処理。条件・差し込み先により置かれないことがある配置は undefined を含む。 */\nexport type ${name}Places={\n${[
          ...p.places,
        ]
          .map(
            ([id, x]) =>
              ` readonly ${id}:${x.keys.length ? `(${x.keys.map((_, i) => `key${i || ""}:string|number`).join(",")})=>` : ""}${handleType(x.methods)}${x.keys.length || x.loose ? "|undefined" : ""}`,
          )
          .join("\n")}\n}\n`
      : "";
  const handleText = open
      ? `/** 置いた側から呼べる処理。 */\nexport type ${name}Handle=${handleType(offered)}\n`
      : "",
    ownProps = [
      ...(open
        ? [`ref?:${needType("react", "Ref")}<${name}Handle>|undefined`]
        : []),
      ...(component ? [`derived?:${needType(web, "Derived")}|undefined`] : []),
    ];
  /** 一部の Variant だけが受ける入力。 */
  const narrowed = Object.entries(component?.inputs ?? {})
      .map(([k, x]) => [k, specOf(x)] as const)
      .filter(([, s]) => s.variants),
    camel = (x: string) => x.slice(0, 1).toLowerCase() + x.slice(1);
  /** Variant を選ぶ入力。省くと、Variant の名前を variant で受ける。 */
  const chosen = component?.selects,
    variantsOf = component?.variants ?? [],
    standard = component?.standard ?? variantsOf[0],
    keysOf = [
      ...new Set(Object.values(chosen ?? {}).flatMap((x) => Object.keys(x))),
    ],
    extra = keysOf.filter((k) => !Object.hasOwn(inputs, k)),
    styled = !component
      ? ""
      : several && (chosen || narrowed.length)
        ? `(${variantsOf
            .map((v) => {
              const mine = chosen?.[v] ?? {},
                used = (k: string) =>
                  variantsOf.flatMap((o) => chosen?.[o]?.[k] ?? []);
              return `{appearance?:${needType(web, "Appearance")}<${JSON.stringify(component.owner)},${JSON.stringify(v)}>|undefined;${keysOf
                .map((k) => {
                  const own = mine[k];
                  if (own !== undefined) return `${k}:${JSON.stringify(own)}`;
                  const rest = (
                    Object.hasOwn(inputs, k)
                      ? (specOf(must(inputs[k])).of ?? [])
                      : []
                  ).filter((x) => !used(k).includes(x));
                  // ほかの Variant を選ぶ値が Variant の名前なら、標準の Variant も自分の名前で選べる。
                  const named = variantsOf.every(
                    (o) => (chosen?.[o]?.[k] ?? camel(o)) === camel(o),
                  );
                  return `${k}?:${[...rest.map((x) => JSON.stringify(x)), ...(named && extra.includes(k) && !Object.keys(mine).length ? [JSON.stringify(camel(v))] : []), "undefined"].join("|")}`;
                })
                .concat(
                  chosen
                    ? []
                    : [
                        `variant${v === standard ? "?" : ""}:${JSON.stringify(v)}${v === standard ? "|undefined" : ""}`,
                      ],
                  narrowed.map(([k, s]) =>
                    s.variants?.includes(v)
                      ? typedField(k, s)
                      : `${k}?:undefined`,
                  ),
                )
                .join(";")}}`;
            })
            .join("|")})&`
        : several
          ? `${needType(web, "Styled")}<${JSON.stringify(component.owner)},${JSON.stringify(standard)}>&`
          : `{appearance?:${needType(web, "Appearance")}<${JSON.stringify(component.owner)}>|undefined}&`;
  if (several && chosen) {
    const rank = [...variantsOf].sort(
        (a, b) =>
          Object.keys(chosen[b] ?? {}).length -
          Object.keys(chosen[a] ?? {}).length,
      ),
      last = must(rank.at(-1));
    lines.unshift(
      ` const variant=${rank
        .slice(0, -1)
        .map(
          (v) =>
            `${Object.entries(must(chosen[v]))
              .map(
                ([k, x]) =>
                  `${extra.includes(k) ? `_select_${k}` : k}===${JSON.stringify(x)}`,
              )
              .join("&&")}?${JSON.stringify(v)}:`,
        )
        .join("")}${JSON.stringify(last)}`,
    );
  }
  const taken = [
    ...(component ? ["appearance"] : []),
    ...(several && !chosen
      ? [`variant=${JSON.stringify(standard)}`]
      : extra.map((k) => `${k}:_select_${k}`)),
    ...names.map((k) => {
      const { default: d, type } = specOf(must(inputs[k]));
      if (isStr(d)) {
        // 文言の既定値は、値がないときだけ、いまのロケールの文へ解く。
        const own = speaks(shapeOf(type), (n) => types[n])
          ? meaning(d)
          : `_say(${meaning(d)})`;
        if (own.startsWith("_say")) need(web, "useSay");
        lines.unshift(` const ${k}=_given_${k}===undefined?${own}:_given_${k}`);
        return `${k}:_given_${k}`;
      }
      return d === undefined ? k : `${k}=${JSON.stringify(d)}`;
    }),
    ...(open ? ["ref"] : []),
    ...(component ? ["derived"] : []),
  ];
  const typesText = Object.entries(types)
    .map(([k, t]) => `export type ${k}=${typeText(t)}\n`)
    .join("");
  const received = `${name}Props${ownProps.length ? `&{${ownProps.join(";")}}` : ""}`,
    wrapped = component
      ? ""
      : `export function ${name}(_props:${received}){\n return <${need(web, "RememberScope")}><${view} {..._props}/></RememberScope>\n}\n`;
  if (imports.get(web)?.has("useSay")) {
    const { brand, locale } = p.also;
    lines.unshift(
      ` const _say=useSay(${
        brand === undefined
          ? ""
          : `{brand:${js(brand)}${locale === undefined ? "" : `,locale:${js(locale)}`}}`
      })`,
    );
  }
  // 定義の名前が、生成するコードの名前を隠さないこと。
  const mine = new Set([
      ...words,
      ...[...imports.values()].flatMap((w) => [...w]),
      ...(component ? ["appearance", "look", "derived"] : []),
      ...(several ? ["variant"] : []),
    ]),
    clash = [...p.names].filter((k) => mine.has(k)),
    // 別の所から同じ名前を取り込むことと、生成する描画・公開する計算の名前と重なることを調べる。
    brought = [
      ...[...imports.values()].flatMap((w) => [...w]),
      ...new Set([name, view]),
      ...g.exposes,
    ],
    twice = brought.filter((k, i) => brought.indexOf(k) !== i),
    outer = new Set([
      ...[...imports.values()].flatMap((w) => [...w]),
      ...[...typed.values()].flatMap((w) => [...w]),
      name,
      `${name}Props`,
      `${name}Scope`,
      `${name}Methods`,
      `${name}Places`,
      `${name}Handle`,
      view,
    ]),
    doubled = Object.keys(types).filter((k) => outer.has(k));
  if (clash.length || doubled.length || twice.length)
    throw Error(
      `構成が不正\n${name}：生成するコードが使う名前は付けられない ${[...new Set([...clash, ...doubled, ...twice])].join("・")}`,
    );
  return (
    "// 生成物。design-system-builder が構成の定義から作る。手で変更しない。\n" +
    [...typed]
      .map(([from, w]) => `import type {${[...w].join(",")}} from '${from}'\n`)
      .join("") +
    [...imports]
      .map(([from, w]) => `import {${[...w].join(",")}} from '${from}'\n`)
      .join("") +
    (acting || Object.values(states).some((s) => s.initial)
      ? `import {${rules.join(",")}} from '${g.rules}'\n`
      : "") +
    (g.exposes.length
      ? `export {${g.exposes.join(",")}} from '${g.rules}'\n`
      : "") +
    typesText +
    fixed.map((x, i) => `const _look${i}:Look=${x}\n`).join("") +
    kept.map((x, i) => `const _given${i}=${x}\n`).join("") +
    `export type ${name}Props=${styled}{\n${props}\n}${paired}\n` +
    handleText +
    placesText +
    scopeText +
    askedText +
    shared.map((x) => `${x}\n`).join("") +
    `${component ? "export " : ""}function ${view}({${taken.join(",")}}:${received}){\n` +
    [...lines, ...items.map((x, i) => ` const _Item${i}=kept(${x})`)].join(
      "\n",
    ) +
    `\n return ${scoping ? `<ModalScope value={_modal.scope}>${laid.startsWith("<") ? laid : `{${laid}}`}</ModalScope>` : laid.startsWith("<") ? laid : `<>{${laid}}</>`}\n}\n` +
    wrapped
  );
}
