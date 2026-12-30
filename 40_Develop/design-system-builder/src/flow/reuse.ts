/**
 * 求めた値の使い回し。
 *
 * @responsibility 結果を、求める間に読んだ値の並びと組にして覚え、同じ並びを読むときだけ、前の結果を返す。算出値は、読んだ値を確かめられないものを覚えない。
 * @trace ARCH-000003
 */
import {
  alike,
  Choice,
  Content,
  Fn,
  itemized,
  lend,
  Scope,
  Unknown,
  type V,
} from "./value.ts";

/** 求める間に、最初に読んだ順の、名前と値。 */
export type Read = readonly [name: string, value: V];
/** 次に読む名前と、その値ごとの続き。処理は同じ値からは同じ順で読むため、名前は一つに決まる。 */
type Next<T> =
  | { name: string; ways: { value: V; next: Next<T> }[] }
  | { result: T };
/** 読んだ値の並びから、前の結果を引く。 */
export class Paths<T> {
  #first: Next<T> | undefined;
  readonly #equal: (a: V, b: V) => boolean;
  constructor(equal: (a: V, b: V) => boolean) {
    this.#equal = equal;
  }
  /** 覚えた結果。read は、いまの値を読む。結果を求めるときと同じ順に、同じ名前だけを読む。 */
  find(read: (name: string) => V): { result: T } | undefined {
    let at = this.#first;
    while (at && "name" in at) {
      const value = read(at.name);
      at = at.ways.find((w) => this.#equal(w.value, value))?.next;
    }
    return at;
  }
  keep(reads: readonly Read[], result: T): void {
    const rest = (from: number): Next<T> =>
      reads
        .slice(from)
        .reduceRight<Next<T>>(
          (next, [name, value]) => ({ name, ways: [{ value, next }] }),
          { result },
        );
    this.#first ??= rest(0);
    let at = this.#first;
    for (const [i, [name, value]] of reads.entries()) {
      // 読む順が違えば、値だけでは決まらない処理なので、足さない。
      if (!("name" in at) || at.name !== name) return;
      const way = at.ways.find((w) => this.#equal(w.value, value));
      if (!way) {
        at.ways.push({ value, next: rest(i + 1) });
        return;
      }
      at = way.next;
    }
  }
}
/** 状態ごとの姿に結び付いた値（処理など）を含まず、使い回せるか。 */
function portable(v: V, seen: WeakSet<object>): boolean {
  if (!v || typeof v !== "object") return typeof v !== "function";
  if (seen.has(v)) return true;
  seen.add(v);
  if (v instanceof Fn || v instanceof Scope) return false;
  if (v instanceof Content)
    return !v.scope.raised && portable(v.scope.vars, seen);
  const all =
    v instanceof Set || v instanceof Map
      ? [...v].flat()
      : v instanceof Unknown || v instanceof Choice || itemized(v)
        ? Object.values(v)
        : // g・y の付いた表現は、照合した位置を自分に覚える。
          v instanceof RegExp && !v.global && !v.sticky
          ? []
          : undefined;
  return all?.every((x) => portable(x, seen)) ?? false;
}
/** 算出値・初期値の結果。置いた場所と名前ごとに分ける。 */
export class Reuse {
  readonly #made = new Map<string, Paths<V>>();
  find(key: string, read: (name: string) => V): { result: V } | undefined {
    return this.#made.get(key)?.find(read);
  }
  keep(key: string, reads: readonly Read[], result: V): void {
    const seen = new WeakSet<object>();
    if (![...reads.map(([, v]) => v), result].every((v) => portable(v, seen)))
      return;
    for (const [, v] of reads) lend(v);
    lend(result);
    const at = this.#made.get(key) ?? new Paths<V>(alike);
    this.#made.set(key, at);
    at.keep(reads, result);
  }
}
