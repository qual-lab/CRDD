/**
 * 面の質感を描く実行処理の入口。
 *
 * @packageDocumentation
 * @responsibility 質感を宣言した部品の面だけが読み込む。面の --material の値・大きさ・角丸から反射層を借りて背景の最上層へ敷き、描けないときは基本面へ切り替える。質感の名前ごとの処理を持たない。
 * @trace ARCH-000003
 */
import { materials } from "@product/materials";
import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import type {
  Ability,
  Resize,
  Technique,
} from "../../../contracts/materials.ts";
import { must } from "../../../contracts/must.ts";
import { EnvironmentContext } from "../environment.tsx";
import { borrow, type Made, onRevived, type Trouble } from "./layers.ts";

const layer = "--material-layer";
/** 環境が満たすか。 */
const able: Readonly<Record<Ability, () => boolean>> = {
  backdropBlur: () => CSS.supports("backdrop-filter", "blur(1px)"),
};
/** 利用者が、透けない表示か、環境の配色を選んでいる。 */
const plain = [
  "(prefers-reduced-transparency:reduce)",
  "(forced-colors:active)",
];
/** CSS へ書いた値（名前と、値の名前・数の並び）を読む。 */
function read(el: Element) {
  const [kind = "none", ...rest] = getComputedStyle(el)
    .getPropertyValue("--material")
    .trim()
    .split(/\s+/);
  const given = new Map<string, number>();
  for (let i = 0; i < rest.length; i += 2)
    given.set(must(rest[i]), Number(rest[i + 1]));
  return { kind: kind || "none", given };
}
/** 四隅が同じ円の角丸。違えば undefined。 */
function radiusOf(el: Element, width: number, height: number) {
  const css = getComputedStyle(el),
    corners = (
      ["TopLeft", "TopRight", "BottomRight", "BottomLeft"] as const
    ).map((x) => css[`border${x}Radius`]),
    [first = "0px"] = corners;
  if (corners.some((x) => x !== first)) return;
  const [x = "0px", y = x] = first.split(" "),
    px = (v: string, side: number) =>
      v.endsWith("%")
        ? (Number.parseFloat(v) / 100) * side
        : Number.parseFloat(v),
    across = px(x, width),
    down = px(y, height);
  return Math.abs(across - down) < 0.01
    ? Math.min(across, width / 2, height / 2)
    : undefined;
}
/** 面が、自身の線を描いているか。 */
function lined(el: Element): boolean {
  const css = getComputedStyle(el);
  return (["Top", "Right", "Bottom", "Left"] as const).some(
    (x) =>
      Number.parseFloat(css[`border${x}Width`]) > 0 &&
      // 透明は、rgba(…, 0) か color(… / 0) で返る。
      !/(^rgba\(.*,|\/) ?0\)$/.test(css[`border${x}Color`]),
  );
}
/** 九つに分けて伸ばすときの、四隅の一辺。面の大きさのまま描くときは undefined。
 *  伸ばす層は CSS の border-image で敷くため、線を描く面では使わない。 */
function cornerOf(
  el: Element,
  resize: Resize | undefined,
  size: { width: number; height: number },
  radius: number,
): number | undefined {
  if (resize?.mode !== "NineSlice") return;
  const { referenceSize: from, inset, minimumSize: least } = resize,
    corner = radius + inset.offset;
  return size.width >= Math.max(least?.width ?? 0, corner * 2) &&
    size.height >= Math.max(least?.height ?? 0, corner * 2) &&
    Math.min(from.width, from.height) > corner * 2 &&
    !lined(el)
    ? corner
    : undefined;
}
type Reason = Trouble | "plain" | "ability" | "shape";
/** 画面全体の事情の変化を、描いている面だけへ伝える。 */
const all = new Set<() => void>();
let unwatch: (() => void) | undefined;
function watch(tell: () => void): () => void {
  all.add(tell);
  if (!unwatch) {
    const each = () => {
        for (const x of [...all]) x();
      },
      queries = plain.map((q) => matchMedia(q)),
      off = onRevived(each);
    for (const q of queries) q.addEventListener("change", each);
    // 表示の倍率と、画面の画素の密度の変化。
    addEventListener("resize", each);
    unwatch = () => {
      for (const q of queries) q.removeEventListener("change", each);
      removeEventListener("resize", each);
      off();
      unwatch = undefined;
    };
  }
  return () => {
    all.delete(tell);
    if (!all.size) unwatch?.();
  };
}
/** 面の大きさを、画面を描く前にまとめて受ける。面ごとに値を読んで書くと、書くたびに様式の計算がやり直しになるため、
 *  すべて読んでから書く。 */
const sized = new WeakMap<Element, (x: ResizeObserverEntry) => void>();
let writes: (() => void)[] | undefined;
let sizes: ResizeObserver | undefined;
/** 画面のない環境で読み込めるよう、最初に使うときに作る。 */
function seen(): ResizeObserver {
  sizes ??= new ResizeObserver((all) => {
    const own: (() => void)[] = [];
    writes = own;
    try {
      for (const x of all) sized.get(x.target)?.(x);
    } finally {
      writes = undefined;
      for (const write of own) write();
    }
  });
  return sizes;
}
/** 一つの面を追う。値が none の間は、画像も監視も持たない。 */
function follow(el: HTMLElement) {
  let size: { width: number; height: number } | undefined,
    off: (() => void) | undefined,
    shown: (() => void) | undefined,
    asked: (() => void) | undefined,
    was = "";
  const show = (route: "None" | "Overlay" | "Base", reason?: Reason) => {
    if (el.dataset.material !== route) el.dataset.material = route;
    if (reason) el.dataset.materialReason = reason;
    else delete el.dataset.materialReason;
  };
  const clear = () => {
    asked?.();
    shown?.();
    asked = shown = undefined;
    was = "";
    el.style.removeProperty(layer);
    el.style.removeProperty("border-image");
  };
  const base = (reason: Reason) => {
    clear();
    show("Base", reason);
  };
  const measure = (x: ResizeObserverEntry) => {
    const box = x.borderBoxSize[0];
    if (!box) return;
    const across = getComputedStyle(el).writingMode.startsWith("horizontal");
    size = {
      width: across ? box.inlineSize : box.blockSize,
      height: across ? box.blockSize : box.inlineSize,
    };
    update();
  };
  function stop() {
    off?.();
    off = undefined;
    sized.delete(el);
    sizes?.unobserve(el);
    size = undefined;
    clear();
  }
  function update() {
    const { kind, given } = read(el),
      m = Object.hasOwn(materials, kind) ? materials[kind] : undefined;
    if (!m) {
      stop();
      delete el.dataset.materialKind;
      show("None");
      return;
    }
    el.dataset.materialKind = kind;
    if (!off) {
      off = watch(update);
      // 最初の大きさは、描く前に届く。
      sized.set(el, measure);
      seen().observe(el, { box: "border-box" });
    }
    if (plain.some((q) => matchMedia(q).matches)) return base("plain");
    const way: Technique | undefined = m.techniques.find((t) =>
      (t.requires ?? []).every((r) => able[r]()),
    );
    if (!way) return base("ability");
    if (!size) return;
    if (!size.width || !size.height) {
      // 隠れている間は層を持たず、現れたときに、いまの値で敷き直す。
      clear();
      show("None");
      return;
    }
    const radius = radiusOf(el, size.width, size.height);
    if (radius === undefined) return base("shape");
    const { shader, resize } = must(way.passes[0]),
      corner = cornerOf(el, resize, size, radius),
      drawn =
        corner !== undefined && resize?.mode === "NineSlice"
          ? resize.referenceSize
          : size,
      parameters = Object.fromEntries(
        Object.entries(m.parameters ?? {}).map(([k, p]) => [
          k,
          given.get(k) ?? p.default ?? 0,
        ]),
      ),
      wanted = {
        name: `${m.owner} ${kind}.${shader}`,
        shader: must(m.shaders[shader]),
        parameters,
        ...drawn,
        radius,
        ratio: devicePixelRatio,
      },
      now = JSON.stringify([
        kind,
        parameters,
        drawn,
        corner,
        radius,
        wanted.ratio,
      ]);
    if (now === was) return;
    was = now;
    // 新しい層ができるまで、前の層を面の大きさに合わせて示す。途中で要らなくなった依頼は、描く前に取り下げる。
    asked?.();
    asked = undefined;
    const take = (made: Made) => {
      if (was !== now) return;
      if ("trouble" in made) return base(made.trouble);
      const url = `url("${made.url}")`;
      if (corner === undefined) {
        el.style.setProperty(layer, url);
        el.style.removeProperty("border-image");
      } else {
        const part = (side: number) => `${(corner / side) * 100}%`;
        el.style.borderImage = `${url} ${part(drawn.height)} ${part(drawn.width)} fill / ${corner}px`;
        el.style.removeProperty(layer);
      }
      show("Overlay");
      shown?.();
      shown = free;
      asked = undefined;
    };
    // 初めて示す面は、質感のない面を一度も見せないよう、次の表示までに敷く。
    const { made, free } = borrow(wanted, !shown, take);
    asked = free;
    if (made) writes ? writes.push(() => take(made)) : take(made);
  }
  const changed = (e: TransitionEvent) => {
    if (
      e.target === el &&
      !e.pseudoElement &&
      (e.propertyName === "--material" ||
        /-radius$|^border-.*-color$/.test(e.propertyName))
    )
      update();
  };
  el.addEventListener("transitionend", changed);
  el.addEventListener("transitioncancel", changed);
  show("None");
  update();
  return {
    el,
    update,
    end: () => {
      el.removeEventListener("transitionend", changed);
      el.removeEventListener("transitioncancel", changed);
      stop();
      delete el.dataset.material;
      delete el.dataset.materialKind;
      delete el.dataset.materialReason;
    },
  };
}
/** 面に質感を付ける。要素は作らない。面の要素の後に置く。
 *  置いた要素には、初めから data-material="None" を書いておく。多くの面を一度に置いたとき、面ごとに書いて読むと、そのたびに様式の計算がやり直しになる。 */
export function Material({
  at,
}: {
  at: { readonly current: HTMLElement | null };
}): null {
  const own = useRef<ReturnType<typeof follow> | undefined>(undefined);
  // 値の変化を遷移で知らせられないブラウザーでも、テーマの切替には従う。
  useContext(EnvironmentContext);
  useLayoutEffect(() => {
    const el = at.current;
    if (own.current?.el === el) own.current?.update();
    else {
      own.current?.end();
      own.current = el ? follow(el) : undefined;
    }
  });
  useEffect(
    () => () => {
      own.current?.end();
      own.current = undefined;
    },
    [],
  );
  return null;
}
