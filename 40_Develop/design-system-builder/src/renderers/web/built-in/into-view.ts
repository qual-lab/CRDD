/**
 * 見える位置への送り。
 *
 * @responsibility 送る領域の上に残る見出し（sticky）の下へ隠れないように、要素を最も近い見える位置まで送る。何を送るかは持たない。
 * @trace ARCH-000003
 */
/** 上に残る兄弟が覆う高さ。要素から送る領域まで、前にある兄弟を調べる。 */
function covered(el: Element): number {
  let height = 0;
  for (let at: Element | null = el; at; at = at.parentElement) {
    if (at !== el && /auto|scroll/.test(getComputedStyle(at).overflowY)) break;
    for (let x = at.previousElementSibling; x; x = x.previousElementSibling) {
      const { position, top } = getComputedStyle(x);
      if (position === "sticky" && top !== "auto")
        height = Math.max(
          height,
          parseFloat(top) + x.getBoundingClientRect().height,
        );
    }
  }
  return height;
}
/** 最も近い見える位置まで送る。 */
export function intoView(el: HTMLElement): void {
  const was = el.style.scrollMarginTop,
    height = covered(el);
  if (height) el.style.scrollMarginTop = `${height}px`;
  el.scrollIntoView({ block: "nearest" });
  el.style.scrollMarginTop = was;
}
