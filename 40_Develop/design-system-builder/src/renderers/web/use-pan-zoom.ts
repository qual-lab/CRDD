/**
 * 表示領域の拡大・縮小・移動の操作。
 *
 * @responsibility つかんで動かす操作（hand）を、スクロールする要素の位置と倍率へ結び、それを保つ。中の内容は読まない。
 * @trace ARCH-000003
 */

import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { clampZoom, nextZoom } from "../../contracts/zoom.ts";
import { type Carry, hand } from "./hand.ts";
import {
  carried,
  fitScale,
  inset,
  maxScroll,
  type PanZoomView,
  type Point,
  type Size,
  scaleRange,
} from "./panzoom.ts";
/** 倍率の状態（百分率）。Zoom Control へそのまま渡す。 */
export type ZoomState = {
  value: number;
  min: number;
  max: number;
  fit: boolean;
};
/** 表示位置を外から操作する入口。対象を切り替えても、各対象の位置・倍率はそれぞれの入口が持つ。 */
type PanZoomHandle = {
  zoomTo: (percent: number) => void;
  step: (direction: 1 | -1) => void;
  fit: () => void;
  actual: () => void;
  view: () => PanZoomView;
  restore: (view: PanZoomView) => void;
};
type Options = {
  /** 内容の原寸。未確定（読込中など）は null。 */
  content: Size | null;
  /** 倍率の範囲（百分率）。全体表示がこれより小さいときは全体表示を下限にする。 */
  min: number;
  max: number;
  /** 全体表示で許す最大の倍率（百分率）。 */
  fitCap: number;
  /** 内容が表示領域より小さいときに中央へ置くか。 */
  center: boolean;
  /** 最初の表示。保存した位置があればそれを使う。 */
  initial?: PanZoomView | "fit" | undefined;
  /** 全体表示の計算に使う表示領域の大きさ（余白や最小の高さを利用側が決める）。 */
  fitArea?: ((viewport: Size) => Size) | undefined;
  /** 操作を受け取るか。 */
  active: boolean;
  /** 倍率が変わったとき（Zoom Control の表示に使う）。 */
  onChange?: ((zoom: ZoomState) => void) | undefined;
};
/** 続けて押すと、その項目の操作になるもの。 */
const pressed = "button,a[href],label,[data-press]";
/** 倍率と位置を、操作と表示へ結ぶ。移動のホイールは、ブラウザーの送りに任せる。
 *  動かしている間は送りの位置だけを変え、中身を描き直さない。 */
export function usePanZoom(
  viewport: RefObject<HTMLElement | null>,
  o: Options,
) {
  const [area, measure] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<PanZoomView>(() =>
    typeof o.initial === "object"
      ? o.initial
      : { x: 0, y: 0, scale: 1, fit: true },
  );
  /** 決めた後、まだ描いていない表示。 */
  const pending = useRef<PanZoomView | null>(
    typeof o.initial === "object" ? o.initial : null,
  );
  const latest = useRef({ o, area, view });
  latest.current = { o, area, view };
  const fitOf = useCallback(() => {
    const { o, area } = latest.current;
    return o.content
      ? fitScale(o.content, o.fitArea ? o.fitArea(area) : area, o.fitCap / 100)
      : 1;
  }, []);
  const range = () => {
    const s = scaleRange(
      fitOf(),
      latest.current.o.min / 100,
      latest.current.o.max / 100,
    );
    return s;
  };
  const read = (): PanZoomView => {
    const el = viewport.current;
    if (pending.current) return pending.current;
    return {
      ...latest.current.view,
      x: el?.scrollLeft ?? 0,
      y: el?.scrollTop ?? 0,
    };
  };
  const apply = (next: PanZoomView) => {
    pending.current = next;
    setView(next);
  };
  const centerPoint = (): Point => [
    latest.current.area.width / 2,
    latest.current.area.height / 2,
  ];
  const zoomTo = (scale: number, point = centerPoint()) => {
    const { o, area } = latest.current;
    if (!o.content) return;
    const r = range(),
      to = clampZoom(scale, r.min, r.max);
    apply(carried(read(), to, point, point, o.content, area, o.center));
  };
  const fit = () => {
    const { o, area } = latest.current;
    if (!o.content) return;
    const s = fitOf(),
      w = o.content.width * s,
      h = o.content.height * s;
    apply({
      x: o.center ? Math.max(0, (w - area.width) / 2) : 0,
      y: o.center ? Math.max(0, (h - area.height) / 2) : 0,
      scale: s,
      fit: true,
    });
  };
  const handle: PanZoomHandle = {
    zoomTo: (p) => zoomTo(p / 100),
    step: (d) => {
      const r = range();
      zoomTo(nextZoom(read().scale * 100, d, r.min * 100, r.max * 100) / 100);
    },
    fit,
    actual: () => zoomTo(1),
    view: read,
    restore: (v) => apply(v),
  };
  // 表示領域の大きさ。全体表示の間は大きさが変わるたびに全体表示をやり直す。
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const ro = new ResizeObserver(() =>
      measure((m) =>
        m.width === el.clientWidth && m.height === el.clientHeight
          ? m
          : { width: el.clientWidth, height: el.clientHeight },
      ),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewport]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 描き直す契機だけを依存に書く。ほかは実行時の最新値を読む
  useLayoutEffect(() => {
    if (view.fit && o.content && area.width) fit();
  }, [area.width, area.height, o.content?.width, o.content?.height]);
  // 倍率を変えた後、描き直した大きさに合わせて位置を置く。
  useLayoutEffect(() => {
    const el = viewport.current,
      p = pending.current;
    // 中身の大きさが決まるまでは、置く位置を残しておく。
    if (!el || !p || !o.content) return;
    pending.current = null;
    el.scrollLeft = p.x;
    el.scrollTop = p.y;
  });
  const r = range(),
    zoom: ZoomState = {
      value: view.scale * 100,
      min: r.min * 100,
      max: r.max * 100,
      fit: view.fit,
    };
  // biome-ignore lint/correctness/useExhaustiveDependencies: 描き直す契機だけを依存に書く。ほかは実行時の最新値を読む
  useEffect(() => {
    o.onChange?.(zoom);
  }, [view.scale, view.fit, r.min, r.max]);
  const tool = useRef<ReturnType<typeof hand> | null>(null),
    usable = !!o.content && o.active;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 結び直す契機だけを依存に書く。ほかは実行時の最新値を読む
  useEffect(() => {
    const el = viewport.current;
    if (!el || !usable) return;
    /** つかんだときの表示。放すまで、この表示から計算する。 */
    let from: PanZoomView | undefined;
    const take = (at: Point): Carry => {
      const was = read();
      let scaled = !!pending.current;
      from = was;
      return (to, ratio) => {
        const { o, area } = latest.current,
          { min, max } = range(),
          scale = clampZoom(was.scale * ratio, min, max);
        if (!o.content) return 1;
        const next = carried(was, scale, at, to, o.content, area, o.center);
        scaled ||= scale !== was.scale;
        if (scaled) apply(next);
        else {
          el.scrollLeft = next.x;
          el.scrollTop = next.y;
        }
        return scale / was.scale;
      };
    };
    tool.current = hand(el, {
      take,
      settle: () => {
        const now = read();
        if (from?.fit && (now.x !== from.x || now.y !== from.y))
          setView((v) => ({ ...v, fit: false }));
      },
      step: handle.step,
      fit,
      actual: handle.actual,
      twice: (at, path) => {
        if (path.some((x) => x.matches(pressed))) return;
        if (Math.abs(read().scale - 1) < 0.005) fit();
        else zoomTo(1, at);
      },
      wheel: "Zoom",
    });
    return () => {
      tool.current?.stop();
      tool.current = null;
    };
  }, [viewport, usable]);
  const key = useCallback((e: KeyboardEvent) => !!tool.current?.key(e), []);
  const s = view.scale,
    c = o.content ?? { width: 0, height: 0 },
    w = c.width * s,
    h = c.height * s;
  const layout = {
    stage: {
      width: Math.max(w, o.center ? area.width : 0),
      height: Math.max(h, o.center ? area.height : 0),
    },
    offset: [
      inset(w, area.width, o.center),
      inset(h, area.height, o.center),
    ] as Point,
    size: { width: w, height: h },
    scroll: { x: maxScroll(w, area.width), y: maxScroll(h, area.height) },
  };
  return {
    handle,
    zoom,
    view,
    layout,
    area,
    key,
  };
}
