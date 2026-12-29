/**
 * 戻る操作で閉じられる表示と、ブラウザーの履歴の接続。
 *
 * @responsibility 自分が積んだ履歴の印だけを扱い、ほかの処理が履歴に置いた状態を消さない。開閉の判断と、閉じた後の遷移は利用側が持つ。
 * @trace ARCH-000003
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef } from "react";

/** 開いている表示の印。重ねて開いた表示を区別するため、開いた順の一覧で持つ。 */
const key = "designLayers";
/** この読込みの印。再読込の前に積んだ印や、同じ文書の別の描画が作る同じ ID と区別する。 */
const load = Math.random().toString(36).slice(2);
type State = Readonly<Record<string, unknown>> | null;
const layers = (): readonly string[] => {
  const found = (history.state as State)?.[key];
  return Array.isArray(found) ? found : [];
};
const withLayers = (list: readonly string[]) => {
  const { [key]: _, ...rest } = (history.state as State) ?? {};
  const next = list.length ? { ...rest, [key]: list } : rest;
  return Object.keys(next).length ? next : null;
};
/** 閉じる処理を返す。enabled でなければ、履歴に触れず onClose を呼ぶだけになる。 */
export function useBackToClose({
  open,
  enabled,
  onClose,
  onReopen,
}: {
  open: boolean;
  enabled: boolean;
  onClose: () => void;
  onReopen?: (() => void) | undefined;
}): () => void {
  const id = load + useId(),
    now = useRef({ open, onClose, onReopen }),
    leaving = useRef(false);
  useLayoutEffect(() => {
    now.current = { open, onClose, onReopen };
  });
  useEffect(() => {
    if (!enabled) return;
    const pop = () => {
      leaving.current = false;
      const on = layers().includes(id),
        at = now.current;
      if (on && !at.open) at.onReopen?.();
      else if (!on && at.open) at.onClose();
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [enabled, id]);
  // 開いたら印の付いた履歴を一つ積む。進む操作で開き直したときは、すでに印がある。
  // 戻る操作以外（選択・幅の変更・取り外し）で閉じたら、遷移せずに印だけを外す。
  useLayoutEffect(() => {
    if (!enabled || !open) return;
    leaving.current = false;
    if (!layers().includes(id))
      history.pushState(withLayers([...layers(), id]), "");
    return () => {
      if (layers().includes(id))
        history.replaceState(withLayers(layers().filter((x) => x !== id)), "");
    };
  }, [enabled, open, id]);
  return useCallback(() => {
    if (!now.current.open || leaving.current) return;
    if (enabled && layers().includes(id)) {
      leaving.current = true;
      history.back();
    } else now.current.onClose();
  }, [enabled, id]);
}
/** 未保存の入力があるときに、ページを離れる前の確認を出す。組み込む側が、単独で表示するときに使う。 */
export function useUnloadGuard(unsaved: () => boolean, enabled = true): void {
  const now = useRef(unsaved);
  useLayoutEffect(() => {
    now.current = unsaved;
  });
  useEffect(() => {
    if (!enabled) return;
    const leave = (e: BeforeUnloadEvent) => {
      if (!now.current()) return;
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [enabled]);
}
