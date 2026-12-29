/**
 * 算出値・処理・状態の実行。
 *
 * @responsibility 定義の算出値を参照されたときに一度だけ求め、処理へ値・更新関数・通知を渡す。状態は React が持ち、変更の監視や代入式の解析は行わない。
 * @trace ARCH-000003
 */
import {
  type Dispatch,
  type SetStateAction,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

type Getters = Readonly<Record<string, (scope: never) => unknown>>;
type Methods = Readonly<
  Record<string, (scope: never, ...args: never[]) => unknown>
>;
/** 描画から使う、算出値と、値を渡し済みの処理。 */
export type Behaved<G extends Getters, M extends Methods> = {
  readonly [K in keyof G]: ReturnType<G[K]>;
} & {
  readonly [K in keyof M]: M[K] extends (
    scope: never,
    ...args: infer A
  ) => infer R
    ? (...args: A) => R
    : never;
};
/** 表示が確定した、最後の描画の値と処理。 */
type Latest = { current: Readonly<Record<string, unknown>> | null };
/** 前の描画で求めた算出値と、求めるときに読んだ値。 */
type Memory = Map<
  string,
  { value: unknown; reads: ReadonlyMap<string, unknown> }
>;
/** 読んだ値を書き留めながら渡す。 */
const watched = (
  seen: Readonly<Record<string, unknown>>,
  reads: Map<string, unknown>,
) =>
  new Proxy(seen, {
    get(to, name) {
      const value = Reflect.get(to, name) as unknown;
      if (typeof name === "string") reads.set(name, value);
      return value;
    },
  });
/** 一回の描画の中の、算出値と処理。values は算出値と処理が読む値、acts は処理だけが使う更新関数・通知・置いた部品の公開の処理。
 *  処理は、呼ばれたときに表示している内容（latest）で働く。表示の確定後や遅れた応答の後に呼んでも、予約したときの古い値を使わない。
 *  取り外した後に呼んだときは、最後に表示した値で働く。遅れて届く応答を扱う側が、要るかどうかを決める。 */
export function behave<G extends Getters, M extends Methods>(
  { getters, methods }: { getters: G; methods: M },
  values: Readonly<Record<string, unknown>>,
  acts: Readonly<Record<string, unknown>> = {},
  latest: Latest = { current: null },
  memory?: Memory,
): Behaved<G, M> {
  const seen = Object.create(null) as Record<string, unknown>,
    self = {},
    put = (to: object, name: string, get: () => unknown) =>
      Object.defineProperty(to, name, { enumerable: true, get });
  Object.assign(seen, values);
  for (const [name, find] of Object.entries(getters)) {
    let done: { value: unknown } | undefined,
      busy = false;
    const get = () => {
      if (!done) {
        if (busy) throw Error(`算出値の循環 ${name}`);
        busy = true;
        try {
          const kept = memory?.get(name);
          if (kept && [...kept.reads].every(([k, x]) => Object.is(seen[k], x)))
            done = kept;
          else {
            const reads = new Map<string, unknown>(),
              value = find((memory ? watched(seen, reads) : seen) as never);
            done = { value };
            if (reads.size) memory?.set(name, { value, reads });
            else memory?.delete(name);
          }
        } finally {
          busy = false;
        }
      }
      return done.value;
    };
    put(seen, name, get);
    put(self, name, get);
  }
  // 算出値からは、更新関数・通知・処理が見えない。
  const scope = Object.create(seen) as Record<string, unknown>;
  for (const [name, act] of Object.entries(acts)) put(scope, name, () => act);
  for (const [name, run] of Object.entries(methods)) {
    const bound = (...args: never[]) =>
      run((latest.current ?? scope) as never, ...args);
    put(scope, name, () => bound);
    put(self, name, () => bound);
  }
  Object.defineProperty(self, now, { value: scope });
  return self as Behaved<G, M>;
}
/** 描画の値と処理を取り出す印。部品の描画からは見えない。 */
const now = Symbol("now");
/** 部品の一つの表示の中で behave を使う。表示が確定するたびに、処理が使う値を替える。
 *  算出値は、読んだ値がどれも替わっていなければ、前に求めたものをそのまま使う（長い文書の解析などを、描き直すたびに繰り返さない）。 */
export function useBehaved<G extends Getters, M extends Methods>(
  rules: { getters: G; methods: M },
  values: Readonly<Record<string, unknown>>,
  acts: Readonly<Record<string, unknown>> = {},
): Behaved<G, M> {
  const latest = useRef<Latest["current"]>(null),
    [memory] = useState<Memory>(() => new Map()),
    shown = behave(rules, values, acts, latest, memory);
  useLayoutEffect(() => {
    latest.current = (shown as { [now]?: Latest["current"] })[now] ?? null;
  });
  return shown;
}
/** 状態の初期値を、公開入力から求める。入力を読まない関数も、同じ書き方で呼ぶ。 */
export const start = <I, T>(first: (inputs: I) => T, inputs: I): T =>
  first(inputs);
/** 内部の状態。初期値は最初の一度だけ求め、keys の値が替わったときだけ求め直す。
 *  keys の変更と同じ更新で値も入れたときは、初期値を優先する（替わる前の対象に対する値を、替わった後へ持ち込まない）。 */
export function useKept<T>(
  first: () => T,
  keys: readonly unknown[],
): [T, Dispatch<SetStateAction<T>>] {
  const [value, set] = useState(first),
    [was, mark] = useState(keys);
  if (was.every((x, i) => Object.is(x, keys[i]))) return [value, set];
  const next = first();
  mark(keys);
  set(() => next);
  return [next, set];
}
/** 値があるか。未指定・null・空の文字・空の並びは、ないものとして扱う（0 と false は値）。 */
export const filled = <T>(x: T): x is NonNullable<T> =>
  x !== undefined &&
  x !== null &&
  x !== "" &&
  !(Array.isArray(x) && x.length === 0);
