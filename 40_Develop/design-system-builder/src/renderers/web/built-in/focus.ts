/**
 * 処理から頼む焦点の移動。
 *
 * @responsibility 頼まれた行き先へ焦点を移す。対話の背後にあってまだ移せない行き先は覚えておき、対話が閉じた後に、開く前の操作が焦点を受けられなければそこへ移す。
 * @trace ARCH-000003
 */

/** 対話が開いていて、まだ移せない行き先。閉じる動きの途中も、背後は焦点を受けない。 */
let waiting: HTMLElement | SVGElement | undefined;
const covered = () => document.querySelector("dialog:modal") !== null;
/** 焦点を移す。Tab で入らない領域も、処理からは受ける。 */
export function take(el: HTMLElement | SVGElement): void {
  el.focus({ preventScroll: true });
  if (document.activeElement !== el && !el.hasAttribute("tabindex")) {
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }
  if (document.activeElement !== el && covered()) waiting = el;
}
/** 対話が閉じた後の焦点。開く前の操作（origin）へ戻し、受けられなければ、その間に頼まれた行き先へ移す。 */
export function resume(origin: Element | null): void {
  // 操作のない所から開いたときは、文書の本体になっている。戻る先としない。
  if (
    origin instanceof HTMLElement &&
    origin.isConnected &&
    origin !== document.body
  ) {
    origin.focus({ preventScroll: true });
    if (document.activeElement === origin) {
      // 外側の対話が残る間は、その背後への頼みを残す。
      if (!covered()) waiting = undefined;
      return;
    }
  }
  const next = waiting;
  waiting = undefined;
  if (next?.isConnected) take(next);
}
