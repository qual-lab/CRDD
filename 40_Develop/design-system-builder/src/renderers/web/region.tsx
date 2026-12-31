/**
 * 置いた実体ごとの、領域の名前と位置の保管。
 *
 * @responsibility 同じ画面・UI を二つ置いても、領域の ID と、覚えている位置・比率を混ぜない。画面と UI の名前、覚える値の意味は持たない。
 * @trace ARCH-000003
 */
import {
  type Context,
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useState,
} from "react";
import { useKept } from "./behave.ts";

/** 領域の名前から要素の ID を作るための、画面ごとの前置き。 */
const Prefix = createContext("");
/** 領域の名前を、要素の ID にする。同じ画面の中では同じ名前が同じ ID になり、別に置いた画面とは重ならない。
 *  Tabs と、切り替える領域は、同じ RememberScope の中に置く。範囲の外では、名前がそのまま ID になる。 */
export function useRegionId(): (name: string) => string {
  const prefix = useContext(Prefix);
  return (name) => prefix + name;
}
/** 部品の中の配置を指す、要素の ID。並びの中は、項目のキーで分ける。 */
export const idOf = (
  id: string,
  name: string,
  ...keys: readonly (string | number)[]
): string =>
  // ID を並べて渡すため、空白を含めない。
  [id, name, ...keys.map((k) => encodeURIComponent(k))].join("-");
type Kept = Map<string, Map<string, unknown>>;
const Keeping: Context<Kept | null> = createContext<Kept | null>(null);
/** 置いた側が、配置ごとに持つ保管場所。最初の RememberScope が受け取る。 */
const Placed: Context<Kept | null> = createContext<Kept | null>(null);
/** この中の位置・比率を、表示を切り替えても覚えておく範囲。領域の名前も、この中で区別する。画面ごとに一つ置く。 */
export function RememberScope({ children }: { children: ReactNode }) {
  const placed = useContext(Placed),
    [own] = useState<Kept>(() => new Map());
  return (
    <Prefix.Provider value={useId()}>
      <Placed.Provider value={null}>
        <Keeping.Provider value={placed ?? own}>{children}</Keeping.Provider>
      </Placed.Provider>
    </Prefix.Provider>
  );
}
/** 画面・UI の一つの配置。中が覚えることを、外して置き直すまでの間も、置いた側の範囲で持つ。
 *  own（置いたものの同一性）が替わると、前のものが覚えたことは捨てる。前の本人・使用先の選択を、次へ渡さない。 */
export function PlaceScope({
  place,
  own,
  children,
}: {
  place: string;
  own?: unknown;
  children: ReactNode;
}) {
  const places = useRemembered<{ own: unknown; kept: Kept }>("配置");
  let found = places.get(place);
  if (!found || found.own !== own) {
    found = { own, kept: new Map() };
    places.set(place, found);
  }
  return <Placed.Provider value={found.kept}>{children}</Placed.Provider>;
}
/** 種類（スクロール位置・比率など）ごとの保管場所。範囲の外では、部品を表示している間だけ覚える。 */
export function useRemembered<T>(kind: string): Map<string, T> {
  const scope = useContext(Keeping),
    [own] = useState<Kept>(() => new Map()),
    kept = scope ?? own;
  let found = kept.get(kind);
  if (!found) {
    found = new Map();
    kept.set(kind, found);
  }
  return found as Map<string, T>;
}
/** 名前で覚える内部の状態。name を渡した間は、部品を外してから置き直しても、同じ範囲（RememberScope）の同じ種類・同じ名前の値から続ける。
 *  名前が替わったときは、その名前の値か初期値から始める。同じ名前の部品を同時に二つ置くと、覚える値は一つになる。 */
export function useKeptAs<T>(
  first: () => T,
  kind: string,
  name: string | undefined,
): [T, Dispatch<SetStateAction<T>>] {
  const kept = useRemembered<T>(kind),
    [value, set] = useKept(
      () =>
        name !== undefined && kept.has(name) ? (kept.get(name) as T) : first(),
      [name],
    );
  useLayoutEffect(() => {
    if (name !== undefined) kept.set(name, value);
  }, [kept, name, value]);
  /** 値を替えると同時に画面を外すと、描き直しは起きない。替えた時点でも覚える。 */
  const keep = useCallback<Dispatch<SetStateAction<T>>>(
    (to) => {
      if (name === undefined) return set(to);
      const next =
        typeof to === "function"
          ? (to as (old: T) => T)(kept.get(name) as T)
          : to;
      kept.set(name, next);
      set(() => next);
    },
    [kept, name, set],
  );
  return [value, keep];
}
