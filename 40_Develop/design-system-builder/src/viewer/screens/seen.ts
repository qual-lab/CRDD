/**
 * 画面ごとの、見本の中で一度でも表示されたかと、いま表示している実体の記録。
 *
 * @responsibility 置く側の UI を含む見本で、対象の画面が出ていないことに気付くためと、公開の処理に未保存の有無を尋ねるためだけに使う。見本の束の中だけにあり、描画の束と本番の構成には入らない。
 * @trace ARCH-000003
 */
import {
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";

const shown = new Set<string>(),
  waiting = new Set<() => void>();
type Handle = Readonly<Record<string, unknown>>;
const held = new Map<{ current: Handle | null }, string>();
/** 画面を包む側が、画面の ID を付けて呼ぶ。戻り値は、包んだ画面へ渡す ref。 */
export function useSeen<T extends object>(
  id: string,
  given: Ref<T> | undefined,
): Ref<T> {
  const own = useRef<T>(null);
  useLayoutEffect(() => {
    const at = own as unknown as { current: Handle | null };
    shown.add(id);
    held.set(at, id);
    for (const tell of waiting) tell();
    return () => {
      held.delete(at);
    };
  }, [id]);
  useImperativeHandle(given, () => own.current as T);
  return own;
}
/** 表示している対象の画面の、公開の処理の答え。 */
export const answerOf = (id: string, method: string): readonly unknown[] =>
  [...held].flatMap(([{ current }, of]) => {
    if (of !== id) return [];
    const run = current?.[method];
    return typeof run === "function" ? [run() as unknown] : [];
  });
/** その画面が表示されたか。後から表示されたときも伝える。 */
export const useShown = (id: string): boolean =>
  useSyncExternalStore(
    (tell) => {
      waiting.add(tell);
      return () => waiting.delete(tell);
    },
    () => shown.has(id),
  );
