/**
 * 最前面の対話が、操作を占有しているかの受け渡し。
 *
 * @responsibility 実際に開いている対話だけを、同じ文書の中で数える。開いた理由・製品・優先順位は知らない。
 * @trace ARCH-000003
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

/** 外側から順に並べた、囲む対話と、占有を調べる範囲。 */
type Around = readonly object[];
export const ModalScope = createContext<Around>([]);
/** 開いている対話 → それを囲むもの。対話は文書全体の操作を止めるため、文書ごとに一つ持つ。 */
const open = new Map<object, Around>(),
  heard = new Set<() => void>();
const tell = () => {
  for (const x of heard) x();
};
const watch = (changed: () => void) => {
  heard.add(changed);
  return () => {
    heard.delete(changed);
  };
};
/** 対話が使う。scope は中身へ渡し、occupy は開いたときに呼んで、返す処理を閉じたときに呼ぶ。 */
export function useOccupying(): { scope: Around; occupy: () => () => void } {
  const around = useContext(ModalScope),
    [own] = useState(() => ({})),
    scope = useMemo(() => [...around, own], [around, own]),
    occupy = useCallback(() => {
      open.set(own, around);
      tell();
      return () => {
        open.delete(own);
        tell();
      };
    }, [own, around]);
  return { scope, occupy };
}
/** 自分の外の対話が操作を止めているか。自分の中で開いた対話と、自分を囲む対話は数えない。 */
export function useModalScope(): { scope: Around; blocked: boolean } {
  const around = useContext(ModalScope),
    [own] = useState(() => ({})),
    scope = useMemo(() => [...around, own], [around, own]),
    read = () => {
      const list = [...open],
        // 開いた順に並ぶ。自分を囲む対話より前に開いたものは、自分の操作を止めない。
        from = list.findLastIndex(([x]) => around.includes(x));
      return list.slice(from + 1).some(([, by]) => !by.includes(own));
    },
    // 画面のない所で描くときも、同じ判定を使う。
    blocked = useSyncExternalStore(watch, read, read);
  return { scope, blocked };
}
