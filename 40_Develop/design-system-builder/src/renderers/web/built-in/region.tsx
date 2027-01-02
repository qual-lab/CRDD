/**
 * 組み込みの領域（@Region）。
 *
 * @responsibility 役割に合う要素と読み上げの属性を選び、押す・焦点・送り・実寸・描き終えた後の知らせを共通の動作で行う。部品の構造と判断は持たない。
 * @trace ARCH-000003
 */
import {
  createContext,
  createElement,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type SyntheticEvent,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useBackToClose } from "../back.ts";
import { ChoiceName, FieldScope, NameScope, useField } from "../field.ts";
import { Floated } from "../floated.ts";
import type { Press } from "../inputs.ts";
import { ModalScope, useOccupying } from "../modal.tsx";
import { Presence } from "../presence.tsx";
import { nestedControls, Pressable } from "../pressable.ts";
import { useRegionId, useRemembered } from "../region.tsx";
import { isNear, whenNear } from "../near.ts";
import { Canvas, type CanvasProps } from "./canvas.tsx";
import { useClear } from "./clear.ts";
import { type Dragged, useDrag } from "./drag.ts";
import { enter, pick, showPicked, type Way } from "./enter.ts";
import { Flow } from "./flow.ts";
import { resume, take } from "./focus.ts";
import { type Floating, Target, useFloating } from "./layer.tsx";
import {
  afterward,
  attributesOf,
  type Common,
  type Focused,
  keyed,
  useElement,
} from "./shared.ts";
import { type Timed, useTimed } from "./timed.ts";

type Tag = keyof HTMLElementTagNameMap;
/** 列の幅を中身の比で決める表の中か。中の行・セルも、表の要素で描く。 */
const Tabled = createContext(false);
const tabled: Partial<Record<string, Tag>> = {
  Table: "table",
  RowGroup: "tbody",
  Row: "tr",
  ColumnHeader: "th",
  RowHeader: "th",
  Cell: "td",
};
/** 役割 → 要素と、読み上げの役割。要素だけで意味が決まるものは、役割を付けない。 */
const roles = {
  None: ["div"],
  Group: ["div", "group"],
  Section: ["section"],
  Region: ["div", "region"],
  Navigation: ["nav"],
  Header: ["header"],
  Footer: ["footer"],
  Main: ["main"],
  Aside: ["aside"],
  Article: ["article"],
  Figure: ["figure"],
  Status: ["div", "status"],
  Alert: ["div", "alert"],
  Paragraph: ["p"],
  Heading1: ["h1"],
  Heading2: ["h2"],
  Heading3: ["h3"],
  Heading4: ["h4"],
  Heading5: ["h5"],
  Heading6: ["h6"],
  Quote: ["blockquote"],
  Bullets: ["ul"],
  Numbers: ["ol"],
  Point: ["li"],
  Label: ["label"],
  Field: ["div"],
  Fieldset: ["fieldset"],
  Caption: ["legend"],
  RadioGroup: ["fieldset", "radiogroup"],
  Picture: ["div", "img"],
  Button: ["button"],
  Link: ["a"],
  List: ["div", "list"],
  ListItem: ["div", "listitem"],
  Option: ["button", "option"],
  TabList: ["div", "tablist"],
  Tab: ["button", "tab"],
  TabPanel: ["div", "tabpanel"],
  Menu: ["div", "menu"],
  MenuItem: ["button", "menuitem"],
  Toolbar: ["div", "toolbar"],
  Table: ["div", "table"],
  RowGroup: ["div", "rowgroup"],
  Row: ["div", "row"],
  ColumnHeader: ["div", "columnheader"],
  RowHeader: ["div", "rowheader"],
  Cell: ["div", "cell"],
  GridCell: ["div", "gridcell"],
  Tree: ["div", "tree"],
  TreeGrid: ["div", "treegrid"],
  TreeItem: ["div", "treeitem"],
  Separator: ["div", "separator"],
  ProgressBar: ["div", "progressbar"],
  Rule: ["span"],
  Hit: ["div"],
  Popup: ["div", "group"],
  Tooltip: ["div", "tooltip"],
  Dialog: ["dialog"],
} as const satisfies Readonly<Record<string, readonly [Tag, string?]>>;
type RegionRole = keyof typeof roles | "Target" | "ScrollBar" | "Canvas";
export type RegionProps = Common &
  Focused &
  CanvasProps &
  Omit<Floating, "onDismiss"> &
  Timed & {
    ref?: Ref<never> | undefined;
    role?: RegionRole | undefined;
    children?: ReactNode;
    busy?: boolean | undefined;
    inert?: boolean | undefined;
    onDrag?: Dragged | undefined;
    selectable?: boolean | undefined;
    returnFocus?: boolean | undefined;
    keepClear?: boolean | undefined;
    aboveClear?: boolean | undefined;
    watch?: unknown;
    onSettled?: (() => void) | undefined;
    // 送り
    memory?: string | undefined;
    memoryLocal?: boolean | undefined;
    onFocused?: (() => void) | undefined;
    first?: number | undefined;
    onScroll?: ((x: number, y: number) => void) | undefined;
    onContent?: ((width: number, height: number) => void) | undefined;
    // 操作
    disabled?: boolean | undefined;
    // 移る操作（Link）では、true と答えると移らない。
    onPress?: ((press: Press) => unknown) | undefined;
    isolated?: boolean | undefined;
    fielded?: boolean | undefined;
    pressed?: boolean | undefined;
    selected?: boolean | undefined;
    expanded?: boolean | undefined;
    controls?: string | undefined;
    owns?: string | undefined;
    popup?: "Menu" | "Dialog" | "List" | undefined;
    to?: string | undefined;
    external?: boolean | undefined;
    // 数量・位置
    value?: number | undefined;
    min?: number | undefined;
    max?: number | undefined;
    valueLabel?: string | undefined;
    level?: number | undefined;
    position?: number | undefined;
    count?: number | undefined;
    span?: number | undefined;
    panel?: string | undefined;
    item?: string | undefined;
    names?: string | undefined;
    invalid?: boolean | undefined;
    orientation?: "Horizontal" | "Vertical" | undefined;
    // 起点・重なり
    onPoint?: ((on: boolean) => void) | undefined;
    onReach?: ((on: boolean) => void) | undefined;
    onDismiss?:
      | ((why: "Escape" | "Outside" | "Moved" | "Back") => void)
      | undefined;
    backToClose?: boolean | undefined;
    onReopen?: (() => void) | undefined;
  };
/** 中身を、見える所へ近づくまで作らない領域。中身は、作るときに呼ぶ処理で受け取る。 */
type LateProps = Omit<RegionProps, "children"> & {
  reserve: number | undefined;
  reserveLabel?: string | undefined;
  children: () => ReactNode;
};
const halt = (e: SyntheticEvent) => e.stopPropagation();
/** 押したときの修飾キー。 */
const modifiers = ({ ctrlKey, metaKey, shiftKey }: Press): Press => ({
  ctrlKey,
  metaKey,
  shiftKey,
});
/** 浮かせない領域。 */
const idle: Floating = { open: false };
const popups = { Menu: "menu", Dialog: "dialog", List: "listbox" } as const;
const actions = (at: () => HTMLElement) => ({
  scrollTo: (x: number, y: number) => at().scrollTo(x, y),
  holds: () => at().contains(document.activeElement),
  scrolled: () => [at().scrollLeft, at().scrollTop],
  enter: (way: string) => enter(at(), way as Way),
  visit: (to: string) => location.assign(to),
  pick: (index?: number) => pick(at(), index),
  showPicked: (place?: string) => showPicked(at(), place),
});
/** 並べるだけの領域が持つ入力。ここにないもの（役割・操作・名前・実寸・送りの記憶など）が一つでも書いてあれば、Area が描く。 */
const quiet: ReadonlySet<string> = new Set<keyof RegionProps>([
  "name",
  "variant",
  "marks",
  "ringed",
  "look",
  "appearance",
  "derived",
  "decorative",
  "kind",
  "leftToRight",
  "children",
]);
/** 値ではなく、書いてあるかで決める。生成したコードは同じ場所に同じ入力を書くため、途中で描き方が替わって中身を作り直すことがない。 */
const isQuiet = (p: RegionProps): boolean => {
  for (const k in p) if (!quiet.has(k)) return false;
  return true;
};
/** 並びから外して重ねた、操作を受けない飾りか。 */
const isOver = (p: RegionProps): boolean =>
  !!p.decorative &&
  p.appearance?.Position === "Absolute" &&
  p.onPress === undefined;
/** 中身を送る領域か。 */
const scrolls = (look: object): boolean =>
  ((look as Record<string, unknown>)["data-scroll"] ?? "None") !== "None";
/** 並べるだけの領域。一覧の行の中など、画面の領域の大半を占めるため、使わない操作の準備をしない。 */
function Quiet(p: RegionProps) {
  const flow = useContext(Flow),
    around = useContext(NameScope),
    look = attributesOf(p, "Region", "ui-region"),
    region = scrolls(look);
  return createElement(
    flow ? "span" : "div",
    {
      ...look,
      role: region ? "region" : undefined,
      tabIndex: region ? 0 : undefined,
      "aria-labelledby": region ? around : undefined,
      "data-over": isOver(p) || undefined,
    },
    p.children,
  );
}
/** 見える所へ近づくまで作らない中身。作るまでは高さだけを空け、一度作ったら、離れても作ったままにする。 */
function Later({
  reserve,
  label,
  make,
}: {
  reserve: number | undefined;
  label: string | undefined;
  make: () => ReactNode;
}) {
  const at = useRef<HTMLSpanElement>(null),
    [made, setMade] = useState(false),
    /** 操作から作ったときに、焦点を移す領域。 */
    next = useRef<HTMLElement | null>(null),
    waiting = !made && reserve !== undefined,
    ask = (e: SyntheticEvent<HTMLElement>) => {
      next.current = e.currentTarget.parentElement;
      setMade(true);
    };
  // 空けておく高さがなくなって作った中身も、作ったままにする。
  if (!waiting && !made) setMade(true);
  useLayoutEffect(() => {
    const el = at.current,
      tell = () => setMade(true);
    if (!waiting && next.current) take(next.current);
    next.current = null;
    if (!waiting || !el) return;
    // 始めから見える所にあるものは、空いた姿を見せずに作る。
    if (isNear(el)) return tell();
    return whenNear(el, tell);
  }, [waiting]);
  return waiting ? (
    <span
      ref={at}
      data-later
      {...(label && {
        role: "button",
        "aria-label": label,
        tabIndex: -1,
        // 読み上げの操作は、焦点を移さずに押すことがある。
        onClick: ask,
        onFocus: ask,
      })}
      // 格子の中でも横いっぱいに取る。幅がないと、横に送っている間は見える所の外と判断され、作られないまま残る。
      style={{ display: "block", blockSize: reserve, gridColumn: "1 / -1" }}
    />
  ) : (
    make()
  );
}
export function Region(p: RegionProps | LateProps) {
  if ("reserve" in p) {
    const { reserve, reserveLabel, children, ...rest } = p;
    return (
      <Region {...rest}>
        <Later reserve={reserve} label={reserveLabel} make={children} />
      </Region>
    );
  }
  // 送りの棒は、置いた領域が描く。
  if (p.role === "ScrollBar") return null;
  if (isQuiet(p)) return <Quiet {...p} />;
  return p.role === "Canvas" ? (
    <Canvas {...p} />
  ) : p.role === "Target" ? (
    <Target {...p} />
  ) : p.role === "Dialog" ? (
    <Modal {...p} />
  ) : (
    <Area {...p} />
  );
}
/** 最前面の対話。開いている間だけ描き、閉じると、開く前の操作か、それが消えていれば頼まれた行き先へ焦点を移す。 */
function Modal({
  ref,
  open = true,
  backToClose,
  onDismiss,
  onReopen,
  ...p
}: RegionProps) {
  const dismiss = useBackToClose({
      open,
      enabled: !!backToClose,
      onClose: () => onDismiss?.("Escape"),
      onReopen,
    }),
    inner = useRef<object | null>(null);
  useImperativeHandle(ref as Ref<object> | undefined, () => ({
    focus: () => (inner.current as { focus?: () => void } | null)?.focus?.(),
    dismiss,
  }));
  return (
    <Presence>
      {open && <Area {...p} ref={inner as Ref<never>} onDismiss={dismiss} />}
    </Presence>
  );
}
function Area(p: RegionProps) {
  const role = (p.role ?? "None") as keyof typeof roles,
    fitted = useContext(Tabled) || p.appearance?.Tracks === "Content",
    [usual, meant] = roles[role] as readonly [Tag, string?],
    tag = (fitted && tabled[role]) || usual,
    spoken = tag === usual ? meant : undefined,
    flow = useContext(Flow),
    regionId = useRegionId(),
    around = useContext(NameScope),
    outer = useField(),
    name: Tag = tag === "div" && flow ? "span" : tag,
    { at, attach } = useElement<HTMLElement>(p.ref, p, actions),
    look = attributesOf(p, "Region", "ui-region"),
    shared = useRemembered<[number, number]>("scroll"),
    [local] = useState(() => new Map<string, [number, number]>()),
    memory = p.memoryLocal ? local : shared,
    { memory: kept, onContent, onSettled, watch } = p,
    scrolling = scrolls(look),
    button = tag === "button",
    anchor = tag === "a",
    // 要素そのものが操作を持たない役割では、押す操作とキーを補う。
    pointed = !button && !anchor && p.onPress !== undefined,
    helped = pointed && role !== "Hit",
    drag = useDrag(p.onDrag);
  // 閉じている間（送らない間）に位置が詰まるため、送れるようになったときも戻す。名前が替わり、覚えた位置がなければ、先頭から見せる。
  const under = useRef(kept);
  useLayoutEffect(() => {
    const saved = scrolling && kept !== undefined && memory.get(kept);
    if (saved) at.current?.scrollTo(...saved);
    else if (scrolling && under.current !== kept) at.current?.scrollTo(0, 0);
    under.current = kept;
  }, [at, kept, memory, scrolling]);
  const told = useRef({ onContent, onSettled });
  useLayoutEffect(() => {
    told.current = { onContent, onSettled };
  });
  const sized = onContent !== undefined;
  useLayoutEffect(() => {
    const el = at.current;
    if (!sized || !el) return;
    let was = "";
    const tell = () => {
        const now = `${el.scrollWidth} ${el.scrollHeight}`;
        if (now === was) return;
        was = now;
        afterward(() =>
          told.current.onContent?.(el.scrollWidth, el.scrollHeight),
        );
      },
      seen = new ResizeObserver(tell),
      follow = () => {
        seen.disconnect();
        seen.observe(el);
        for (const x of el.children) seen.observe(x);
        tell();
      },
      changed = new MutationObserver(follow);
    follow();
    changed.observe(el, { childList: true });
    return () => {
      seen.disconnect();
      changed.disconnect();
    };
  }, [at, sized]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: watch の値が替わったときだけ知らせる
  useEffect(() => afterward(() => told.current.onSettled?.()), [watch]);
  useTimed(at, p);
  useReturn(at, !!p.returnFocus);
  useClear(at, { keepClear: !!p.keepClear, aboveClear: !!p.aboveClear });
  const { scope, occupy } = useOccupying(),
    top = role === "Popup" || role === "Tooltip";
  useFloating(at, top ? p : idle, role === "Tooltip", look.style?.maxBlockSize);
  useLayoutEffect(() => {
    const el = at.current;
    if (tag !== "dialog" || !el) return;
    const dialog = el as HTMLDialogElement,
      origin = document.activeElement;
    dialog.showModal();
    const release = occupy();
    return () => {
      release();
      dialog.close();
      resume(origin);
    };
  }, [at, tag, occupy]);
  const own = useId(),
    { id, "aria-labelledby": named, "aria-describedby": spokenBy } = look,
    link = useMemo(
      () => ({
        id: id ?? "",
        labelId: named ?? "",
        describedBy: spokenBy,
      }),
      [id, named, spokenBy],
    );
  const press = (e: MouseEvent) => {
    if (p.isolated) e.stopPropagation();
    if (p.disabled) {
      e.preventDefault();
      return;
    }
    // 中の文字を選んでいる間は、押した操作にしない。
    if (pointed && at.current && picking(at.current)) return;
    if (p.onPress?.(modifiers(e)) === true && anchor) e.preventDefault();
  };
  const shown = role === "None" || role === "Group",
    selected = shown ? undefined : p.selected;
  useLayoutEffect(() => {
    const nested = button && at.current?.querySelector(nestedControls);
    if (nested)
      console.error(
        `押せる領域の中に別の操作は置けません: ${nested.outerHTML.slice(0, 80)}`,
      );
  });
  const numeric = role === "ProgressBar" || role === "Separator",
    stop =
      p.tabStop === undefined
        ? helped
          ? 0
          : undefined
        : p.tabStop
          ? 0
          : button || anchor || role !== "None"
            ? -1
            : undefined,
    region = scrolling && p.tabStop !== false && role === "None";
  const attributes: Record<string, unknown> = {
    ...look,
    ref: attach,
    role: region ? "region" : spoken,
    // 開いたダイアログは、中の最初の操作へ焦点が移る。枠そのものでは止まらない。
    tabIndex:
      scrolling && p.tabStop === undefined && role !== "Dialog" ? 0 : stop,
    "aria-invalid": p.invalid || undefined,
    "aria-busy": p.busy || undefined,
    "aria-pressed": p.pressed,
    "aria-selected": selected,
    "data-on": (shown && p.selected) || undefined,
    "aria-expanded": p.expanded,
    "aria-controls": p.controls,
    "aria-owns": p.owns || undefined,
    "aria-haspopup": p.popup && popups[p.popup],
    "aria-level": p.level,
    "aria-posinset": p.position,
    "aria-setsize": p.count,
    "aria-colspan": p.span,
    "aria-orientation": p.orientation?.toLowerCase(),
    "aria-valuetext": p.valueLabel,
    ...(numeric
      ? {
          "aria-valuemin": p.min,
          "aria-valuemax": p.max,
          "aria-valuenow": p.value,
        }
      : {}),
    ...drag.events,
    inert: p.inert || undefined,
    "data-drag": p.onDrag ? true : undefined,
    "data-material": p.material ? "None" : undefined,
    // 押したことを外側へ伝えないとき、押し始めと Enter・Space も伝えない。ほかのキーは、置いた面へそのまま伝える。
    ...(p.isolated ? { onPointerDown: halt } : {}),
    "data-press": pointed || undefined,
    "data-over": isOver(p) || undefined,
    "data-selectable": p.selectable,
    htmlFor: p.names,
    start: p.first === 1 ? undefined : p.first,
    onFocus: p.onFocused
      ? (e: SyntheticEvent) => {
          p.onFocus?.();
          if (e.target === e.currentTarget) p.onFocused?.();
        }
      : p.onFocus,
    onBlur: p.onBlur,
    onKeyDown: keyed(
      p.onDrag
        ? (key, shift, ctrl) =>
            (key === "Escape" && !!at.current && drag.cancel(at.current)) ||
            p.onKey?.(key, shift, ctrl)
        : p.onKey,
      !!p.ownKeys,
      helped && !p.disabled
        ? (e) => {
            if (e.target !== e.currentTarget || !/^(Enter| )$/.test(e.key))
              return;
            e.preventDefault();
            p.onPress?.(modifiers(e));
          }
        : p.isolated
          ? (e) => {
              if (/^(Enter| )$/.test(e.key)) e.stopPropagation();
            }
          : undefined,
    ),
    onClick: p.onPress || p.isolated ? press : undefined,
    onScroll:
      kept !== undefined || p.onScroll
        ? () => {
            const el = at.current;
            if (!el) return;
            if (kept !== undefined)
              memory.set(kept, [el.scrollLeft, el.scrollTop]);
            p.onScroll?.(el.scrollLeft, el.scrollTop);
          }
        : undefined,
  };
  // 項目と本文は、置いた部品が違っても、画面の中の名前で結ぶ。
  if (p.panel !== undefined) {
    const target = regionId(p.panel),
      tab = `${target}-tab-${p.item}`;
    if (role === "Tab") {
      attributes.id = tab;
      attributes["aria-controls"] = target;
    } else {
      attributes.id = target;
      attributes["aria-labelledby"] = tab;
    }
  }
  // 意味を持たない領域は、読み上げの名前を持てない。
  if ((role === "None" && !region) || role === "Field")
    for (const k of ["aria-label", "aria-labelledby", "aria-describedby"])
      attributes[k] = undefined;
  if (region && !p.label && !look["aria-labelledby"])
    attributes["aria-labelledby"] = around;
  // 範囲の入力として働く操作は、範囲の名前と説明を受ける。
  if (p.fielded && outer) {
    const both = (...ids: readonly unknown[]) =>
      ids.filter(Boolean).join(" ") || undefined;
    attributes.id = outer.id;
    attributes["aria-label"] = undefined;
    attributes["aria-labelledby"] = both(
      outer.labelId,
      attributes["aria-labelledby"],
    );
    attributes["aria-describedby"] = both(
      attributes["aria-describedby"],
      outer.describedBy,
    );
  }
  // 名前の側が指す ID は、中の入力が持つ。
  if (role === "Field") attributes.id = undefined;
  if (role === "Rule") {
    attributes["data-rule"] = true;
    attributes["aria-hidden"] = true;
  }
  if (top) attributes["data-layer"] = true;
  if (top && p.anchor !== undefined) attributes.popover = "manual";
  if (tag === "dialog")
    attributes.onCancel = (e: Event) => {
      e.preventDefault();
      p.onDismiss?.("Escape");
    };
  if (button) {
    attributes.type = "button";
    // 焦点を残して止める操作は、読み上げと見た目だけを無効にする。
    if (p.tabStop) attributes["aria-disabled"] = p.disabled || undefined;
    else attributes.disabled = p.disabled;
  } else if (p.disabled) attributes["aria-disabled"] = true;
  if (anchor) {
    if (p.to !== undefined && !p.disabled) attributes.href = p.to;
    // 移る先を外した無効のリンクも、リンクとして読み上げる。
    if (p.disabled) attributes.role = "link";
    if (p.external) {
      attributes.target = "_blank";
      attributes.rel = "noopener noreferrer";
    }
  }
  if (tag === "th") attributes.scope = role === "RowHeader" ? "row" : "col";
  if (tag === "td" || tag === "th") {
    attributes.colSpan = p.span;
    attributes["aria-colspan"] = undefined;
  }
  const made = createElement(
      name,
      attributes,
      role === "Field" ? (
        <FieldScope value={link}>{p.children}</FieldScope>
      ) : top || tag === "dialog" ? (
        // 重ねた面の中の入力は、外側の範囲の入力ではない。
        <Floated.Provider value={tag === "dialog" || p.anchor !== undefined}>
          <FieldScope value={undefined}>
            {tag === "dialog" ? (
              <ModalScope value={scope}>{p.children}</ModalScope>
            ) : (
              p.children
            )}
          </FieldScope>
        </Floated.Provider>
      ) : role === "RadioGroup" ? (
        <ChoiceName value={own}>{p.children}</ChoiceName>
      ) : (
        p.children
      ),
    ),
    inline = /^(p|button|label|legend|h[1-6])$/.test(tag);
  const laid =
    inline && !flow ? (
      <Flow.Provider value={true}>{made}</Flow.Provider>
    ) : flow && tag === "dialog" ? (
      <Flow.Provider value={false}>{made}</Flow.Provider>
    ) : (
      made
    );
  const placed = p.material ? (
    <>
      {laid}
      <p.material at={at} />
    </>
  ) : (
    laid
  );
  // 表の外の部品へは続けず、セルの中から元の描き方に戻す。
  if (tag === "table" || (fitted && /^t[dh]$/.test(tag)))
    return <Tabled.Provider value={tag === "table"}>{placed}</Tabled.Provider>;
  return role === "None" && look["aria-labelledby"] ? (
    <NameScope.Provider value={look["aria-labelledby"]}>
      {placed}
    </NameScope.Provider>
  ) : helped || button ? (
    <Pressable.Provider value={true}>{placed}</Pressable.Provider>
  ) : (
    placed
  );
}
/** 焦点が中にあるまま外れるとき、入る前の操作へ戻す。 */
function useReturn(at: { current: HTMLElement | null }, on: boolean): void {
  useLayoutEffect(() => {
    const el = at.current;
    if (!on || !el) return;
    let origin: EventTarget | null = null;
    const entered = (e: FocusEvent) => {
      // 別の窓から戻ったときは、元の操作が分からない。入る前に覚えたものを残す。
      if (
        e.relatedTarget instanceof HTMLElement &&
        !el.contains(e.relatedTarget)
      )
        origin = e.relatedTarget;
    };
    el.addEventListener("focusin", entered);
    return () => {
      el.removeEventListener("focusin", entered);
      if (
        el.contains(document.activeElement) &&
        origin instanceof HTMLElement &&
        origin.isConnected
      )
        origin.focus({ preventScroll: true });
    };
  }, [at, on]);
}
/** この領域の中の文字を選んでいるか。 */
function picking(el: Element): boolean {
  const s = getSelection();
  return !!s && !s.isCollapsed && el.contains(s.anchorNode);
}
