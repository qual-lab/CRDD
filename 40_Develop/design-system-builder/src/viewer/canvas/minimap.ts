/**
 * 全体の中の、いま見ている所。
 *
 * @responsibility まとまりと項目の位置を小さく示し、押した所へ移す。描くのは四角だけ。
 * @trace ARCH-000003
 */
import { create } from "../common/dom.ts";
import { fitTo, type Point, type Rect, type Size } from "./view.ts";

export function minimap(parent: Element, go: (to: Point) => void) {
  const box = create("canvas", parent, {
      className: "cvMap",
      width: 200,
      height: 132,
      title: "全体の中の、いま見ている所。押すと移る",
    }),
    size: Size = { width: 200, height: 132 };
  box.setAttribute("aria-hidden", "true");
  // 自身が引く操作を持つ。下の面はつかまない。
  box.dataset.drag = "true";
  let all: Rect = { x: 0, y: 0, width: 1, height: 1 };
  const at = (e: PointerEvent) => {
    const v = fitTo(all, size, 1, 6),
      r = box.getBoundingClientRect();
    go({
      x: (((e.clientX - r.x) * size.width) / r.width - v.x) / v.scale,
      y: (((e.clientY - r.y) * size.height) / r.height - v.y) / v.scale,
    });
  };
  box.onclick = (e) => e.stopPropagation();
  box.onpointerdown = (e) => {
    if (e.button) return;
    box.setPointerCapture(e.pointerId);
    at(e);
  };
  box.onpointermove = (e) => {
    if (box.hasPointerCapture(e.pointerId)) at(e);
  };
  return {
    draw(
      whole: Rect,
      groups: Iterable<Rect>,
      cells: Iterable<readonly [Rect, boolean]>,
      seen: Rect,
    ) {
      all = whole;
      // 全体が見えている間は、要らない。
      box.hidden =
        seen.x <= whole.x &&
        seen.y <= whole.y &&
        seen.x + seen.width >= whole.x + whole.width &&
        seen.y + seen.height >= whole.y + whole.height;
      if (box.hidden) return;
      const c = box.getContext("2d"),
        v = fitTo(all, size, 1, 6);
      if (!c) return;
      const put = (r: Rect) =>
        [
          r.x * v.scale + v.x,
          r.y * v.scale + v.y,
          Math.max(1.5, r.width * v.scale),
          Math.max(1.5, r.height * v.scale),
        ] as const;
      c.clearRect(0, 0, size.width, size.height);
      c.fillStyle = "#dfe7f1";
      for (const r of groups) c.fillRect(...put(r));
      for (const [r, on] of cells) {
        c.fillStyle = on ? "#b04a00" : "#7f97b4";
        c.fillRect(...put(r));
      }
      c.strokeStyle = "#164dad";
      c.lineWidth = 1.5;
      c.strokeRect(...put(seen));
    },
  };
}
