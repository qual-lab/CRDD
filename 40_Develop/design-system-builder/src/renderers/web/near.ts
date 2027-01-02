/**
 * 見える所への接近の知らせ。
 *
 * @responsibility 待っている要素が、送る領域の見える範囲か、その前後の一画面分へ入ったことを、一度だけ知らせる。監視は送る領域ごとに一つだけ持ち、待つ要素がなくなれば外す。
 * @trace ARCH-000003
 */

type Room = { seen: IntersectionObserver; waiting: Map<Element, () => void> };
/** 送る領域（なければページ）→ 監視。 */
const rooms = new Map<Element | null, Room>();
/** 前後に先読みする範囲。見える範囲の高さに対する割合。 */
const ahead = "100% 0px";
/** 縦に送る領域。 */
const roomOf = (el: Element) =>
  el.closest("[data-scroll=Vertical],[data-scroll=Both]");
function open(at: Element | null): Room {
  const waiting: Room["waiting"] = new Map(),
    seen = new IntersectionObserver(
      (all) => {
        for (const x of all)
          if (x.isIntersecting) {
            const tell = waiting.get(x.target);
            leave(at, x.target);
            tell?.();
          }
      },
      { root: at, rootMargin: ahead },
    ),
    room = { seen, waiting };
  rooms.set(at, room);
  return room;
}
function leave(at: Element | null, el: Element): void {
  const room = rooms.get(at);
  if (!room?.waiting.delete(el)) return;
  room.seen.unobserve(el);
  if (room.waiting.size) return;
  room.seen.disconnect();
  rooms.delete(at);
}
/** いま、先読みする範囲にあるか。表示していない要素は、範囲にない。 */
export function isNear(el: Element): boolean {
  if (!el.getClientRects().length) return false;
  const { top, bottom } = el.getBoundingClientRect(),
    view = roomOf(el)?.getBoundingClientRect() ?? {
      top: 0,
      bottom: innerHeight,
    },
    more = view.bottom - view.top;
  return bottom >= view.top - more && top <= view.bottom + more;
}
/** 先読みする範囲へ入ったら、一度だけ知らせる。返す関数で、待つのをやめる。 */
export function whenNear(el: Element, tell: () => void): () => void {
  const at = roomOf(el),
    room = rooms.get(at) ?? open(at);
  room.waiting.set(el, tell);
  room.seen.observe(el);
  return () => leave(at, el);
}
