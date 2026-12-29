/**
 * 表示領域の拡大・縮小・移動の操作。
 *
 * @responsibility ポインター・ホイール・キーの入力を座標計算へ結び、倍率と位置を保つ。中の内容は読まない。
 * @trace ARCH-000003
 */

import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { must } from "../../contracts/must.ts";
import { clampZoom, nextZoom } from "../../contracts/zoom.ts";
import {
  contentAt,
  fitScale,
  inset,
  maxScroll,
  type PanZoomView,
  type Point,
  pinch,
  placeAt,
  type Size,
  scaleRange,
  zoomAbout,
} from "./panzoom.ts";
/** 倍率の状態（百分率）。Zoom Control へそのまま渡す。 */
export type ZoomState = {
  value: number;
  min: number;
  max: number;
  fit: boolean;
};
/** 表示位置を外から操作する入口。対象を切り替えても、各対象の位置・倍率はそれぞれの入口が持つ。 */
export type PanZoomHandle = {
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
  /** 矢印キーで移動するか（依存図では項目間の移動に使うため false）。 */
  arrows?: boolean | undefined;
  /** 押した場所からは移動を始めない要素（選択の操作など）。 */
  ignore?: ((target: Element) => boolean) | undefined;
  /** 位置・倍率が変わったとき（保存・Zoom Control の表示に使う）。 */
  onChange?: ((view: PanZoomView, zoom: ZoomState) => void) | undefined;
};
const drag = 4;
/** 表示領域（スクロールする要素）に、ドラッグ・一本指の移動、二本指の拡縮、焦点中のホイール、ダブルクリック／ダブルタップ、＋／−・矢印キーを結び付ける。
 *  ページのスクロールとブラウザーの拡大を奪わないため、ホイールは表示領域に焦点があるときだけ拡縮し、Ctrl を伴うホイールはブラウザーに任せる。
 *  連続の拡縮はポインター・指の中心、ボタンとキーは表示の中央を基準にする。 */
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
  const pending = useRef<Point | null>(
    typeof o.initial === "object" ? [o.initial.x, o.initial.y] : null,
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
    return {
      ...latest.current.view,
      x: el?.scrollLeft ?? 0,
      y: el?.scrollTop ?? 0,
    };
  };
  const apply = (next: PanZoomView) => {
    pending.current = [next.x, next.y];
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
    apply(zoomAbout(read(), to, point, o.content, area, o.center));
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
    el.scrollLeft = p[0];
    el.scrollTop = p[1];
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
    o.onChange?.(read(), zoom);
  }, [view.scale, view.fit, r.min, r.max]);
  // 焦点中のホイールだけを拡縮に使う（ページのスクロールを奪わない）。
  // biome-ignore lint/correctness/useExhaustiveDependencies: 描き直す契機だけを依存に書く。ほかは実行時の最新値を読む
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (
        e.ctrlKey ||
        !el.contains(document.activeElement) ||
        !latest.current.o.content
      )
        return;
      e.preventDefault();
      const b = el.getBoundingClientRect(),
        factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
      zoomTo(read().scale * factor, [e.clientX - b.left, e.clientY - b.top]);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [viewport]);
  // ポインター。一本（マウスの左ボタン・一本指）は移動、二本指は拡縮。押した後に一定以上動いたら移動とし、その後のクリック（選択）を止める。
  const points = useRef(new Map<number, Point>());
  const gesture = useRef<{
    start: Point;
    scroll: Point;
    moved: boolean;
    two?: { distance: number; at: Point; scale: number };
  } | null>(null);
  const local = (e: { clientX: number; clientY: number }): Point => {
    const b = must(viewport.current).getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (o.ignore?.(e.target as Element) && e.pointerType === "mouse") return;
    points.current.set(e.pointerId, local(e));
    const el = must(viewport.current);
    if (points.current.size === 2 && o.content) {
      const [a, b] = [...points.current.values()] as [Point, Point],
        p = pinch(a, b),
        v = read();
      gesture.current = {
        start: p.center,
        scroll: [v.x, v.y],
        moved: true,
        two: {
          distance: p.distance,
          at: contentAt(v, p.center, o.content, latest.current.area, o.center),
          scale: v.scale,
        },
      };
    } else if (points.current.size === 1)
      gesture.current = {
        start: local(e),
        scroll: [el.scrollLeft, el.scrollTop],
        moved: false,
      };
  };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const g = gesture.current;
    if (!g || !points.current.has(e.pointerId)) return;
    points.current.set(e.pointerId, local(e));
    const el = must(viewport.current);
    if (g.two && points.current.size >= 2 && o.content) {
      const [a, b] = [...points.current.values()] as [Point, Point],
        p = pinch(a, b),
        rg = range();
      const to = clampZoom(
        (g.two.scale * p.distance) / g.two.distance,
        rg.min,
        rg.max,
      );
      const [x, y] = placeAt(
        g.two.at,
        p.center,
        to,
        o.content,
        latest.current.area,
        o.center,
      );
      apply({ x, y, scale: to, fit: false });
      return;
    }
    const p = local(e),
      dx = p[0] - g.start[0],
      dy = p[1] - g.start[1];
    if (!g.moved && Math.hypot(dx, dy) < drag) return;
    if (!g.moved) {
      g.moved = true;
      el.setPointerCapture(e.pointerId);
    }
    el.scrollLeft = g.scroll[0] - dx;
    el.scrollTop = g.scroll[1] - dy;
  };
  const end = (e: PointerEvent<HTMLElement>) => {
    points.current.delete(e.pointerId);
    const g = gesture.current;
    if (g?.moved) {
      // 移動の直後のクリックで項目を選ばない。
      const stop = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(
        () => window.removeEventListener("click", stop, { capture: true }),
        0,
      );
      if (latest.current.view.fit) setView((v) => ({ ...v, fit: false }));
      o.onChange?.(read(), zoom);
    }
    // 二本指の一方を離したら、残った指で移動を続ける（離した瞬間に位置を飛ばさない）。
    const rest = [...points.current.values()][0],
      el = viewport.current;
    gesture.current =
      rest && el
        ? { start: rest, scroll: [el.scrollLeft, el.scrollTop], moved: true }
        : null;
  };
  // ダブルクリック・ダブルタップで原寸と全体表示を切り替える（基準はその点）。
  const onDoubleClick = (e: {
    clientX: number;
    clientY: number;
    target: EventTarget;
  }) => {
    if (o.ignore?.(e.target as Element)) return;
    if (Math.abs(read().scale - 1) < 0.005) fit();
    else zoomTo(1, local(e));
  };
  const tap = useRef(0);
  const onPointerUp = (e: PointerEvent<HTMLElement>) => {
    const moved = !!gesture.current?.moved;
    end(e);
    if (e.pointerType === "touch" && !moved) {
      const now = e.timeStamp;
      if (now - tap.current < 300) {
        tap.current = 0;
        onDoubleClick(e);
      } else tap.current = now;
    }
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== viewport.current || e.altKey || e.ctrlKey || e.metaKey)
      return;
    const el = must(viewport.current);
    if (e.key === "+" || e.key === "=") handle.step(1);
    else if (e.key === "-") handle.step(-1);
    else if (o.arrows && e.key.startsWith("Arrow")) {
      const d = e.shiftKey ? 160 : 40;
      el.scrollLeft +=
        e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0;
      el.scrollTop += e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0;
    } else return;
    e.preventDefault();
  };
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
    events: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: end,
      onDoubleClick,
      onKeyDown,
    },
  };
}
