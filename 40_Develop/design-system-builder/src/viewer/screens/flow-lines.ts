/**
 * 図の要素の間に引く、向きのある線。
 *
 * @responsibility 置いた要素の位置から線を引き、大きさが変われば引き直す。何と何を結ぶかは決めない。
 * @trace ARCH-000003
 */
import type { Grade } from "../../flow/model.ts";

export type Line = {
  from: Element;
  to: Element;
  grade: Grade;
  /** 選んだ場面の線か。何も選んでいなければ省く。 */
  on?: boolean;
  /** 共通の規則からの線か。 */
  shared?: boolean;
};
const svg = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  parent: Element,
  attrs: Readonly<Record<string, string>>,
): SVGElementTagNameMap[K] => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent.append(e);
  return e;
};
export function lines(board: HTMLElement, list: readonly Line[]): void {
  const paper = svg("svg", board, {
    class: "flowLines",
    "aria-hidden": "true",
  });
  const draw = () => {
    paper.replaceChildren();
    paper.setAttribute("width", "0");
    paper.setAttribute("height", "0");
    const area = board.getBoundingClientRect(),
      defs = svg("defs", paper, {});
    paper.setAttribute("width", String(board.scrollWidth));
    paper.setAttribute("height", String(board.scrollHeight));
    for (const n of ["", "on"])
      svg(
        "path",
        svg("marker", defs, {
          id: `flowArrow${n}`,
          viewBox: "0 0 8 8",
          refX: "7",
          refY: "4",
          markerWidth: "10",
          markerHeight: "10",
          markerUnits: "userSpaceOnUse",
          orient: "auto-start-reverse",
          class: n,
        }),
        { d: "M0 0 8 4 0 8z" },
      );
    const used = new Map<Element, number>(),
      at = (e: Element) => {
        const r = e.getBoundingClientRect(),
          n = used.get(e) ?? 0;
        used.set(e, n + 1);
        return {
          left: r.left - area.left + board.scrollLeft,
          right: r.right - area.left + board.scrollLeft,
          // 同じ所へ集まる線は、少しずつずらす。
          y:
            r.top +
            r.height / 2 -
            area.top +
            board.scrollTop +
            (n % 5) * 5 -
            10,
        };
      };
    for (const { from, to, grade, on, shared } of list) {
      const a = at(from),
        b = at(to);
      let d: string;
      if (a.right <= b.left) {
        const m = Math.max(18, (b.left - a.right) / 2);
        d = `M${a.right} ${a.y}C${a.right + m} ${a.y} ${b.left - m} ${b.y} ${b.left} ${b.y}`;
      } else if (b.right <= a.left) {
        const m = Math.max(18, (a.left - b.right) / 2);
        d = `M${a.left} ${a.y}C${a.left - m} ${a.y} ${b.right + m} ${b.y} ${b.right} ${b.y}`;
      } else {
        const x = Math.max(a.right, b.right),
          m = 26 + Math.min(40, Math.abs(b.y - a.y) / 8);
        d = `M${a.right} ${a.y}C${x + m} ${a.y} ${x + m} ${b.y} ${b.right} ${b.y}`;
      }
      svg("path", paper, {
        d,
        class: `flowLine ${grade}${shared ? " shared" : ""}${on === undefined ? "" : on ? " on" : " off"}`,
        "marker-end": `url(#flowArrow${on ? "on" : ""})`,
      });
    }
  };
  new ResizeObserver(draw).observe(board);
  void document.fonts.ready.then(draw);
}
