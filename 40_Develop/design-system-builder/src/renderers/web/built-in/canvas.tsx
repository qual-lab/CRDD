/**
 * 組み込みの、広い中身を動かして見る領域（@Region の Canvas）。
 *
 * @responsibility 中身を原寸の大きさで受け取り、倍率に合わせて描いて、移動と拡大・縮小の操作を結び付ける。中身の意味と、倍率の操作の見た目は持たない。
 * @trace ARCH-000003
 */
import {
  createElement,
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import type { PanZoomView } from "../panzoom.ts";
import { usePanZoom } from "../use-pan-zoom.ts";
import type { RegionProps } from "./region.tsx";
import { afterward, attributesOf, keyed, useElement } from "./shared.ts";

export type CanvasProps = {
  contentWidth?: number | undefined;
  contentHeight?: number | undefined;
  zoomMin?: number | undefined;
  zoomMax?: number | undefined;
  fitMax?: number | undefined;
  centered?: boolean | undefined;
  purpose?: string | undefined;
  arrows?: boolean | undefined;
  start?: readonly number[] | undefined;
  spare?: number | undefined;
  onView?:
    | ((x: number, y: number, scale: number, fit: boolean) => void)
    | undefined;
  onZoom?:
    | ((value: number, min: number, max: number, fit: boolean) => void)
    | undefined;
  onEnter?: (() => void) | undefined;
};
const viewOf = ([x = 0, y = 0, scale = 1, fit = 0]: readonly number[]) =>
  ({ x, y, scale, fit: fit > 0 }) satisfies PanZoomView;
export function Canvas(p: RegionProps & CanvasProps) {
  const {
      contentWidth: width = 0,
      contentHeight: height = 0,
      centered = false,
      spare = 0,
    } = p,
    { at, attach } = useElement<HTMLElement>(undefined, {}),
    known = width > 0 && height > 0,
    pz = usePanZoom(at, {
      content: known ? { width, height } : null,
      min: p.zoomMin ?? 25,
      max: p.zoomMax ?? 200,
      fitCap: p.fitMax ?? 100,
      center: centered,
      arrows: p.arrows ?? false,
      initial: p.start && viewOf(p.start),
      fitArea: spare
        ? (v) => ({
            width: v.width - spare,
            height: Math.max(140, v.height - spare),
          })
        : undefined,
      ignore: (t) => {
        const own = t.closest("button,a[href],input,select,textarea,label");
        return !!own && !!at.current?.contains(own) && own !== at.current;
      },
      onChange: (v, z) => {
        afterward(() => p.onView?.(v.x, v.y, v.scale, v.fit));
        afterward(() => p.onZoom?.(z.value, z.min, z.max, z.fit));
      },
    }),
    { layout, view, events } = pz,
    latest = useRef(pz.handle);
  useLayoutEffect(() => {
    latest.current = pz.handle;
  });
  useImperativeHandle(p.ref as Ref<object> | undefined, () => {
    const el = () => at.current as HTMLElement;
    return {
      focus: () => el().focus({ preventScroll: true }),
      measure: () => {
        const b = el().getBoundingClientRect();
        return [b.x, b.y, b.width, b.height];
      },
      reveal: () =>
        el().scrollIntoView({ block: "nearest", inline: "nearest" }),
      scrollTo: (x: number, y: number) => el().scrollTo(x, y),
      scrolled: () => [el().scrollLeft, el().scrollTop],
      zoomTo: (value: number) => latest.current.zoomTo(value),
      step: (by: number) => latest.current.step(by < 0 ? -1 : 1),
      fit: () => latest.current.fit(),
      actual: () => latest.current.actual(),
      view: () => {
        const v = latest.current.view();
        return [v.x, v.y, v.scale, v.fit ? 1 : 0];
      },
      restore: (v: readonly number[]) => latest.current.restore(viewOf(v)),
      center: (x: number, y: number) => {
        const box = el(),
          { scale } = latest.current.view();
        box.scrollTo(
          x * scale - box.clientWidth / 2,
          y * scale - box.clientHeight / 2,
        );
      },
    };
  }, [at]);
  const { width: across, height: down } = pz.area,
    measured = useRef(p.onMeasure);
  useLayoutEffect(() => {
    measured.current = p.onMeasure;
  });
  useLayoutEffect(() => {
    if (across) afterward(() => measured.current?.(across, down));
  }, [across, down]);
  const idle = p.disabled || !known,
    look = attributesOf(p, "Region", "ui-region ui-canvas");
  return createElement(
    "div",
    {
      ...look,
      ref: attach,
      "aria-roledescription": p.purpose,
      role: p.label || look["aria-labelledby"] ? "region" : undefined,
      tabIndex: p.disabled ? -1 : 0,
      ...(idle
        ? {}
        : {
            ...events,
            onKeyDown: keyed(p.onKey, !!p.ownKeys, events.onKeyDown as never),
          }),
      onScroll: p.onView
        ? () => {
            const v = latest.current.view();
            p.onView?.(v.x, v.y, v.scale, v.fit);
          }
        : undefined,
      onFocus: () => {
        p.onFocus?.();
        p.onEnter?.();
      },
      onPointerEnter: p.onEnter,
      onDragStart: (e: Event) => e.preventDefault(),
    },
    <div className="ui-canvas-stage" style={known ? layout.stage : undefined}>
      <div
        className="ui-canvas-map"
        style={
          known
            ? {
                left: layout.offset[0],
                top: layout.offset[1],
                width,
                height,
                transform: `scale(${view.scale})`,
              }
            : { position: "static" }
        }
      >
        {p.children}
      </div>
    </div>,
  );
}
