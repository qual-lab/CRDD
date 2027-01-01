/**
 * 領域の中の操作への焦点の移動。
 *
 * @responsibility 使える操作だけを並びの順に数え、名前で指した先へ焦点を移す。どのキーで移すかは定義が決める。
 * @trace ARCH-000003
 */
import { intoView } from "./into-view.ts";

const operable =
  "button,a[href],input,select,textarea,[tabindex]:not([data-scroll])";
const open = (el: HTMLElement) =>
  // 焦点を残して止めた操作（使えないことを伝えるボタン）は、読めるように入れる。
  !el.matches(":disabled,[aria-disabled=true]:not(button)") &&
  el.getClientRects().length > 0;
export type Way = "First" | "Last" | "Next" | "Previous" | "Current";
/** 移せたら true。Next と Previous は、端の次に反対の端へ回る。Current は、いまの場所か選ばれている操作で、なければ先頭。 */
export function enter(at: HTMLElement, way: Way): boolean {
  const list = [...at.querySelectorAll<HTMLElement>(operable)].filter(open),
    now = list.indexOf(document.activeElement as HTMLElement),
    step = (by: 1 | -1) =>
      now < 0
        ? by > 0
          ? list[0]
          : list.at(-1)
        : list[(now + by + list.length) % list.length],
    to =
      way === "First"
        ? list[0]
        : way === "Last"
          ? list.at(-1)
          : way === "Current"
            ? (list.find((x) =>
                x.matches(
                  "[aria-current]:not([aria-current=false]),[aria-selected=true],[aria-pressed=true],[aria-checked=true]",
                ),
              ) ?? list[0])
            : step(way === "Next" ? 1 : -1);
  to?.focus({ preventScroll: way === "Current" });
  return !!to;
}

/** 選べるもの。選ばれているかは、置いた側が pressed か selected で示す。 */
const choosable = "[aria-pressed],[aria-selected]",
  picked = "[aria-pressed=true],[aria-selected=true]";
/** 並びの順で指した選べるものへ移す。省くと選ばれているもの、なければ先頭。移せたら true。 */
export function pick(at: HTMLElement, index?: number): boolean {
  const list = [...at.querySelectorAll<HTMLElement>(choosable)],
    to =
      index === undefined
        ? (list.find((x) => x.matches(picked)) ?? list[0])
        : list[index];
  to?.focus({ preventScroll: true });
  if (to) intoView(to);
  return !!to;
}
/** 選ばれているものを見える位置へ送る。焦点は動かさない。 */
export function showPicked(at: HTMLElement, place?: string): void {
  const to = at.querySelector<HTMLElement>(picked);
  if (!to) return;
  if (place !== "Center" && place !== "Start") {
    intoView(to);
    return;
  }
  const own = at.getBoundingClientRect(),
    its = to.getBoundingClientRect();
  at.scrollTop = Math.max(
    0,
    its.top -
      own.top +
      at.scrollTop -
      (place === "Center" ? (at.clientHeight - its.height) / 2 : 0),
  );
}
