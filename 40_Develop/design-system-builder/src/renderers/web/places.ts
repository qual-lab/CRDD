/**
 * 置いた部品の公開の処理への接続と、表示が確定した後の処理。
 *
 * @responsibility 配置ごとに、いま表示しているインスタンスだけを引けるようにする。部品の名前・見た目・業務の判断は持たない。
 * @trace ARCH-000003
 */
import {
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

/** 一つの配置から呼べる処理。 */
type Handle = Readonly<Record<string, unknown>>;
/** Always は必ず置かれる配置、Sometimes は条件・差し込み先により置かれないことがある配置、Each は繰り返しの配置。 */
type How = "Always" | "Sometimes" | "Each";
type Key = string | number;
/** 要素そのものを受けた配置では、焦点を移してもページをスクロールしない。 */
const handleOf = (x: unknown): Handle =>
  x instanceof HTMLElement
    ? { focus: () => x.focus({ preventScroll: true }) }
    : (x as Handle);
/** 同じ入口を、差し込み先が受け取る ref へも渡す。返す処理で外す。 */
function attach(to: Ref<never> | undefined, handle: Handle): () => void {
  if (!to) return () => {};
  if (typeof to !== "function") {
    const held = to as { current: unknown };
    held.current = handle;
    return () => {
      if (held.current === handle) held.current = null;
    };
  }
  const give = to as (x: unknown) => undefined | (() => void),
    leave = give(handle);
  return () => (typeof leave === "function" ? leave() : void give(null));
}
const keyOf = (name: string, keys: readonly Key[]) =>
  JSON.stringify([name, ...keys]);
/** 契約に対応する配置。place は、所有者の中で配置を見分ける名前。 */
type Supporter = { place: string; methods: Handle };
export type Places<T> = {
  /** 処理が受け取る、配置の名前 → 公開の処理。 */
  children: T;
  /** 契約の名前 → 対応する配置のうち、いま表示しているもの。 */
  supporters: Readonly<Record<string, readonly Supporter[]>>;
  /** 配置へ渡す ref。initial は、置いたときに焦点を移すか。also は、同じ入口を受け取る差し込み先。whole は、同じ中身とみなす範囲で、替われば置き直しとみなす。 */
  ref: (
    name: string,
    keys?: readonly Key[],
    initial?: boolean,
    also?: Ref<never> | undefined,
    whole?: readonly unknown[],
  ) => (handle: unknown) => () => void;
};
/** 所有者の一つの表示が持つ、配置の一覧。owner は誤りの説明に使う。gathers は、契約ごとの対応する配置。 */
export function usePlaces<T>(
  owner: string,
  places: Readonly<Record<string, How>>,
  gathers: Readonly<Record<string, readonly string[]>> = {},
): Places<T> {
  const [made] = useState(() => {
    const now = new Map<string, Handle>(),
      refs = new Map<string, (handle: unknown) => () => void>(),
      first = new Map<string, boolean>(),
      outer = new Map<string, Ref<never> | undefined>(),
      /** いまの、同じ中身とみなす範囲。 */
      wholes = new Map<string, string>(),
      /** 置いてから外れるまでの配置と、置いたときの範囲。同じ配置の入口が作り直されても、範囲が同じなら、置き直したとは数えない。 */
      shown = new Map<string, string | undefined>(),
      children = {},
      supporters = {};
    // 読むたびに、そのとき表示しているものを集める。
    for (const [pact, names] of Object.entries(gathers))
      Object.defineProperty(supporters, pact, {
        enumerable: true,
        get: () =>
          names.flatMap((name) =>
            [...now].flatMap(([key, methods]) => {
              const [own, ...keys] = JSON.parse(key) as [string, ...Key[]];
              return own === name
                ? [
                    {
                      place: [own, ...keys.map(encodeURIComponent)].join("/"),
                      methods,
                    },
                  ]
                : [];
            }),
          ),
      });
    for (const [name, how] of Object.entries(places)) {
      const one = (...keys: readonly Key[]) => now.get(keyOf(name, keys));
      Object.defineProperty(children, name, {
        enumerable: true,
        get: () => {
          if (how === "Each") return one;
          const found = one();
          if (!found && how === "Always")
            throw Error(`まだ表示していない配置を呼んだ ${owner} の ${name}`);
          return found;
        },
      });
    }
    const ref: Places<T>["ref"] = (
      name,
      keys = [],
      initial = false,
      also,
      whole,
    ) => {
      const key = keyOf(name, keys);
      first.set(key, initial);
      if (whole) wholes.set(key, JSON.stringify(whole));
      outer.set(key, also);
      let found = refs.get(key);
      if (!found) {
        found = (given) => {
          // 部品が受けた ref を外すときに null を渡す場合もある。
          if (!given) {
            now.delete(key);
            return () => {};
          }
          const handle = handleOf(given),
            fresh = !shown.has(key) || shown.get(key) !== wholes.get(key);
          now.set(key, handle);
          shown.set(key, wholes.get(key));
          const leave = attach(outer.get(key), handle);
          // 開く処理（最前面の表示など）が焦点を動かし終えてから移す。
          if (fresh && first.get(key))
            queueMicrotask(() => {
              if (now.get(key) === handle)
                (handle.focus as (() => void) | undefined)?.();
            });
          return () => {
            leave();
            // 同じ名前の新しい配置が先に付いていれば、それを残す。
            if (now.get(key) !== handle) return;
            now.delete(key);
            queueMicrotask(() => {
              if (now.has(key)) return;
              shown.delete(key);
              wholes.delete(key);
              refs.delete(key);
              outer.delete(key);
            });
          };
        };
        refs.set(key, found);
      }
      return found;
    };
    return { children: children as T, supporters, ref };
  });
  return made;
}
/** 予約と同時に求めた変更の表示が確定した後に、一度だけ行う処理の予約。その前に外れたら行わない。
 *  別の変更の表示が先に確定しても、まだ行わない。予約ごとの番号を状態に持ち、番号の届いた表示の後にだけ行う。
 *  表示を後回しにする更新（startTransition）の中では使わない。後から求めた急ぎの更新が先に表示され、順序を保てない。 */
export function useAfterUpdate(): (run: () => void) => void {
  const queue = useRef<{ at: number; run: () => void }[]>([]),
    last = useRef(0),
    [shown, tick] = useState(0);
  useEffect(() => {
    const due = queue.current.filter((x) => x.at <= shown);
    if (!due.length) return;
    queue.current = queue.current.filter((x) => x.at > shown);
    for (const { run } of due) run();
  }, [shown]);
  useEffect(
    () => () => {
      queue.current = [];
    },
    [],
  );
  return useCallback((run) => {
    const at = ++last.current;
    queue.current.push({ at, run });
    tick((n) => Math.max(n, at));
  }, []);
}
/** 自身の公開の処理を、置いた側へ渡す。入口は表示している間は同じもので、呼ばれたときの最新の値で働く。 */
export function useOffered<T extends object>(
  ref: Ref<T> | undefined,
  now: T,
): void {
  const latest = useRef(now);
  useLayoutEffect(() => {
    latest.current = now;
  });
  useImperativeHandle(
    ref,
    () =>
      Object.fromEntries(
        Object.keys(latest.current).map((k) => [
          k,
          (...args: readonly unknown[]) =>
            (
              latest.current as Record<
                string,
                (...args: readonly unknown[]) => unknown
              >
            )[k]?.(...args),
        ]),
      ) as T,
    [],
  );
}
