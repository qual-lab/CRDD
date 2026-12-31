/**
 * 定義の関数を、実行せずに読む。
 *
 * @responsibility 構文木をたどり、決まる値は計算し、決まらない条件では枝を分ける。利用者の処理そのものは実行しない。読めない書き方は、理由を付けた決まらない値にする。
 * @trace ARCH-000003
 */
import type { Node } from "../build/rules.ts";
import { isStr, str } from "../contracts/strings.ts";
import {
  Around,
  branches,
  type Change,
  Choice,
  itemized,
  denied,
  derived,
  Fn,
  identical,
  itemOf,
  joined,
  Lent,
  lent,
  matched,
  newAct,
  oneOf,
  placed,
  type Row,
  type Run,
  rowsOf,
  Scope,
  same,
  sourcesOf,
  Spread,
  TooMany,
  textOf,
  Unknown,
  type V,
} from "./value.ts";

let made = 0;
/** 名前の範囲。 */
export class Names extends Around {
  /** 作った順。 */
  readonly born = ++made;
  readonly own = new Map<string, V>();
  readonly outer: Names | undefined;
  readonly find: ((name: string) => V) | undefined;
  constructor(outer?: Names, find?: (name: string) => V) {
    super();
    this.outer = outer;
    this.find = find;
  }
  read(name: string): V {
    if (this.own.has(name)) return this.own.get(name);
    return this.outer ? this.outer.read(name) : this.find?.(name);
  }
  write(name: string, v: V, run: Run): void {
    // モジュールの値は、どの操作からも同じ「決まらない値」のまま読む。操作の順で変えない。
    if (!this.outer) return;
    if (!this.own.has(name)) {
      this.outer.write(name, v, run);
      return;
    }
    // 使い回している処理が抱える名前。
    if (lent.out.has(this)) throw new Lent();
    const was = this.own.get(name),
      { trial } = run;
    if (trial && this.born <= trial.since)
      trial.changes.push({
        undo: () => this.own.set(name, was),
        lose: (r) =>
          this.write(
            name,
            // 書き換わるたびに、別の決まらない値になる。
            new Unknown(`${name}~${++r.lost}`, {
              label: `${name}（渡した処理が書き換え得る値）`,
              from: sourcesOf(was),
            }),
            r,
          ),
      });
    this.own.set(name, v);
  }
}
type End =
  | { kind: "return" | "break" | "continue"; value?: V; label?: string }
  | undefined;
/** 処理が投げた誤り。それまでに起きたことは残る。 */
export class Thrown extends Error {}
/** 続きを読めずに打ち切った枝。誤りではないので、`catch` と `finally` を通さない。 */
export class Cut extends Thrown {}
/** 呼んだ処理の中の、答えを待つ所。呼んだ側の続きは止めない。 */
class Later extends Cut {}
/** 値がないために続けられない枝。その組み合わせは起きないものとして外す。 */
export class Impossible extends Thrown {}
const list = (x: unknown) => (x ?? []) as readonly Node[];
const node = (x: unknown) => x as Node;
/** 項目を持つ値か。説明の文では、中身を書き並べない。 */
const open = (v: V): boolean =>
  !!v &&
  typeof v === "object" &&
  !(v instanceof Unknown || v instanceof Choice || isStr(v as never));
/** 決まらない値の処理の呼び出し。 */
const asked = (of: Unknown, name: string, args: readonly V[]): Unknown => {
  const words = (label: boolean) =>
    args
      .map((x) =>
        x instanceof Fn || (label && open(x)) ? "…" : textOf(x, label),
      )
      .join(",");
  return new Unknown(`${of.key}.${name}(${words(false)})`, {
    label: `${of.label}.${name}(${words(true)})`,
    from: [...of.from, ...args.flatMap((x) => [...sourcesOf(x)])],
    noted: of.noted && name === "has",
    // 絞り込みと並べ替えは、項目の形を変えない。
    ...(/^(?:filter|slice|sort|toSorted|toReversed|reverse|concat)$/.test(name)
      ? { item: of.item }
      : {}),
  });
};
/** 続きを読めない所で打ち切る。値を求めるときは、その値を決まらないものにする。 */
function cut(run: Run, reason: string): never {
  run.unread(reason);
  throw new Cut(reason);
}
/** 使い回している値を書き換える処理に当たれば、使い回さずに求め直す。 */
const kept = (of: V): void => {
  if (of && typeof of === "object" && lent.out.has(of)) throw new Lent();
};
/** 並び・組・集まりの中身が替わる前に、戻し方を覚える。使い回している値なら、書き換えずに求め直す。試しに読む間に作ったものは、外から見えないので覚えない。 */
function keep(of: object, run: Run, name?: string): void {
  if (of instanceof RegExp && name === "lastIndex") lent.placed.set(of, run);
  else kept(of);
  if (!run.trial || run.trial.own.has(of)) return;
  const was = (
      of instanceof Set || of instanceof Map ? [...of] : Object.entries(of)
    ) as [string, V][],
    undo = () => {
      if (of instanceof Set || of instanceof Map) {
        of.clear();
        for (const x of was) of instanceof Map ? of.set(...x) : of.add(x);
        return;
      }
      if (Array.isArray(of)) of.length = 0;
      for (const k of Object.keys(of)) delete (of as Record<string, V>)[k];
      Object.assign(of, Object.fromEntries(was));
    };
  // どの項目が、いくつ替わるかは推し量らない。
  run.trial.changes.push({
    undo,
    lose: (r) =>
      cut(
        r,
        "渡した処理が外の並びや組を書き換えるため、その後の続きを確かめられない",
      ),
  });
}
/** 試しに読む間に作った入れ物を覚える。 */
const fresh = <T extends V>(v: T, run: Run): T => {
  if (v && typeof v === "object") run.trial?.own.add(v);
  return v;
};
/** 渡された処理が、呼ばれたときに何かを起こすか。値を選ぶだけの処理は、呼ばれなくても結果を変えない。試しに読むだけで、書き換えた値は元へ戻す。 */
function acts(
  f: Fn,
  args: readonly V[],
  run: Run,
): { does: boolean; changes: readonly Change[]; whole: boolean } {
  const { act } = run,
    since = made,
    all: Change[] = [];
  // 値を求める間は、外の値を書き換えない処理を試さなくてよい。
  if (!act && !f.writes?.()) return { does: false, changes: all, whole: true };
  let whole = true;
  try {
    const does = branches(
      (r) => {
        const changes: Change[] = [];
        r.trial = { since, changes, own: new WeakSet() };
        r.depth = run.depth;
        try {
          f.call(args, r);
        } catch (e) {
          if (!(e instanceof Thrown)) throw e;
          if (e instanceof Cut) whole &&= e instanceof Later;
          else if (!(e instanceof Impossible))
            run.doubt("渡した処理が誤りを投げたときの続きは追っていない");
        } finally {
          for (const x of [...changes].reverse()) x.undo();
          all.push(...changes);
        }
        return r.act;
      },
      64,
      () => newAct(act?.pending),
    ).some(
      ({ value: a }) =>
        act &&
        a &&
        (a.later.length ||
          a.doubts.size ||
          a.effects.some((x) => x.kind !== "via") ||
          [...a.pending].some(([k, v]) => act.pending.get(k) !== v)),
    );
    return { does, changes: all, whole };
  } catch (e) {
    if (e instanceof TooMany) return { does: true, changes: all, whole: false };
    throw e;
  }
}
/** 中を読めない処理へ渡した処理。いつ・何度呼ばれるかは分からない。 */
function handed(to: string, args: readonly V[], run: Run, given: readonly V[]) {
  for (const f of args) {
    if (!(f instanceof Fn)) continue;
    const { does, changes, whole } = acts(f, given, run);
    // 最後まで試せない処理は、何を書き換えるかも分からない。
    if (!whole) cut(run, `${to} へ渡した処理を、終わりまで追えない`);
    if (does) run.doubt(`${to} へ渡した処理が、いつ呼ばれるかを確かめられない`);
    // 呼ばれたかが分からないので、書き換わり得る値は決まらない。
    for (const x of changes) x.lose(run);
  }
}
/** 数の決まらない並びに、一件以上あるか。 */
const filled = (of: Unknown): Unknown =>
  new Unknown(`${of.count ?? of.key}[]!=null`, {
    label: `${of.label} が一件以上ある`,
    from: of.from,
  });
/** 数の決まらない並びに、二件目以降のその項目があるか。 */
const more = (of: Unknown, at: string): Unknown =>
  new Unknown(`${of.count ?? of.key}[${at}]!=null`, {
    label: `${of.label} の ${Number(at) + 1} 件目がある`,
    from: of.from,
  });
/** 項目ごとに作り直した並びの、代表の項目。項目によって違う所は決まらない。 */
function mapped(of: Unknown, f: Fn, run: Run): V {
  const { does, changes, whole } = acts(f, [oneOf(of), 0], run);
  if (!whole) cut(run, `${of.label} の一件ごとの処理を、終わりまで追えない`);
  if (does || changes.length)
    return run.decide(filled(of)) ? f.call([oneOf(of), 0], run) : undefined;
  const other = (from: Iterable<string>) =>
    new Unknown(`${of.key}.map(…)[]`, { label: `${of.label} の一件`, from });
  try {
    const list = branches((r) => {
      try {
        return r.settle(f.call([oneOf(of), 0], r));
      } catch (e) {
        if (e instanceof Thrown) return e;
        throw e;
      }
    }, 64).filter((x) => !(x.value instanceof Thrown));
    return joined(
      list.map((x) => x.value),
      () =>
        other([
          ...of.from,
          ...list.flatMap((x) => [
            ...sourcesOf(x.value),
            ...x.asked.flatMap((y) => [...y.of.from]),
          ]),
        ]),
    );
  } catch (e) {
    if (e instanceof TooMany) return other(of.from);
    throw e;
  }
}
/** 引数を渡して呼ぶ。 */
export function invoke(f: V, args: readonly V[], run: Run): V {
  run.step();
  const x = run.settle(f);
  if (x instanceof Fn) return x.call(args, run);
  if (x instanceof Unknown) {
    handed(x.label, args, run, []);
    return derived(
      `${x.key}(${args.map((a) => textOf(a)).join(",")})`,
      `${x.label}(…)`,
      x,
      ...args,
    );
  }
  throw new Impossible(`呼べない値 ${textOf(x)}`);
}
/** 値の項目を読む。 */
export function member(of: V, name: string, run: Run): V {
  const x = run.settle(of);
  if (x instanceof Unknown) {
    // 代表の項目があるのは、一件以上あるときだけ。
    if (x.item !== undefined && /^\d+$/.test(name))
      return run.decide(filled(x)) &&
        (name === "0" || run.decide(more(x, name)))
        ? x.item
        : undefined;
    return itemOf(x, name);
  }
  if (x === undefined || x === null)
    throw new Impossible(`値がない所の ${name}`);
  if (x instanceof Scope) return x.read(name, run);
  if (x instanceof Fn) {
    if (x.items && Object.hasOwn(x.items, name)) return x.items[name];
    if (name === "call")
      return new Fn(
        x.name,
        (args, inner) => x.call(args.slice(1), inner),
        undefined,
        undefined,
        [x],
      );
    if (name === "apply")
      return new Fn(
        x.name,
        (args, inner) => {
          const given = inner.settle(args[1]);
          return x.call(
            Array.isArray(given) ? given : given === undefined ? [] : [given],
            inner,
          );
        },
        undefined,
        undefined,
        [x],
      );
    if (name === "bind")
      return new Fn(
        x.name,
        ([, ...first]) =>
          new Fn(
            x.name,
            (args, inner) => x.call([...first, ...args], inner),
            undefined,
            undefined,
            [x, ...first],
          ),
      );
    return new Unknown(`${x.name}.${name}`, { label: `${x.name}.${name}` });
  }
  // 決まらない組を写した組では、書いていない名前も決まらない。
  if (!Array.isArray(x) && typeof x === "object" && !(name in x)) {
    const from = Object.keys(x).findLast((k) => k.startsWith("…"));
    if (from) return member((x as Record<string, V>)[from], name, run);
  }
  if (x instanceof RegExp && name === "lastIndex") placed(x, run);
  const native = (x as Record<string, V>)[name];
  if (typeof native !== "function") return native;
  // 組み込みの処理。渡した関数の答えは、枝ごとに決める。
  return new Fn(
    name,
    (args, inner) => {
      if (mutates.test(name) && typeof x === "object") keep(x, inner);
      if (x instanceof RegExp) placed(x, inner);
      // match と replace は、g が付いていれば初めから照合する。
      for (const a of args)
        if (a instanceof RegExp && !(a.global && name !== "matchAll"))
          placed(a, inner);
      if (typeof x === "object" && (sought.test(name) || paired.test(name))) {
        const to = inner.settle(args[0]),
          given = paired.test(name) ? itemsOf(to) : [to];
        const same = Array.isArray(x) ? identical : matched;
        for (const y of itemsOf(x)) for (const z of given) same(y, z);
      }
      if (
        !(
          Array.isArray(x) ||
          typeof x === "string" ||
          x instanceof Set ||
          x instanceof Map
        )
      ) {
        const given = args.map((a) => inner.settle(a));
        if (!given.every(settledAll)) {
          handed(name, given, inner, []);
          return derived(
            `${x instanceof RegExp ? x : textOf(x)}.${name}(${given.map((a) => textOf(a)).join(",")})`,
            `${x instanceof RegExp ? x : textOf(x, true)}.${name}(${given.map((a) => textOf(a, true)).join(",")})`,
            ...given,
          );
        }
      }
      if (x instanceof Set || x instanceof Map) {
        const at = inner.settle(args[0]),
          keys: V[] = [...x.keys()],
          plain = (v: V) => v === null || typeof v !== "object";
        if (/^(?:has|get)$/.test(name) && !(plain(at) && keys.every(plain)))
          return name === "has"
            ? found(keys, at, inner)
            : derived(
                `${textOf(x)}.get(${textOf(at)})`,
                `${textOf(at, true)} で引いた値`,
                at,
                keys,
                [...x.values()],
              );
      }
      if (
        (Array.isArray(x) || typeof x === "string") &&
        !(Array.isArray(x) && /^(?:push|unshift)$/.test(name))
      ) {
        const settled = args.map((a) => inner.settle(a));
        if (settled.some((a) => a instanceof Unknown)) {
          if (Array.isArray(x) && name === "includes")
            return found(x, settled[0], inner);
          return derived(
            `${textOf(x)}.${name}(${settled.map((a) => textOf(a)).join(",")})`,
            `${name}(${settled.map((a) => textOf(a, true)).join(",")})`,
            x,
            ...settled,
          );
        }
        if (
          Array.isArray(x) &&
          name === "join" &&
          x.some((y) => typeof y === "object")
        )
          return derived(`${textOf(x)}.join`, "つなげた文字", x);
        if (
          Array.isArray(x) &&
          name === "includes" &&
          x.some((y) => y instanceof Unknown)
        )
          return found(x, settled[0], inner);
        if (
          Array.isArray(x) &&
          /^(?:indexOf|lastIndexOf)$/.test(name) &&
          x.some((y) => y instanceof Unknown)
        )
          return derived(
            `${textOf(x)}.${name}(${textOf(settled[0])})`,
            `${textOf(settled[0], true)} の位置`,
            x,
          );
      }
      const test =
        /^(?:filter|find|findLast|findIndex|findLastIndex|some|every)$/;
      const passed = args.map((a) => {
        const f = inner.settle(a);
        if (!(f instanceof Fn)) return f;
        return (...given: V[]) => {
          const answer = f.call(given, inner);
          if (test.test(name)) return inner.yes(answer);
          if (/^(?:sort|toSorted)$/.test(name))
            return typeof answer === "number" ? answer : 0;
          return answer instanceof Object && name === "flatMap"
            ? inner.settle(answer)
            : answer;
        };
      });
      try {
        const made = (native as (...a: V[]) => V).apply(x, passed);
        return /^(?:map|filter|slice|concat|flat|flatMap|split|to(?:Sorted|Reversed|Spliced))$/.test(
          name,
        )
          ? fresh(made, inner)
          : made;
      } catch (e) {
        if (e instanceof TypeError)
          return derived(`${textOf(x)}.${name}`, name, x, ...args);
        throw e;
      }
    },
    undefined,
    undefined,
    [x],
  );
}
const found = (of: readonly V[], v: V, run: Run): V =>
  of.some((x) => run.yes(same(run.settle(x), v)));
/** 使える、副作用のない共通の名前。 */
const shared: Readonly<Record<string, V>> = {
  undefined: undefined,
  NaN: Number.NaN,
  Infinity: Number.POSITIVE_INFINITY,
  str: new Fn("str", ([id, params], run) => {
    const at = run.settle(id);
    return typeof at === "string"
      ? str(at, params as never)
      : derived(`str(${textOf(at)})`, "選んだ文言", at);
  }),
  Boolean: new Fn("Boolean", ([v], run) => {
    const x = run.settle(v);
    return x instanceof Unknown ? x : !!x;
  }),
  String: new Fn("String", ([v], run) => {
    const x = run.settle(v);
    return x instanceof Unknown || typeof x === "object"
      ? derived(`String(${textOf(x)})`, textOf(x, true), x)
      : String(x);
  }),
  Number: new Fn(
    "Number",
    ([v], run) => {
      const x = run.settle(v);
      return x instanceof Unknown
        ? derived(`Number(${x.key})`, x.label, x)
        : Number(x);
    },
    {
      ...statics("Number", Number),
      MAX_SAFE_INTEGER: Number.MAX_SAFE_INTEGER,
      MIN_SAFE_INTEGER: Number.MIN_SAFE_INTEGER,
      EPSILON: Number.EPSILON,
    },
  ),
};
/** 並び・組・計算の、共通の名前。値がすべて決まるときだけ計算する。 */
const globals: Readonly<Record<string, object>> = { Object, Math, Array, JSON };
/** 一度作った、共通の名前の中身。 */
const kinds: Record<string, V> = {};
const settledAll = (v: V): boolean =>
  !(v instanceof Unknown) &&
  !(v instanceof Fn) &&
  !(v instanceof Object && "when" in v && "other" in v) &&
  (!v ||
    typeof v !== "object" ||
    Object.values(v as Record<string, V>).every(settledAll));
export const common = (name: string): V => {
  if (Object.hasOwn(shared, name)) return shared[name];
  const of = globals[name];
  if (of && !Object.hasOwn(shared, name)) kinds[name] ??= statics(name, of);
  return of
    ? kinds[name]
    : new Unknown(name, { label: `${name}（定義の外の値）` });
};
function statics(name: string, of: object): Readonly<Record<string, V>> {
  return Object.fromEntries(
    Object.getOwnPropertyNames(of).flatMap((k) => {
      const f = (of as Record<string, unknown>)[k];
      if (name === "Math" && k === "random")
        return [
          [k, new Fn(k, () => new Unknown(k, { label: "その都度の数" }))],
        ];
      return typeof f === "function"
        ? [
            [
              k,
              new Fn(`${name}.${k}`, (args, run) => {
                const given = args.map((x) => run.settle(x));
                // 項目の名前と値の並べ替えは、値が決まらなくてもできる。
                const shape =
                  name === "Object" &&
                  /^(?:entries|keys|values|fromEntries|assign)$/.test(k);
                if (name === "Object" && k === "is")
                  identical(given[0], given[1]);
                if (name === "Object" && alters.test(k)) kept(given[0]);
                if (name === "Object" && k === "assign") {
                  const [to] = given;
                  if (given.some((x) => x instanceof Unknown))
                    cut(run, "決まらない組を写す Object.assign は読めない");
                  if (to && typeof to === "object") keep(to, run);
                }
                const known = given.every((x) =>
                  shape ? !(x instanceof Unknown) : settledAll(x),
                );
                if (known) return (f as (...a: V[]) => V)(...given);
                handed(`${name}.${k}`, given, run, []);
                return derived(
                  `${name}.${k}(${given.map((x) => textOf(x)).join(",")})`,
                  `${name}.${k}(…)`,
                  ...given,
                );
              }),
            ],
          ]
        : [[k, f]];
    }),
  );
}
/** 受ける形へ、値を割り当てる。 */
function assign(p: Node, v: V, at: Names, run: Run, fresh: boolean): void {
  switch (p.type) {
    case "Identifier":
      if (fresh) at.own.set(p.name as string, v);
      else at.write(p.name as string, v, run);
      return;
    case "AssignmentPattern": {
      const x = run.settle(v);
      assign(
        node(p.left),
        x === undefined ? evaluate(node(p.right), at, run) : x,
        at,
        run,
        fresh,
      );
      return;
    }
    case "ObjectPattern": {
      const taken = new Set<string>(),
        x = run.settle(v);
      for (const q of list(p.properties)) {
        if (q.type === "RestElement") {
          assign(
            node(q.argument),
            x instanceof Unknown
              ? x
              : Object.fromEntries(
                  Object.entries(x as object).filter(([k]) => !taken.has(k)),
                ),
            at,
            run,
            fresh,
          );
          continue;
        }
        const k = nameOf(q, at, run);
        taken.add(k);
        assign(node(q.value), member(x, k, run), at, run, fresh);
      }
      return;
    }
    case "ArrayPattern": {
      const x = run.settle(v);
      list(p.elements).forEach((q, i) => {
        if (!q) return;
        if (q.type === "RestElement")
          assign(
            node(q.argument),
            Array.isArray(x) ? x.slice(i) : x,
            at,
            run,
            fresh,
          );
        else assign(q, member(x, String(i), run), at, run, fresh);
      });
      return;
    }
    case "MemberExpression": {
      const of = evaluate(node(p.object), at, run);
      if (of && typeof of === "object" && !(of instanceof Unknown)) {
        const name = p.computed
          ? String(evaluate(node(p.property), at, run))
          : (node(p.property).name as string);
        keep(of, run, name);
        (of as Record<string, V>)[name] = v;
      }
    }
  }
}
const nameOf = (p: Node, at: Names, run: Run): string => {
  const k = node(p.key);
  return p.computed
    ? textOf(run.settle(evaluate(k, at, run))).replace(/^"|"$/g, "")
    : String(k.name ?? k.value);
};
const mutates =
  /^(?:push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin|add|set|delete|clear)$/;
/** 中の項目と同じ物かで、結果が決まる処理。 */
const sought = /^(?:includes|indexOf|lastIndexOf|add|delete|set)$/;
/** 二つの集まりの項目を、同じ物かで比べる処理。 */
const paired =
  /^(?:union|intersection|difference|symmetricDifference|isSubsetOf|isSupersetOf|isDisjointFrom)$/;
/** 同じ物かで見分ける項目。組の集まりでは鍵。 */
const itemsOf = (v: V): readonly V[] =>
  v instanceof Map || v instanceof Set
    ? [...v.keys()]
    : Array.isArray(v)
      ? v
      : [];
/** 同じ物は一つにまとまるため、どの二つも比べる。 */
const distinct = (items: readonly V[]): void => {
  const things = items.filter((v) => v && typeof v === "object");
  for (const [i, x] of things.entries())
    for (const y of things.slice(0, i)) matched(x, y);
};
/** 渡した組そのものを変える Object の処理。 */
const alters =
  /^(?:definePropert(?:y|ies)|setPrototypeOf|freeze|seal|preventExtensions)$/;
/** 並び・文字・集まりなどの、組み込みの処理の名前。 */
const builtIn = new Set(
  [
    Array.prototype,
    String.prototype,
    Number.prototype,
    Set.prototype,
    Map.prototype,
    RegExp.prototype,
    Date.prototype,
    Object,
    Math,
    JSON,
    Number,
    Array,
    Date,
  ].flatMap((x) => Object.getOwnPropertyNames(x)),
);
/** 本文と、名前で呼ぶ定義の関数に、値を書き換える書き方があるか。 */
function writes(x: unknown, at: Names): boolean {
  if (Array.isArray(x)) return x.some((y) => writes(y, at));
  if (!x || typeof x !== "object") return false;
  const n = x as Node;
  if (
    n.type === "AssignmentExpression" ||
    n.type === "UpdateExpression" ||
    (n.type === "UnaryExpression" && n.operator === "delete")
  )
    return true;
  if (n.type === "CallExpression") {
    const c = node(n.callee);
    const read = (x: Node): V =>
        x.type === "Identifier" ? at.read(x.name as string) : undefined,
      may = (f: V): boolean => f instanceof Fn && !!f.writes?.();
    // 渡した処理も、呼ばれ得る。何を渡すかが分からなければ、書き換え得るとみなす。
    if (
      list(n.arguments).some((x) =>
        x.type === "Identifier"
          ? may(read(x))
          : /^(?:Member|Conditional|Logical|Call|Sequence)Expression$/.test(
              x.type,
            ),
      )
    )
      return true;
    if (c.type === "MemberExpression") {
      const name = String(node(c.property).name);
      if (c.computed || mutates.test(name) || name === "assign") return true;
      // 組み込みの処理のほかは、何をするか分からない。
      if (!builtIn.has(name)) return true;
      const of = read(node(c.object));
      if (
        of &&
        typeof of === "object" &&
        !(of instanceof Unknown) &&
        may((of as Record<string, V>)[name])
      )
        return true;
    } else if (c.type === "Identifier") {
      if (!(at.read(c.name as string) instanceof Fn) || may(read(c)))
        return true;
    } else return true;
  }
  return Object.values(n).some((y) => writes(y, at));
}
/** 関数の中で宣言した名前。 */
function declared(x: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(x)) for (const y of x) declared(y, into);
  else if (x && typeof x === "object") {
    const n = x as Node,
      names = (p: unknown): void => {
        if (Array.isArray(p)) p.forEach(names);
        else if (p && typeof p === "object") {
          const q = p as Node;
          if (q.type === "Identifier") into.add(q.name as string);
          else if (q.type === "Property") names(q.value);
          else if (q.type === "AssignmentPattern") names(q.left);
          else if (q.type === "RestElement") names(q.argument);
          else names(q.properties ?? q.elements);
        }
      };
    if (n.type === "VariableDeclarator") names(n.id);
    if (n.params) names(n.params);
    for (const y of Object.values(n)) declared(y, into);
  }
  return into;
}
/** 関数や読み口を含まない、値だけの組・並びか。 */
const data = (v: V): boolean =>
  !v ||
  (typeof v !== "object" && typeof v !== "function") ||
  v instanceof Unknown ||
  isStr(v as never) ||
  (v instanceof Choice
    ? data(v.to) && data(v.other)
    : typeof v === "object" && itemized(v) && Object.values(v).every(data));
const confining = new WeakMap<Node, boolean>();
/** 関数の値から、答えを返すだけかを調べる。 */
const plain = new WeakMap<Fn, () => boolean>(
  // 共通の名前は、答えを返すだけ。
  Object.values(shared).flatMap((v) =>
    v instanceof Fn ? [[v, () => true]] : [],
  ),
);
/** 定義の本文の最上位の関数が、答えを返すほかに何も起こさないか。分からない書き方は、起こし得るとみなす。 */
function confined(f: Node, at: Names): boolean {
  const known = confining.get(f);
  if (known !== undefined) return known;
  // 互いに呼び合う関数は、起こし得るものとして読む。
  confining.set(f, false);
  const own = declared(f),
    local = (x: Node) =>
      x.type === "Identifier" &&
      own.has(x.name as string) &&
      !at.own.has(x.name as string),
    quiet = (x: unknown): boolean => {
      if (Array.isArray(x)) return x.every(quiet);
      if (!x || typeof x !== "object") return true;
      const n = x as Node;
      if (n.type === "AssignmentExpression" && !local(node(n.left)))
        return false;
      if (n.type === "UpdateExpression" && !local(node(n.argument)))
        return false;
      if (n.type === "UnaryExpression" && n.operator === "delete") return false;
      if (n.type === "AwaitExpression" || n.type === "YieldExpression")
        return false;
      if (n.type === "CallExpression") {
        const c = node(n.callee),
          calls = (y: Node): boolean => {
            // 中で作った関数も、呼ぶ側の計算が渡す関数も、本文はこの検査を通る。外からの関数は、読む前に断る。
            if (local(y)) return true;
            const to = y.type === "Identifier" && at.read(y.name as string);
            return to instanceof Fn && !!plain.get(to)?.();
          };
        if (c.type === "MemberExpression") {
          const called = String(node(c.property).name);
          if (
            c.computed ||
            called === "assign" ||
            mutates.test(called) ||
            !builtIn.has(called)
          )
            return false;
        } else if (!calls(c)) return false;
        if (
          list(n.arguments).some(
            (y) =>
              y.type === "Identifier" &&
              at.read(y.name as string) instanceof Fn &&
              !calls(y),
          )
        )
          return false;
      }
      return Object.values(n).every(quiet);
    },
    answer = !f.async && !f.generator && quiet(f.body) && quiet(f.params);
  confining.set(f, answer);
  return answer;
}
/** 決まらない値の組み合わせで枝が増えすぎるかの答え。関数と渡した値ごとに、一度だけ確かめる。 */
const heavy = new WeakMap<Node, Map<string, boolean>>();
/** 一つの計算の中で、分けて追う枝の数。 */
const spread = 64;
/** 答えを返すだけの計算が、追うには多すぎる枝に分かれるか。 */
function sprawls(f: Node, at: Names, args: readonly V[], run: Run): boolean {
  // 最上位の関数だけを調べる。中の関数は、外側の名前を書き換え得る。
  if (at.outer || !args.every(data) || !confined(f, at)) return false;
  let of = heavy.get(f);
  if (!of) {
    of = new Map();
    heavy.set(f, of);
  }
  const key = args.map((x) => textOf(x)).join("\n");
  let found = of.get(key);
  if (found === undefined) {
    // 調べる間に同じ計算へ戻ったら、そのまま読む。
    of.set(key, false);
    found = false;
    let cutOff = false;
    try {
      branches(
        (r) => {
          r.depth = run.depth;
          try {
            entered(f, at, "", args, r);
          } catch (e) {
            if (!(e instanceof Thrown)) throw e;
            // 一件ごとの処理の中で枝が増えすぎたときは、そこで打ち切られる。
            if (e instanceof Cut && !(e instanceof Later)) cutOff = true;
          }
        },
        spread,
        run.act && (() => newAct(run.act?.pending)),
      );
    } catch (e) {
      if (!(e instanceof TooMany)) throw e;
      // 読めない書き方で止まったときは、まとめずに、そのまま読んで理由を残す。
      found = e instanceof Spread;
    }
    found ||= cutOff;
    of.set(key, found);
  }
  return found;
}
/** 関数の値。 */
export function functionOf(f: Node, at: Names, name = "関数"): Fn {
  // 互いに呼び合う関数は、調べている間は書き換え得るものとして読む。
  let known: boolean | undefined;
  const answer = new Fn(
    name,
    reading(f, at, name),
    undefined,
    () => {
      if (known === undefined) {
        known = true;
        known = writes(f.body, at);
      }
      return known;
    },
    [at],
  );
  plain.set(answer, () => !at.outer && confined(f, at));
  return answer;
}
/** 自分を呼び直す関数が、決まらない値の入れ子（木の子の子など）を読む深さ。中身はどの段も同じ種類の値なので、これより深く
 *  読んでも行き先は増えない。 */
const nested = 2;
/** 値の名前 key が、of の中身を指すか。名前の途中まで同じだけの別の値（`node` と `nodes`）は含めない。 */
const within = (key: string, of: string): boolean =>
  key.startsWith(of) && /^[^\p{L}\p{N}_$]/u.test(key.slice(of.length));
/** 呼んでいる途中の関数ごとの、渡した決まらない値の名前。 */
const calling = new WeakMap<Node, string[]>();
const reading =
  (f: Node, at: Names, name: string) =>
  (args: readonly V[], run: Run): V => {
    const keys = args.flatMap((x) => (x instanceof Unknown ? [x.key] : [])),
      outer = calling.get(f) ?? [];
    if (keys.some((k) => outer.filter((o) => within(k, o)).length >= nested))
      return derived(`${name}(${keys.join()})`, `${name} の答え`, ...args);
    // 行き先を変えるのは答えだけなので、その中の分かれ方までは追わない。
    if (sprawls(f, at, args, run))
      return derived(
        `${name}(${args.map((x) => textOf(x)).join()})`,
        `${name} の答え`,
        ...args,
      );
    calling.set(f, [...outer, ...keys]);
    try {
      return entered(f, at, name, args, run);
    } finally {
      calling.set(f, outer);
    }
  };
const entered = (
  f: Node,
  at: Names,
  name: string,
  args: readonly V[],
  run: Run,
): V => {
  const inner = new Names(at);
  list(f.params).forEach((p, i) => {
    if (p.type === "RestElement")
      assign(node(p.argument), args.slice(i), inner, run, true);
    else assign(p, args[i], inner, run, true);
  });
  const body = node(f.body),
    read = () =>
      body.type === "BlockStatement"
        ? execute(body, inner, run)?.value
        : evaluate(body, inner, run);
  run.depth++;
  try {
    if (!f.async) return read();
    // 後で答える処理。中の誤りは、呼んだ側の続きを止めない。
    try {
      read();
    } catch (e) {
      if (!(e instanceof Thrown) || e instanceof Impossible) throw e;
      if (e instanceof Cut && !(e instanceof Later)) throw e;
    }
    return new Unknown(`${name}()`, { label: `${name} の答え` });
  } finally {
    run.depth--;
  }
};
function execute(s: Node, at: Names, run: Run): End {
  run.step();
  switch (s.type) {
    case "BlockStatement": {
      const inner = new Names(at);
      for (const x of list(s.body))
        if (x.type === "FunctionDeclaration")
          inner.own.set(node(x.id).name as string, functionOf(x, inner));
      for (const x of list(s.body)) {
        const end = execute(x, inner, run);
        if (end) return end;
      }
      return undefined;
    }
    case "VariableDeclaration":
      for (const d of list(s.declarations))
        assign(
          node(d.id),
          d.init ? evaluate(node(d.init), at, run) : undefined,
          at,
          run,
          true,
        );
      return undefined;
    case "ExpressionStatement":
      evaluate(node(s.expression), at, run);
      return undefined;
    case "ReturnStatement":
      return {
        kind: "return",
        value: s.argument ? evaluate(node(s.argument), at, run) : undefined,
      };
    case "IfStatement":
      return run.yes(evaluate(node(s.test), at, run))
        ? execute(node(s.consequent), at, run)
        : s.alternate
          ? execute(node(s.alternate), at, run)
          : undefined;
    case "SwitchStatement": {
      const of = run.settle(evaluate(node(s.discriminant), at, run)),
        cases = list(s.cases),
        inner = new Names(at);
      let from = cases.findIndex(
        (c) =>
          c.test &&
          run.yes(same(of, run.settle(evaluate(node(c.test), at, run)))),
      );
      if (from < 0) from = cases.findIndex((c) => !c.test);
      if (from < 0) return undefined;
      for (const c of cases.slice(from))
        for (const x of list(c.consequent)) {
          const end = execute(x, inner, run);
          if (end) return end.kind === "break" && !end.label ? undefined : end;
        }
      return undefined;
    }
    case "LabeledStatement": {
      const end = execute(node(s.body), at, run);
      if (!end?.label || end.label !== node(s.label).name) return end;
      if (end.kind === "continue")
        run.unread("外側の繰り返しへ続ける書き方（continue と名前）は読めない");
      return undefined;
    }
    case "ForInStatement":
    case "ForOfStatement": {
      const from = run.settle(evaluate(node(s.right), at, run)),
        of =
          s.type === "ForInStatement" && !(from instanceof Unknown)
            ? Object.keys((from ?? {}) as object)
            : from,
        // 数の決まらない並びは、一件もないときと、代表の一件とに分ける。
        items =
          of instanceof Unknown
            ? run.decide(filled(of))
              ? [
                  s.type === "ForInStatement"
                    ? new Unknown(`${of.key}{}`, {
                        label: `${of.label} の名前`,
                        from: of.from,
                      })
                    : oneOf(of),
                ]
              : []
            : of === undefined || of === null
              ? undefined
              : [...(of as Iterable<V>)];
      if (!items) throw new Impossible("値がない所の繰り返し");
      for (const x of items) {
        const inner = new Names(at),
          left = node(s.left);
        assign(
          left.type === "VariableDeclaration"
            ? node(node(list(left.declarations)[0]).id)
            : left,
          x,
          inner,
          run,
          true,
        );
        const end = execute(node(s.body), inner, run);
        if (end?.label || end?.kind === "return") return end;
        if (end?.kind === "break") break;
      }
      return undefined;
    }
    case "DoWhileStatement":
    case "ForStatement":
    case "WhileStatement": {
      const inner = new Names(at);
      if (s.init) {
        const init = node(s.init);
        if (init.type === "VariableDeclaration") execute(init, inner, run);
        else evaluate(init, inner, run);
      }
      for (let n = 0; n < 1000; n++) {
        const go =
          s.test && !(s.type === "DoWhileStatement" && !n)
            ? run.settle(evaluate(node(s.test), inner, run))
            : true;
        // 回数の決まらない繰り返しは、通らないときと、一度だけ通るときに分ける。
        if (go instanceof Unknown ? n > 0 || !run.decide(go) : !go) break;
        const end = execute(node(s.body), inner, run);
        if (end?.label || end?.kind === "return") return end;
        if (end?.kind === "break") break;
        if (s.update) evaluate(node(s.update), inner, run);
      }
      return undefined;
    }
    case "BreakStatement":
    case "ContinueStatement":
      return {
        kind: s.type === "BreakStatement" ? "break" : "continue",
        ...(s.label ? { label: node(s.label).name as string } : {}),
      };
    case "ThrowStatement":
      throw new Thrown("誤りを投げる枝");
    case "TryStatement": {
      let on = true;
      try {
        const asks = () =>
            run.act?.effects.filter((x) => x.kind === "ask").length ?? 0,
          before = asks(),
          end = execute(node(s.block), at, run);
        if (s.handler && asks() > before)
          run.doubt("外への要求が誤りを投げたときの枝（catch）は追っていない");
        return end;
      } catch (e) {
        // 使い回しをやめるときも、続きを読まずに初めからやり直す。
        on = !(e instanceof Cut || e instanceof Lent);
        if (!on) throw e;
        const h = s.handler ? node(s.handler) : undefined;
        if (!(e instanceof Thrown) || !h) throw e;
        const inner = new Names(at);
        if (h.param)
          assign(node(h.param), new Unknown("error"), inner, run, true);
        try {
          return execute(node(h.body), inner, run);
        } catch (e) {
          on = !(e instanceof Lent);
          throw e;
        }
      } finally {
        if (on && s.finalizer) execute(node(s.finalizer), at, run);
      }
    }
    case "EmptyStatement":
    // 囲む本文が、先に登録している。
    case "FunctionDeclaration":
      return undefined;
    default:
      run.unread(`読めない書き方（${s.type}）`);
      return undefined;
  }
}
/** 途中で値がないとき、続きを読まない印。 */
const absent = Symbol("absent");
export function evaluate(x: Node, at: Names, run: Run): V {
  run.step();
  const on = (n: unknown): V => evaluate(node(n), at, run),
    settled = (n: unknown): V => run.settle(on(n));
  switch (x.type) {
    case "Literal":
      return x.regex
        ? new RegExp(
            (x.regex as { pattern: string }).pattern,
            (x.regex as { flags: string }).flags,
          )
        : x.value;
    case "Identifier":
      return at.read(x.name as string);
    case "ParenthesizedExpression":
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
      return on(x.expression);
    case "AwaitExpression": {
      const v = settled(x.argument);
      // 呼び出した処理の中の続きは、呼んだ側の条件にしない。
      if (v instanceof Unknown && run.depth > 1) {
        run.doubt(`${v.label} を待った後の続きを、確かめられない`);
        throw new Later("後で続く処理");
      }
      // 外の答えを待つ所で区切る。答えが返らなければ、続きは起きない。
      if (
        v instanceof Unknown &&
        !run.decide(
          new Unknown(`await ${v.key}`, {
            label: `${v.label} が返る`,
            from: v.from,
          }),
        )
      )
        throw new Thrown("答えが返らない枝");
      return v;
    }
    case "TemplateLiteral": {
      const parts = list(x.expressions).map(settled),
        text = list(x.quasis).map(
          (q) => (q.value as { cooked: string }).cooked,
        );
      if (parts.some((p) => typeof p === "object"))
        return derived(
          text
            .map((t, i) => t + (i < parts.length ? textOf(parts[i]) : ""))
            .join(""),
          text
            .map((t, i) => t + (i < parts.length ? textOf(parts[i], true) : ""))
            .join(""),
          ...parts,
        );
      return text
        .map((t, i) => t + (i < parts.length ? String(parts[i]) : ""))
        .join("");
    }
    case "ArrayExpression": {
      const made: V[] = [];
      let open: Unknown | undefined,
        rows: readonly Row[] | undefined = [];
      const add = (v: V): void => {
        const more = rowsOf(v);
        rows = rows && more && [...rows, ...more];
      };
      for (const e of list(x.elements)) {
        if (e?.type !== "SpreadElement") {
          made.push(e ? on(e) : undefined);
          add([made.at(-1)]);
          continue;
        }
        const v = settled(e.argument);
        add(v);
        if (v instanceof Unknown) open = v;
        else made.push(...(v as Iterable<V>));
      }
      // 数の決まらない並びを含むときは、並び全体が決まらない。
      return open
        ? new Unknown(
            `[…${open.key},${made.map((v) => textOf(v)).join(",")}]`,
            {
              label: open.label,
              from: [open, ...made].flatMap((v) => [...sourcesOf(v)]),
              item: open.item,
              rows,
            },
          )
        : fresh(made, run);
    }
    case "ObjectExpression": {
      const made: Record<string, V> = {};
      for (const p of list(x.properties)) {
        if (p.type === "SpreadElement") {
          const v = settled(p.argument);
          if (v instanceof Unknown) {
            // 分かっている名前だけを持つ組にはできない。
            made[`…${v.label}`] = v;
          } else Object.assign(made, v);
        } else {
          const k = nameOf(p, at, run);
          for (const s of Object.keys(made)) if (s === k) delete made[s];
          made[k] = p.method ? functionOf(node(p.value), at, k) : on(p.value);
        }
      }
      return fresh(made, run);
    }
    case "ArrowFunctionExpression":
    case "FunctionExpression":
      return functionOf(x, at);
    case "ConditionalExpression":
      return run.yes(on(x.test)) ? on(x.consequent) : on(x.alternate);
    case "LogicalExpression": {
      const a = settled(x.left);
      if (x.operator === "??") {
        if (a instanceof Unknown)
          return run.decide(
            new Unknown(`${a.key}!=null`, {
              label: `${a.label} がある`,
              from: a.from,
              has: { of: a.key, how: "value" },
            }),
          )
            ? a
            : on(x.right);
        return a ?? on(x.right);
      }
      const yes = run.yes(a);
      return x.operator === "&&"
        ? yes
          ? on(x.right)
          : a instanceof Unknown
            ? false
            : a
        : yes
          ? a
          : on(x.right);
    }
    case "UnaryExpression": {
      const v = settled(x.argument);
      if (x.operator === "!") return denied(v);
      if (x.operator === "void") return undefined;
      if (x.operator === "delete")
        run.unread("項目を消す書き方（delete）は読めない");
      if (v instanceof Unknown)
        return derived(`${x.operator}${v.key}`, `${x.operator}${v.label}`, v);
      return x.operator === "-"
        ? -(v as number)
        : x.operator === "+"
          ? Number(v)
          : x.operator === "typeof"
            ? typeof v
            : undefined;
    }
    case "BinaryExpression":
      return compare(x.operator as string, settled(x.left), settled(x.right));
    case "SequenceExpression":
      return list(x.expressions).map(on).at(-1);
    case "AssignmentExpression": {
      const op = (x.operator as string).slice(0, -1),
        v = /^(?:\?\?|\|\||&&)$/.test(op)
          ? evaluate({ ...x, type: "LogicalExpression", operator: op }, at, run)
          : op
            ? compare(op, settled(x.left), settled(x.right))
            : on(x.right);
      assign(node(x.left), v, at, run, false);
      return v;
    }
    case "UpdateExpression": {
      const was = settled(x.argument),
        now = compare(x.operator === "++" ? "+" : "-", was, 1);
      assign(node(x.argument), now, at, run, false);
      return x.prefix ? now : was;
    }
    case "ChainExpression": {
      const v = evaluate(node(x.expression), at, run);
      return v === absent ? undefined : v;
    }
    case "MemberExpression": {
      const of = settled(x.object);
      if (of === absent) return absent;
      if (x.optional && (of === undefined || of === null)) return absent;
      const name = x.computed
        ? run.settle(on(x.property))
        : (node(x.property).name as string);
      if (name instanceof Unknown)
        return derived(
          `${textOf(of)}[${name.key}]`,
          `${name.label} で選んだ値`,
          of,
          name,
        );
      return member(of, String(name), run);
    }
    case "CallExpression": {
      const callee = node(x.callee),
        args = () =>
          list(x.arguments).flatMap((a) => {
            if (a.type !== "SpreadElement") return [on(a)];
            const v = settled(a.argument);
            return v instanceof Unknown ? [v] : [...(v as Iterable<V>)];
          });
      // 決まらない値の処理は、値の名前と処理の名前で表す。
      if (callee.type === "MemberExpression" && !callee.computed) {
        const of = settled(callee.object);
        if (of === absent) return absent;
        if (callee.optional && (of === undefined || of === null)) return absent;
        const name = node(callee.property).name as string;
        if (of instanceof Unknown) {
          const given = args();
          if (name === "forEach" && given[0] instanceof Fn) {
            if (run.decide(filled(of))) given[0].call([oneOf(of), 0], run);
            return undefined;
          }
          if (name === "map" && given[0] instanceof Fn) {
            const made = mapped(of, given[0], run);
            return new Unknown(`${of.key}.map(…)`, {
              label: of.label,
              from: of.from,
              count: of.count ?? of.key,
              item: made,
              rows: of.rows?.map((r) => ({
                value: mapped(
                  new Unknown(of.key, {
                    label: of.label,
                    from: of.from,
                    item: r.value,
                  }),
                  given[0] as Fn,
                  run,
                ),
                when: r.when,
              })),
            });
          }
          handed(`${of.label}.${name}`, given, run, [oneOf(of), 0]);
          return asked(of, name, given);
        }
        const f = member(of, name, run);
        if (x.optional && (f === undefined || f === null)) return absent;
        return invoke(f, args(), run);
      }
      const f = settled(callee);
      if (f === absent || (x.optional && (f === undefined || f === null)))
        return absent;
      return invoke(f, args(), run);
    }
    case "NewExpression": {
      const name = node(x.callee).name as string,
        given = list(x.arguments).map(settled),
        [first] = given;
      handed(name, given, run, []);
      if (name === "Set" && Array.isArray(first)) distinct(first);
      if (name === "Map" && Array.isArray(first))
        distinct(first.map((x) => (Array.isArray(x) ? x[0] : undefined)));
      if (/^(?:Weak)?(?:Set|Map)$/.test(name))
        return !name.startsWith("Weak") &&
          (first === undefined || Array.isArray(first))
          ? fresh(
              name === "Set"
                ? new Set(first as V[])
                : new Map(first as [V, V][]),
              run,
            )
          : new Unknown(`${name}@${placeOf(x)}`, {
              label: "覚えたもの",
              from: sourcesOf(first),
              noted: first === undefined,
            });
      return derived(`new ${name}`, name, ...given);
    }
    default:
      run.doubt(`読めない書き方（${x.type}）`);
      return new Unknown(x.type, { label: `読めない書き方（${x.type}）` });
  }
}
/** 作った場所の番号。同じ種類の入れ物を、取り違えない。 */
const placeOf = (x: Node): number => {
  const n = places.get(x) ?? places.size + 1;
  places.set(x, n);
  return n;
};
const places = new Map<Node, number>();
function compare(op: string, a: V, b: V): V {
  if (op === "===" || op === "==") {
    if (op === "==" && (a === null || b === null)) {
      const v = a === null ? b : a;
      if (!(v instanceof Unknown)) return v === undefined || v === null;
    }
    return same(a, b);
  }
  if (op === "!==" || op === "!=")
    return denied(compare(op.slice(1) === "==" ? "===" : "==", a, b));
  const open = (v: V) => typeof v === "object" && v !== null;
  if (
    op === "in" &&
    typeof a === "string" &&
    open(b) &&
    !(b instanceof Unknown)
  )
    return a in (b as object);
  if (open(a) || open(b))
    return derived(
      `${textOf(a)}${op}${textOf(b)}`,
      `${textOf(a, true)} ${op} ${textOf(b, true)}`,
      a,
      b,
    );
  const [p, q] = [a, b] as [number, number];
  switch (op) {
    case "+":
      return p + q;
    case "-":
      return p - q;
    case "*":
      return p * q;
    case "/":
      return p / q;
    case "%":
      return p % q;
    case "<":
      return p < q;
    case "<=":
      return p <= q;
    case ">":
      return p > q;
    case ">=":
      return p >= q;
    default:
      return derived(`${textOf(a)}${op}${textOf(b)}`, op, a, b);
  }
}
