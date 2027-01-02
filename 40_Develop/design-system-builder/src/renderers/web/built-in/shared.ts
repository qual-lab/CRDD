/**
 * 組み込みの要素に共通の、名前・説明・実寸・焦点の扱い。
 *
 * @responsibility 契約（contracts/built-in.ts）の共通の入力を、要素の属性と処理へ変える。
 * @trace ARCH-000003
 */
import {
  type ComponentType,
  type CSSProperties,
  type KeyboardEvent,
  type Ref,
  type RefCallback,
  type RefObject,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import type { Derived, Root } from "../appearance.ts";
import type { Kind } from "../bindings.ts";
import { take } from "./focus.ts";
import { type Look, surface } from "./surface.ts";

/** 生成したコードが、契約の入力と一緒に渡すもの。 */
export type Made = {
  /** 接続が使う要素の名前。 */
  name?: string | undefined;
  variant?: string | undefined;
  /** 中の入力の焦点の線を、この領域が描く。 */
  ringed?: boolean | undefined;
  /** 面の質感を描く処理。描く部品だけが渡す。 */
  material?: ComponentType<{ at: RefObject<HTMLElement | null> }> | undefined;
  /** 部品の根が持つ、局所変数・寸法・動き。 */
  look?: Root | undefined;
  /** 自身の属性のうち、data 属性で描くもの。 */
  marks?: Readonly<Record<`data-${string}`, string>> | undefined;
  /** 配置がその場で決めた値。 */
  appearance?: Look | undefined;
  /** 置いた側が、この部品の根へ重ねるもの。 */
  derived?: Derived | undefined;
  id?: string | undefined;
  /** この領域の、送りの棒の見た目。 */
  bars?: CSSProperties | undefined;
};
export type Common = Made & {
  label?: string | undefined;
  labelledBy?: string | undefined;
  describedBy?: string | undefined;
  current?: boolean | string | undefined;
  leftToRight?: boolean | undefined;
  decorative?: boolean | undefined;
  kind?: unknown;
  onMeasure?: ((width: number, height: number) => void) | undefined;
};
const joined = (...list: readonly (string | undefined)[]) =>
  list.filter(Boolean).join(" ") || undefined;
/** 種別。論理部位ごとに書いたものは、部位の名前を付けた属性にする。 */
function kindsOf(kind: unknown): Record<string, string> {
  const text = (x: unknown) => String(x).toLowerCase();
  if (kind === undefined || kind === null) return {};
  return typeof kind === "object"
    ? Object.fromEntries(
        Object.entries(kind).flatMap(([part, x]) =>
          x === undefined || x === null
            ? []
            : [[`data-kind-${part.toLowerCase()}`, text(x)]],
        ),
      )
    : { "data-kind": text(kind) };
}
/** どの要素にも付ける属性。 */
export function attributesOf(p: Common, kind: Kind, base = "") {
  const own = surface(p.appearance, kind),
    { style, ...data } = own,
    { chosen, ...look } = p.look ?? {},
    // 置いた側が指定した分は、最後に書く（同じ性質は、後に書いた値が効く）。
    { style: last, ...marks } = chosen ?? {},
    standing =
      last && look.style
        ? Object.fromEntries(
            Object.entries(look.style).filter(([k]) => !Object.hasOwn(last, k)),
          )
        : look.style,
    merged = {
      ...standing,
      ...p.bars,
      ...p.derived?.bars,
      ...style,
      ...last,
    } as CSSProperties;
  return {
    ...p.marks,
    ...look,
    ...data,
    ...marks,
    ...kindsOf(p.kind),
    id: p.derived?.id ?? p.id,
    className: joined(base, p.name, p.derived?.className),
    style: Object.keys(merged).length ? merged : undefined,
    dir: p.leftToRight ? "ltr" : undefined,
    "data-variant": p.variant,
    "data-ringed": p.ringed,
    "data-bars": p.bars || p.derived?.bars ? true : undefined,
    "aria-hidden": p.decorative || undefined,
    "aria-current": (p.current || undefined) as boolean | "date" | undefined,
    "aria-label": p.label,
    "aria-labelledby": p.labelledBy,
    "aria-describedby": p.describedBy,
  };
}
export type Reach = {
  focus: () => void;
  measure: () => readonly number[];
  reveal: (at?: number) => void;
};
/** 描いた後の処理から知らせる。受け取る側が誤りで止まっても、描いた画面を外さず、操作の知らせと同じ実行時の誤りとして示す。 */
export function afterward(tell: () => void): void {
  try {
    tell();
  } catch (e) {
    reportError(e);
  }
}
/** 要素の実寸を知らせ、置いた側から呼ぶ処理を渡す。返す ref を要素に付ける。 */
export function useElement<T extends HTMLElement | SVGElement>(
  ref: Ref<never> | undefined,
  p: Pick<Common, "onMeasure">,
  more?: (at: () => T) => object,
): { at: { current: T | null }; attach: RefCallback<T> } {
  const at = useRef<T | null>(null),
    heard = useRef(p.onMeasure),
    { onMeasure } = p,
    measures = onMeasure !== undefined;
  useLayoutEffect(() => {
    heard.current = onMeasure;
  });
  useImperativeHandle(ref as Ref<object> | undefined, () => {
    const now = () => at.current as T;
    return {
      focus: () => take(now()),
      recover: () => {
        const on = document.activeElement;
        if (!on || on === document.body) take(now());
      },
      measure: () => {
        const { x, y, width, height } = now().getBoundingClientRect();
        return [x, y, width, height];
      },
      reveal: (at?: number) => {
        const el = now(),
          around =
            at === undefined
              ? null
              : el.parentElement?.closest(
                  ".ui-region:is([data-scroll=Vertical],[data-scroll=Both])",
                );
        if (at === undefined || !around)
          el.scrollIntoView({ block: "nearest", inline: "nearest" });
        else
          around.scrollTop +=
            el.getBoundingClientRect().top -
            around.getBoundingClientRect().top -
            around.clientHeight * at;
      },
      ...more?.(now),
    };
  }, [more]);
  useLayoutEffect(() => {
    const el = at.current;
    if (!measures || !el) return;
    let was = "";
    const tell = () => {
        const { width, height } = el.getBoundingClientRect(),
          now = `${width} ${height}`;
        if (now === was) return;
        was = now;
        afterward(() => heard.current?.(width, height));
      },
      seen = new ResizeObserver(tell);
    tell();
    seen.observe(el, { box: "border-box" });
    return () => seen.disconnect();
  }, [measures]);
  const held = useRef<RefCallback<T>>((el) => {
    at.current = el;
  });
  return { at, attach: held.current };
}
/** 焦点とキーの入力。 */
export type Focused = {
  tabStop?: boolean | undefined;
  onFocus?: (() => void) | undefined;
  onBlur?: (() => void) | undefined;
  onKey?:
    | ((key: string, shift: boolean, ctrl: boolean) => boolean | undefined)
    | undefined;
  ownKeys?: boolean | undefined;
};
/** 文字の変換中のキーか。229 は、変換を終えるキーを、変換の後に知らせるブラウザーのため。 */
export const composing = (e: KeyboardEvent): boolean =>
  e.nativeEvent.isComposing || e.keyCode === 229;
/** 押したキーを知らせる。扱ったと答えたら、標準の働きと、外側への伝わりを止める。own なら、中の操作のキーは知らせない。 */
export const keyed = (
  onKey: Focused["onKey"],
  own: boolean,
  rest?: (e: KeyboardEvent) => void,
) =>
  onKey || rest
    ? (e: KeyboardEvent) => {
        if (
          (!own || e.target === e.currentTarget) &&
          !composing(e) &&
          onKey?.(e.key, e.shiftKey, e.ctrlKey || e.metaKey)
        ) {
          e.preventDefault();
          e.stopPropagation();
        } else rest?.(e);
      }
    : undefined;
