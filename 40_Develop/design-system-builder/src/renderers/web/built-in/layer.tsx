/**
 * 起点の範囲と、最前面に出す領域の共通の動作。
 *
 * @responsibility 起点となる実要素を見つけ、浮く領域を起点と画面の端に合わせて置き、閉じる操作と焦点の戻りを扱う。開閉の条件と、閉じた後の応答は定義が持つ。
 * @trace ARCH-000003
 */
import {
  Fragment,
  type ReactNode,
  type Ref,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import { useDescription, useExpanded, useTarget } from "../target.ts";

/** 起点の ID → 実要素。起点は自身の要素を持たないため、ここで引き当てる。 */
const points = new Map<string, HTMLElement>();
const pointOf = (id: string | undefined): HTMLElement | undefined =>
  id === undefined
    ? undefined
    : (points.get(id) ?? document.getElementById(id) ?? undefined);
type TargetProps = {
  ref?: Ref<never> | undefined;
  id?: string | undefined;
  describedBy?: string | undefined;
  expanded?: boolean | undefined;
  controls?: string | undefined;
  onPoint?: ((on: boolean) => void) | undefined;
  onReach?: ((on: boolean) => void) | undefined;
  children?: ReactNode;
};
/** 差し込まれた中身を、包む要素を足さずに起点にする。 */
export function Target(p: TargetProps) {
  const [held, target] = useTarget(),
    now = useRef({ target, p }),
    { id, describedBy, expanded, controls } = p,
    found = useRef<HTMLElement | null>(null),
    heard = !!(p.onPoint || p.onReach);
  useLayoutEffect(() => {
    now.current = { target, p };
  });
  useImperativeHandle(p.ref as Ref<object> | undefined, () => ({
    focus: () => now.current.target?.focus({ preventScroll: true }),
  }));
  useLayoutEffect(() => {
    if (id === undefined || !target) return;
    points.set(id, target);
    return () => {
      if (points.get(id) === target) points.delete(id);
    };
  }, [id, target]);
  useDescription(target, describedBy);
  useExpanded(
    expanded === undefined ? null : target,
    !!expanded,
    controls ?? "",
  );
  useEffect(() => {
    if (!target || !heard) return;
    const point = (on: boolean) => now.current.p.onPoint?.(on),
      reach = (on: boolean) => now.current.p.onReach?.(on),
      enter = (e: PointerEvent) => {
        if (e.pointerType !== "touch") point(true);
      },
      leave = () => point(false),
      blur = () => reach(false),
      shown = () => {
        if (target.matches(":focus-visible")) reach(true);
      },
      // 重なった画面を閉じて焦点が戻っただけのときは、届いたことにしない。
      arrive = (e: FocusEvent) => {
        const from =
          e.relatedTarget instanceof Element
            ? e.relatedTarget.closest("dialog")
            : null;
        if (!from || from.contains(target)) shown();
      };
    target.addEventListener("pointerenter", enter);
    target.addEventListener("focus", arrive);
    target.addEventListener("pointerleave", leave);
    target.addEventListener("blur", blur);
    // 表示と同時に焦点を受けた対象は、focus の通知より後に見つかる。
    if (
      found.current !== target &&
      target.ownerDocument.activeElement === target
    )
      shown();
    found.current = target;
    return () => {
      target.removeEventListener("pointerenter", enter);
      target.removeEventListener("focus", arrive);
      target.removeEventListener("pointerleave", leave);
      target.removeEventListener("blur", blur);
      point(false);
      reach(false);
    };
  }, [target, heard]);
  return <Fragment ref={held}>{p.children}</Fragment>;
}
type Dismissed = "Escape" | "Outside" | "Moved" | "Back";
export type Floating = {
  open?: boolean | undefined;
  anchor?: string | undefined;
  align?: "Start" | "Center" | "End" | undefined;
  delay?: number | undefined;
  onDismiss?: ((why: Dismissed) => void) | undefined;
};
/** 起点の外の向き。下に入らず、上のほうが広いときだけ上に置く。 */
function place(
  box: HTMLElement,
  from: HTMLElement,
  align: "Start" | "Center" | "End",
): void {
  const css = getComputedStyle(box),
    size = (name: string) => parseFloat(css.getPropertyValue(name)) || 0,
    gap = size("--anchor-offset"),
    edge = size("--edge-margin"),
    a = from.getBoundingClientRect(),
    bottom = innerHeight - a.bottom - gap - edge,
    top = a.top - gap - edge,
    // 高さの上限は、画面に残る高さと指定の小さい方。送った位置を失わないよう、測る前に戻す。
    old = box.style.maxHeight;
  box.style.removeProperty("max-height");
  const given = getComputedStyle(box).maxHeight,
    limit =
      given === "none"
        ? Infinity
        : parseFloat(given) * (given.endsWith("%") ? innerHeight / 100 : 1);
  box.style.maxHeight = old;
  // 幅も、画面の両端に間を残す。
  box.style.removeProperty("max-width");
  box.style.maxWidth = `min(${getComputedStyle(box).maxWidth.replace("none", "100vw")}, ${innerWidth - 2 * edge}px)`;
  const above = Math.min(box.scrollHeight, limit) > bottom && top > bottom;
  box.style.maxHeight = `${Math.min(limit, Math.max(0, above ? top : bottom))}px`;
  const wide = box.offsetWidth,
    x =
      align === "End"
        ? a.right - wide
        : align === "Start"
          ? a.left
          : a.left + (a.width - wide) / 2;
  box.style.left = `${Math.max(edge, Math.min(innerWidth - wide - edge, x))}px`;
  box.style.top = `${above ? a.top - box.offsetHeight - gap : a.bottom + gap}px`;
}
/** 一度に一つだけ出す説明の、いま出しているもの。 */
const shown = new WeakMap<Document, () => void>();
/** 起点に合わせて浮かせる。passing は、触れている間だけ出す説明で、ほかの操作が起きると閉じる。 */
export function useFloating(
  at: RefObject<HTMLElement | null>,
  p: Floating,
  passing: boolean,
  /** 大きさの上限の指定。変わったら置き直す。 */
  limit: unknown,
): void {
  const { open = true, anchor, align = "End", delay = 0 } = p,
    heard = useRef(p.onDismiss);
  useLayoutEffect(() => {
    heard.current = p.onDismiss;
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: 上限の指定が変わったら置き直す
  useLayoutEffect(() => {
    const box = at.current,
      from = open ? pointOf(anchor) : undefined;
    if (!box || !from) return;
    const doc = box.ownerDocument,
      dismiss = (why: Dismissed) => heard.current?.(why),
      hide = () => {
        if (box.isConnected && box.matches(":popover-open")) box.hidePopover();
      },
      put = () => place(box, from, align);
    if (passing) {
      shown.get(doc)?.();
      const cancel = () => {
          clearTimeout(timer);
          hide();
          dismiss("Moved");
        },
        timer = window.setTimeout(() => {
          if (
            !from.isConnected ||
            !from.offsetWidth ||
            !from.matches(":hover,:focus-visible")
          )
            return dismiss("Moved");
          box.showPopover();
          put();
        }, delay),
        moved = () => dismiss("Moved"),
        names = ["scroll", "resize", "pointerdown", "keydown", "click", "blur"];
      shown.set(doc, cancel);
      for (const x of names) window.addEventListener(x, moved, true);
      return () => {
        if (shown.get(doc) === cancel) shown.delete(doc);
        clearTimeout(timer);
        for (const x of names) window.removeEventListener(x, moved, true);
        hide();
      };
    }
    const within = (e: Event) =>
        e.target instanceof Node &&
        (box.contains(e.target) || from.contains(e.target)),
      outside = (e: Event) => {
        if (!within(e)) dismiss("Outside");
      },
      leave = (e: KeyboardEvent) => {
        // 中に開いた別の領域があれば、そちらだけを閉じる。
        if (
          e.key !== "Escape" ||
          box.querySelector(":popover-open:not([role=tooltip])")
        )
          return;
        e.stopPropagation();
        e.preventDefault();
        dismiss("Escape");
      },
      moved = (e: Event) => {
        if (!(e.target instanceof Node && box.contains(e.target))) put();
      },
      seen = new ResizeObserver(put);
    box.showPopover();
    put();
    seen.observe(box);
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("focusin", outside, true);
    doc.addEventListener("keydown", leave, true);
    window.addEventListener("resize", put);
    window.addEventListener("scroll", moved, true);
    return () => {
      seen.disconnect();
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("focusin", outside, true);
      doc.removeEventListener("keydown", leave, true);
      window.removeEventListener("resize", put);
      window.removeEventListener("scroll", moved, true);
      hide();
    };
  }, [open, anchor, align, delay, passing, limit]);
}
