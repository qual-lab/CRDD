/**
 * 組み込みの領域を引いて動かす操作。
 *
 * @responsibility 押した場所からの移動量を知らせる。何が動くか、範囲、取り消した後の値は定義が決める。
 * @trace ARCH-000003
 */
import { type PointerEvent, useRef } from "react";

export type Dragged = (
  phase: "Start" | "Move" | "End" | "Cancel",
  x: number,
  y: number,
) => void;
/** 引いている間の属性と、途中で取り消す処理（引いていなければ false）。 */
export function useDrag(onDrag: Dragged | undefined) {
  const now = useRef<{ id: number; x: number; y: number } | null>(null);
  const stop = (el: Element, phase: "End" | "Cancel", x = 0, y = 0) => {
    const d = now.current;
    if (!d) return false;
    now.current = null;
    if (el.hasPointerCapture(d.id)) el.releasePointerCapture(d.id);
    onDrag?.(phase, x, y);
    return true;
  };
  type At = PointerEvent<HTMLElement>;
  const by = (e: At): [number, number] => [
    e.clientX - (now.current?.x ?? 0),
    e.clientY - (now.current?.y ?? 0),
  ];
  return {
    cancel: (el: Element) => stop(el, "Cancel"),
    events: onDrag
      ? {
          onPointerDown: (e: At) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            now.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            onDrag("Start", 0, 0);
          },
          onPointerMove: (e: At) => {
            if (now.current?.id === e.pointerId) onDrag("Move", ...by(e));
          },
          onPointerUp: (e: At) => stop(e.currentTarget, "End", ...by(e)),
          onPointerCancel: (e: At) => stop(e.currentTarget, "Cancel"),
          onLostPointerCapture: (e: At) => stop(e.currentTarget, "End"),
        }
      : {},
  };
}
