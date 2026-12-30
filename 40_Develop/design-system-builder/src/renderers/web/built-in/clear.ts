/**
 * 覆わせない領域と、それを避けて重ねる領域。
 *
 * @responsibility 避ける領域（aboveClear）を、同じ場所に置かれた覆わせない領域（keepClear）と、焦点のある要素の上へずらす。どの操作かは知らず、印と焦点の位置と大きさだけで決める。
 * @trace ARCH-000003
 */
import { type RefObject, useLayoutEffect } from "react";

const marked = new Set<HTMLElement>(),
  heard = new Set<() => void>(),
  tell = () => {
    for (const f of heard) f();
  };
type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">;
/** 重なる広さ。一画素に満たない重なりは、数えない。 */
const overlap = (a: Box, b: Box): number => {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left),
    height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return width >= 1 && height >= 1 ? width * height : 0;
};
/**
 * 下端に置いた領域を上げる量。上げても、置いた場所の上端（room）は越えない。
 * 焦点のある要素、覆わせない領域の順に、隠す広さが最も小さい所のうち、一番下を選ぶ。
 * 空いた所がなければ重なりは残るが、焦点のある要素は、避けられる所がある限り隠さない。
 */
export function liftOf(
  own: Box,
  room: number,
  clear: readonly Box[],
  focus?: Box,
): number {
  const most = Math.max(0, own.top - room),
    // 重なりが最も小さい所は、必ずどれかの領域のすぐ上かすぐ下、または動かせる範囲の端にある。
    lifts = [...clear, ...(focus ? [focus] : [])]
      .filter((c) => c.right > c.left && c.bottom > c.top)
      .flatMap((c) => [own.bottom - c.top, own.top - c.bottom])
      .filter((x) => x > 0 && x < most);
  let best = { lift: 0, focus: Infinity, clear: Infinity };
  for (const lift of [0, ...lifts.sort((a, b) => a - b), most]) {
    const at = { ...own, top: own.top - lift, bottom: own.bottom - lift },
      hides = {
        lift,
        focus: focus ? overlap(at, focus) : 0,
        clear: clear.reduce((n, c) => n + overlap(at, c), 0),
      };
    if (
      hides.focus < best.focus ||
      (hides.focus === best.focus && hides.clear < best.clear)
    )
      best = hides;
  }
  return best.lift;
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
/** 焦点のある要素。一番手前に重ねた表示（対話・メニューなど）の中は、避ける領域に覆われないため除く。 */
function occupied(host: HTMLElement, el: HTMLElement): HTMLElement | undefined {
  const at = document.activeElement;
  if (!(at instanceof HTMLElement) || at === host || !host.contains(at)) return;
  if (el.contains(at)) return;
  const front = at.closest(":popover-open,dialog[open]");
  return front && host.contains(front) ? undefined : at;
}
/** 焦点のある要素の、隠さない範囲。中を送れる枠は、隠れた所を送って読めるため、丸ごと隠れ得る低さのときだけ避ける。 */
function held(at: HTMLElement, host: HTMLElement, height: number) {
  const box = seen(at, host),
    pane =
      !at.matches("input,textarea") &&
      /auto|scroll/.test(getComputedStyle(at).overflowY);
  return pane && box.bottom - box.top > height ? undefined : box;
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
    let lift = 0,
      focused: HTMLElement | undefined;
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
                focused && host.contains(focused)
                  ? held(focused, host, r.height)
                  : undefined,
              )
            : 0;
        if (Math.abs(next - lift) < 0.5) return;
        lift = next;
        el.style.marginBlockEnd = lift ? `${lift}px` : "";
      },
      sizes = new ResizeObserver(place),
      attend = () => {
        const now = document.activeElement;
        // 避ける領域の中を押したときと、焦点がどこにもなくなったときは、位置を保つ。押している間に動くと、押せない。
        if (now === document.body || el.contains(now)) return;
        focused = occupied(host, el);
        follow();
      },
      follow = () => {
        sizes.disconnect();
        sizes.observe(el);
        for (const x of around(
          host,
          focused ? [...inside(), focused] : inside(),
        ))
          sizes.observe(x);
        place();
      };
    focused = occupied(host, el);
    follow();
    heard.add(follow);
    host.addEventListener("focusin", attend);
    // 中の領域を送ると、覆わせない領域も一緒に動く。
    host.addEventListener("scroll", place, { capture: true, passive: true });
    return () => {
      heard.delete(follow);
      host.removeEventListener("focusin", attend);
      host.removeEventListener("scroll", place, { capture: true });
      sizes.disconnect();
      el.style.marginBlockEnd = "";
    };
  }, [at, aboveClear]);
}
