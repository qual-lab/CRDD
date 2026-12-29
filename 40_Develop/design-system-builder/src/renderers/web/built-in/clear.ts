/**
 * 覆わせない領域と、それを避けて重ねる領域。
 *
 * @responsibility 避ける領域（aboveClear）を、同じ場所に置かれた覆わせない領域（keepClear）の上へずらす。どの操作かは知らず、印の付いた領域の位置と大きさだけで決める。
 * @trace ARCH-000003
 */
import { type RefObject, useLayoutEffect } from "react";

const marked = new Set<HTMLElement>(),
  heard = new Set<() => void>(),
  tell = () => {
    for (const f of heard) f();
  };
type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">;
/** 下端に置いた領域を、覆わせない領域と重ならない所まで上げる量。上げても、置いた場所の上端は越えない。 */
export function liftOf(own: Box, room: number, clear: readonly Box[]): number {
  const height = own.bottom - own.top;
  let bottom = own.bottom;
  // 下にあるものから順に避ける。避けた先で、別の領域に重なることもある。
  for (const c of [...clear].sort((a, b) => b.bottom - a.bottom))
    if (
      c.right > c.left &&
      c.bottom > c.top &&
      c.left < own.right &&
      c.right > own.left &&
      c.top < bottom &&
      c.bottom > bottom - height
    )
      bottom = c.top;
  return Math.max(0, Math.min(own.bottom - bottom, own.top - room));
}
/** 切り取る枠のすべてに収まる範囲。収まらなければ、大きさが0以下になる。 */
export const within = (own: Box, frames: readonly Box[]): Box => ({
  left: Math.max(own.left, ...frames.map((f) => f.left)),
  right: Math.min(own.right, ...frames.map((f) => f.right)),
  top: Math.max(own.top, ...frames.map((f) => f.top)),
  bottom: Math.min(own.bottom, ...frames.map((f) => f.bottom)),
});
/** 送れる枠などに切り取られず、見えている範囲。 */
function seen(el: HTMLElement, host: HTMLElement): Box {
  const frames: Box[] = [];
  for (let at = el.parentElement; at && at !== host; at = at.parentElement)
    if (getComputedStyle(at).overflow !== "visible")
      frames.push(at.getBoundingClientRect());
  return within(el.getBoundingClientRect(), frames);
}
/** 印の付いた領域が動き得る変化を、すべて見る。流れの中の位置は、置いた場所までの並びのどれかの大きさで決まる。 */
function around(host: HTMLElement, clear: readonly HTMLElement[]): Element[] {
  const found = new Set<Element>([host]);
  for (const el of clear)
    for (
      let at: HTMLElement | null = el;
      at && at !== host;
      at = at.parentElement
    )
      for (const x of at.parentElement?.children ?? []) found.add(x);
  return [...found];
}
export function useClear(
  at: RefObject<HTMLElement | null>,
  { keepClear, aboveClear }: { keepClear: boolean; aboveClear: boolean },
): void {
  useLayoutEffect(() => {
    const el = at.current;
    if (!keepClear || !el) return;
    marked.add(el);
    tell();
    return () => {
      marked.delete(el);
      tell();
    };
  }, [at, keepClear]);
  useLayoutEffect(() => {
    const el = at.current,
      host = el?.parentElement;
    if (!aboveClear || !el || !host) return;
    let lift = 0;
    const inside = () =>
        [...marked].filter(
          (x) => x !== host && host.contains(x) && !el.contains(x),
        ),
      place = () => {
        const r = el.getBoundingClientRect(),
          own = {
            left: r.left,
            right: r.right,
            top: r.top + lift,
            bottom: r.bottom + lift,
          },
          next = r.height
            ? liftOf(
                own,
                host.getBoundingClientRect().top,
                inside().map((x) => seen(x, host)),
              )
            : 0;
        if (Math.abs(next - lift) < 0.5) return;
        lift = next;
        el.style.marginBlockEnd = lift ? `${lift}px` : "";
      },
      sizes = new ResizeObserver(place),
      follow = () => {
        sizes.disconnect();
        sizes.observe(el);
        for (const x of around(host, inside())) sizes.observe(x);
        place();
      };
    follow();
    heard.add(follow);
    // 中の領域を送ると、覆わせない領域も一緒に動く。
    host.addEventListener("scroll", place, { capture: true, passive: true });
    return () => {
      heard.delete(follow);
      host.removeEventListener("scroll", place, { capture: true });
      sizes.disconnect();
      el.style.marginBlockEnd = "";
    };
  }, [at, aboveClear]);
}
