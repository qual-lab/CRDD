/**
 * 対象の画面が、見本の中で一度でも表示されたかと、いま表示している実体の記録。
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

let shown = false;
const waiting = new Set<() => void>();
type Handle = Readonly<Record<string, unknown>>;
const held = new Set<{ current: Handle | null }>();
/** 対象の画面を包む側が呼ぶ。戻り値は、包んだ画面へ渡す ref。 */
export function useSeen<T extends object>(given: Ref<T> | undefined): Ref<T> {
  const own = useRef<T>(null);
  useLayoutEffect(() => {
    const at = own as unknown as { current: Handle | null };
    shown = true;
    held.add(at);
    for (const tell of waiting) tell();
    return () => {
      held.delete(at);
    };
  }, []);
  useImperativeHandle(given, () => own.current as T);
  return own;
}
/** 表示している対象の画面の、公開の処理の答え。 */
export const answerOf = (method: string): readonly unknown[] =>
  [...held].flatMap(({ current }) => {
    const run = current?.[method];
    return typeof run === "function" ? [run() as unknown] : [];
  });
/** 表示されたか。後から表示されたときも伝える。 */
export const useShown = (): boolean =>
  useSyncExternalStore(
    (tell) => {
      waiting.add(tell);
      return () => waiting.delete(tell);
    },
    () => shown,
  );
