/**
 * 差し込まれた中身の実要素と、説明・開閉の結び付け。
 *
 * @responsibility 中身を包む要素を足さずに、起点・対象となる実要素を見つけ、読み上げの属性を後から足して外す。部品の見た目と開閉の判断は持たない。
 * @trace ARCH-000003
 */
import {
  type FragmentInstance,
  type RefCallback,
  useLayoutEffect,
  useState,
} from "react";
// Fragment の ref から実要素を見る操作の型は、react-dom の型が足す。
import type {} from "react-dom";

const operable =
  "button,a[href],input,select,textarea,summary,[tabindex]:not([popover])";
/** 中身のうち、操作と説明の対象になる要素。操作できる要素があればそれ、なければ中身そのもの。 */
const targetIn = (el: Element): HTMLElement =>
  (el.matches(operable)
    ? el
    : (el.querySelector(operable) ?? el)) as HTMLElement;
/** `<Fragment ref={…}>` で包んだ中身の、いちばん外側の要素。増減するたびに changed を呼ぶ。寸法も交差も測らない。 */
export function members(changed: () => void): {
  held: ReadonlySet<Element>;
  ref: RefCallback<FragmentInstance>;
} {
  const held = new Set<Element>(),
    // React は、中身の要素が増減するたびに observe・unobserve を呼ぶ。
    watch = {
      observe: (el: Element) => {
        held.add(el);
        changed();
      },
      unobserve: (el: Element) => {
        held.delete(el);
        changed();
      },
    } as unknown as ResizeObserver;
  return {
    held,
    ref: (made) => {
      if (!made) return;
      made.observeUsing(watch);
      return () => made.unobserveUsing(watch);
    },
  };
}
/** `<Fragment ref={…}>` で包んだ中身の、最初の要素から対象を求める。中身が置き直されると、新しい対象へ替わる。 */
export function useTarget(): readonly [
  RefCallback<FragmentInstance>,
  HTMLElement | null,
] {
  const [target, set] = useState<HTMLElement | null>(null),
    [{ ref, choose }] = useState(() => {
      let inside: MutationObserver | undefined;
      const choose = () => {
          const [first] = [...held].sort((a, b) =>
              a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
                ? -1
                : 1,
            ),
            found = first ? targetIn(first) : null;
          inside?.disconnect();
          // 対象が中身の内側にあるときは、内側だけの置き直しにも追従する。
          if (first && found !== first) {
            inside ??= new MutationObserver(choose);
            inside.observe(first, { childList: true, subtree: true });
          }
          set(found);
        },
        { held, ref: watched } = members(() => choose()),
        ref: RefCallback<FragmentInstance> = (made) => {
          const release = watched(made);
          return () => {
            release?.();
            inside?.disconnect();
          };
        };
      return { ref, choose };
    });
  useLayoutEffect(() => choose());
  return [ref, target];
}
/** 対象の説明へ、自分の説明だけを足す。もとの説明は残し、外すときは自分の分だけを外す。 */
export function useDescription(
  target: HTMLElement | null,
  id: string | undefined,
): void {
  useLayoutEffect(() => {
    if (!target || !id) return;
    const name = "aria-describedby",
      now = () => target.getAttribute(name)?.split(/\s+/).filter(Boolean) ?? [],
      add = () => {
        const list = now();
        if (!list.includes(id))
          target.setAttribute(name, [...list, id].join(" "));
      };
    add();
    // 対象が自分の説明を描き直すと、足した分が消えるため、もう一度足す。
    const watch = new MutationObserver(add);
    watch.observe(target, { attributeFilter: [name] });
    return () => {
      watch.disconnect();
      const left = now().filter((x) => x !== id);
      if (left.length) target.setAttribute(name, left.join(" "));
      else target.removeAttribute(name);
    };
  }, [target, id]);
}
/** 開閉する相手を持つ起点の、読み上げの属性。 */
export function useExpanded(
  target: HTMLElement | null,
  open: boolean,
  controls: string,
): void {
  useLayoutEffect(() => {
    if (!target) return;
    target.setAttribute("aria-expanded", String(open));
    if (open) target.setAttribute("aria-controls", controls);
    return () => {
      target.removeAttribute("aria-expanded");
      target.removeAttribute("aria-controls");
    };
  }, [target, open, controls]);
}
