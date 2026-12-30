/**
 * @packageDocumentation
 * @responsibility 対話が閉じた後の焦点が、開く前の操作、頼まれた行き先の順に決まり、重ねた対話の間も頼みを失わず、閉じ終えた後に古い頼みを残さないことを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 処理から頼む焦点の移動
 * @boundary メモリ内。文書は、焦点と対話の有無だけを持つ代わりの値にする
 */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { resume, take } from "../../src/renderers/web/built-in/focus.ts";

/** 開いている対話の数。背後の要素は、0になるまで焦点を受けない。 */
let open = 0;
class Fake {
  isConnected = true;
  disabled = false;
  tabIndex = 0;
  readonly level: number;
  constructor(level = 0) {
    this.level = level;
  }
  hasAttribute() {
    return true;
  }
  focus() {
    if (this.isConnected && !this.disabled && this.level >= open)
      page.activeElement = this;
  }
}
const body = new Fake(),
  page = {
    body,
    activeElement: body,
    querySelector: () => (open ? body : null),
  };
const kept = [globalThis.document, globalThis.HTMLElement] as const;
Object.assign(globalThis, { document: page, HTMLElement: Fake });
afterEach(() => {
  open = 0;
  resume(null);
  page.activeElement = body;
});
test.after(() => {
  Object.assign(globalThis, { document: kept[0], HTMLElement: kept[1] });
});
const at = (x: Fake) => x as unknown as HTMLElement,
  /** 一番上の対話を閉じ、焦点を決める。 */
  close = (origin: Fake) => {
    open--;
    page.activeElement = body;
    resume(at(origin));
  };

test("開いた操作が受けられれば、頼みがあってもそこへ戻す", () => {
  const origin = new Fake(),
    asked = new Fake();
  open = 1;
  take(at(asked));
  close(origin);
  assert.equal(page.activeElement, origin);
  // 頼みは残らない。
  origin.isConnected = false;
  open = 1;
  close(origin);
  assert.equal(page.activeElement, body);
});
test("開いた操作が消えた・使えない・もともとないときは、頼まれた行き先へ移す", () => {
  const gone = new Fake(),
    off = new Fake();
  gone.isConnected = false;
  off.disabled = true;
  for (const origin of [gone, off, body]) {
    const asked = new Fake();
    open = 1;
    take(at(asked));
    assert.equal(page.activeElement, body, "閉じるまで移さない");
    close(origin);
    assert.equal(page.activeElement, asked);
    page.activeElement = body;
  }
});
test("重ねた対話では、内側を閉じても、外側の背後への頼みを残す", () => {
  const inner = new Fake(1),
    outer = new Fake(),
    asked = new Fake();
  open = 2;
  take(at(asked));
  close(inner);
  assert.equal(page.activeElement, inner);
  outer.isConnected = false;
  close(outer);
  assert.equal(page.activeElement, asked);
});
test("頼んだ行き先も消えていれば、移さない", () => {
  const asked = new Fake();
  open = 1;
  take(at(asked));
  asked.isConnected = false;
  close(body);
  assert.equal(page.activeElement, body);
});
