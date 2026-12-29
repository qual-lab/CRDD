/**
 * 案内へ置く実物と、代表の場面。
 *
 * @responsibility 案内の場面と部品の見本を同じ方法で置き、幅に合わせた縮小と、範囲の囲みを受け持つ。何を置くかは案内の JSON が決める。
 * @trace ARCH-000003
 */

import { samples } from "@product/samples";
import {
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Use } from "../../contracts/guide.ts";
import { must } from "../../contracts/must.ts";
import type { Find, Patch } from "../../contracts/sample.ts";
import { guide, scenes } from "./guide.ts";
import type { Settings, Watch } from "./sample.tsx";
import { type Mode, useBrand } from "./system.ts";
import { found } from "./variants.tsx";

export function Placed({
  use,
  c,
  set,
  watch,
}: {
  use: Use;
  c?: Settings;
  set?: Patch;
  watch?: Watch | undefined;
}) {
  const s = must(
      use.scene === undefined ? samples[use.part] : scenes[use.scene],
    ),
    // 同じ値を渡し直して、操作した後の値を戻さない。
    given = JSON.stringify({ ...use.set, ...set }),
    [kept, keep] = useState({ given, value: JSON.parse(given) as Patch });
  if (kept.given !== given) keep({ given, value: JSON.parse(given) as Patch });
  if (use.card) return s.Card && <s.Card />;
  return (
    s.Place && (
      <s.Place c={{ ...use.choices, ...c }} set={kept.value} watch={watch} />
    )
  );
}
/** 決めた幅で描いた場面を、置き場所の幅に合わせて縮める。 */
export function Fit({
  width,
  height,
  actual = false,
  over,
  children,
}: {
  width: number;
  height: number;
  actual?: boolean;
  /** 場面の上に重ねるもの。縮めた後の位置で描く。 */
  over?: (at: RefObject<HTMLDivElement | null>) => ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [scale, set] = useState(1);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([r]) => {
      if (r) set(Math.min(1, r.contentRect.width / width));
    });
    ro.observe(must(ref.current));
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={ref} className="stage-wrap">
      <div style={{ width, height, zoom: actual ? 1 : scale }}>{children}</div>
      {over?.(ref)}
    </div>
  );
}
type Box = { key: string; x: number; y: number; w: number; h: number };
/** 役割と名前で指した要素を、まとめて囲む。描かれていないものは囲まない。 */
export function Marks({
  root,
  list,
}: {
  root: RefObject<HTMLElement | null>;
  list: readonly { key: string; at: readonly Find[]; each?: boolean }[];
}) {
  const [boxes, set] = useState<readonly Box[]>([]),
    asked = JSON.stringify(list);
  useLayoutEffect(() => {
    const el = must(root.current),
      asks = JSON.parse(asked) as typeof list;
    let turn = 0;
    const read = () => {
        const base = el.getBoundingClientRect(),
          next = asks.flatMap(({ key, at, each }): Box[] => {
            const rects = at.flatMap((x) => {
                const hit = found(el, x);
                return hit?.checkVisibility()
                  ? [hit.getBoundingClientRect()]
                  : [];
              }),
              box = (l: readonly DOMRect[]): Box => {
                const x = Math.min(...l.map((r) => r.left)),
                  y = Math.min(...l.map((r) => r.top));
                return {
                  key,
                  x: x - base.left + el.scrollLeft,
                  y: y - base.top + el.scrollTop,
                  w: Math.max(...l.map((r) => r.right)) - x,
                  h: Math.max(...l.map((r) => r.bottom)) - y,
                };
              };
            return !rects.length
              ? []
              : each
                ? rects.map((r) => box([r]))
                : [box(rects)];
          });
        set((was) =>
          JSON.stringify(was) === JSON.stringify(next) ? was : next,
        );
      },
      later = () => {
        cancelAnimationFrame(turn);
        turn = requestAnimationFrame(read);
      },
      size = new ResizeObserver(later),
      change = new MutationObserver((l) => {
        if (l.some((x) => !(x.target as Element).closest?.(".stage-marks")))
          later();
      });
    size.observe(el);
    if (el.firstElementChild) size.observe(el.firstElementChild);
    change.observe(el, { childList: true, subtree: true, attributes: true });
    read();
    later();
    return () => {
      cancelAnimationFrame(turn);
      size.disconnect();
      change.disconnect();
    };
  }, [root, asked]);
  return (
    <div className="stage-marks" aria-hidden>
      {boxes.map((b) => (
        <i
          key={`${b.key}/${b.x}/${b.y}/${b.w}/${b.h}`}
          data-pin={b.key || undefined}
          style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
        />
      ))}
    </div>
  );
}
/** 代表の場面の寸法。部品の値ではなく、縮めて読むための枠。 */
export const sizeOf = (narrow: boolean) =>
  narrow ? { width: 360, height: 730 } : { width: 1120, height: 620 };
/** 選択中のブランドで描く代表の場面。marked は、囲む範囲。 */
export function Stage({
  mode,
  narrow = false,
  marked,
}: {
  mode: Mode;
  narrow?: boolean;
  marked?: readonly Find[] | undefined;
}) {
  const brand = useBrand(),
    { hero } = guide;
  if (!hero) return null;
  return (
    <Fit
      {...sizeOf(narrow)}
      over={(at) =>
        marked && (
          <Marks root={at} list={[{ key: "", at: marked, each: true }]} />
        )
      }
    >
      <div className="system stage-scene" data-brand={brand} data-mode={mode}>
        <Placed use={hero.use} c={narrow ? { ...hero.narrow } : {}} />
      </div>
    </Fit>
  );
}
