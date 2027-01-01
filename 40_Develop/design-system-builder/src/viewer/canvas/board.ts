/**
 * 広いキャンバスの表示と操作。
 *
 * @responsibility まとまり・項目・線を置き、移動・拡縮・選択・見本の操作を受ける。見えている所だけを描く。何を表す図かは知らず、線のない一覧にも使える。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import { nextZoom } from "../../contracts/zoom.ts";
import { hand } from "../../renderers/web/hand.ts";
import { trusted } from "../common/channel.ts";
import { create } from "../common/dom.ts";
import { type Arranged, arrange } from "./layout.ts";
import { minimap } from "./minimap.ts";
import { leaveMessage } from "./pose.ts";
import { type Preview, posed, stills } from "./stills.ts";
import {
  fitTo,
  grow,
  hold,
  type Level,
  levelOf,
  limits,
  meets,
  type Point,
  type Rect,
  type Size,
  seen,
  type View,
  zoomAt,
} from "./view.ts";

/** 名前に添える短い印。 */
export type Mark = { text: string; kind?: string; title?: string };
export type Item = {
  id: string;
  label: string;
  /** 種類と ID。 */
  note?: string;
  marks?: readonly Mark[];
  /** 見た目の区別。名前の付け方は利用側が決める。 */
  kind?: string;
  /** 見本。なければ、名前だけの札にする。 */
  preview?: Preview;
  /** 絞り込みに合わない。位置を変えずに、薄く示す。 */
  quiet?: boolean;
};
export type Section = {
  id: string;
  label: string;
  note?: string;
  items: readonly Item[];
};
export type Link = {
  id: string;
  from: string;
  to: string;
  label: string;
  /** 名前の下に添える説明。拡大したときだけ示す。 */
  note?: string;
  marks?: readonly Mark[];
  /** 線の形の区別。 */
  kind?: string;
  /** 何も選んでいないときも示すか。 */
  main?: boolean;
};
export type Drawing = {
  /** 位置・倍率・選択を覚えておく単位。 */
  key: string;
  label: string;
  sections: readonly Section[];
  links?: readonly Link[];
  /** まとまりを左から一列に並べるときの、行の上限。 */
  rows?: number;
  /** 示すものがないときの説明。 */
  empty?: string;
};
export type Chosen = { kind: "item" | "section" | "link"; id: string };
type Kept = { view?: View; chosen?: Chosen | undefined };

/** 項目の中の寸法。CSS と同じ値を使う。 */
const card = {
  width: 344,
  narrow: 200,
  head: 50,
  foot: 30,
  plain: 104,
} as const;
/** 写しを置く、画面の上での最小の幅と、同時に置く数。 */
const smallest = 48,
  /** 開いたときに名前を読める、札の画面の上での幅。 */
  readable = 72,
  together = 40;
const svg = "http://www.w3.org/2000/svg";
/** 見本の縮小率。幅の狭い見本は、広い見本より札を細くする。 */
const shrink = (p: Preview): number =>
  (p.width > 800 ? card.width : card.narrow) / p.width;
const sizeOf = (x: Item): Size => {
  const p = x.preview;
  if (!p) return { width: 240, height: card.plain };
  const by = shrink(p);
  return {
    width: p.width * by,
    height: card.head + p.height * by + card.foot,
  };
};
/** 角を丸めた線。 */
function pathOf(points: readonly Point[], radius = 10): string {
  return points
    .map((p, i) => {
      const a = points[i - 1],
        b = points[i + 1];
      if (!a) return `M${p.x} ${p.y}`;
      if (!b) return `L${p.x} ${p.y}`;
      const la = Math.hypot(a.x - p.x, a.y - p.y),
        lb = Math.hypot(b.x - p.x, b.y - p.y),
        r = Math.min(radius, la / 2, lb / 2);
      if (!r) return "";
      const on = (q: Point, l: number) =>
        `${p.x + ((q.x - p.x) * r) / l} ${p.y + ((q.y - p.y) * r) / l}`;
      return `L${on(a, la)}Q${p.x} ${p.y} ${on(b, lb)}`;
    })
    .join("");
}

export type Board = ReturnType<typeof board>;
export function board(
  root: HTMLElement,
  told: {
    chosen: (now: Chosen | undefined) => void;
    /** 倍率・操作の状態が変わった。 */
    moved: () => void;
  },
) {
  const area = create("div", root, { className: "cvBoard", tabIndex: 0 }),
    world = create("div", area, { className: "cvWorld" }),
    boxes = create("div", world),
    lines = document.createElementNS(svg, "svg"),
    cards = create("div", world),
    names = create("div", world),
    empty = create("p", area, { className: "cvEmpty", hidden: true }),
    map = minimap(area, (to) => {
      const a = room();
      move({
        scale: view.scale,
        x: a.width / 2 - to.x * view.scale,
        y: a.height / 2 - to.y * view.scale,
      });
    }),
    supply = stills(area);
  area.setAttribute("role", "group");
  lines.setAttribute("class", "cvLines");
  lines.setAttribute("aria-hidden", "true");
  world.append(lines);
  world.insertBefore(lines, cards);

  const kept = new Map<string, Kept>();
  let drawing: Drawing = { key: "", label: "", sections: [] },
    placed: Arranged = arrange([], []),
    shape = "",
    view: View = { x: 0, y: 0, scale: 1 },
    chosen: Chosen | undefined,
    items = new Map<string, { item: Item; section: string }>(),
    links = new Map<string, Link>(),
    /** 表示中の項目。 */
    shown = new Map<string, HTMLElement>(),
    paths = new Map<string, SVGGElement>(),
    operating:
      | { id: string; before: View; frame: HTMLIFrameElement }
      | undefined,
    unnamed = 0;
  const room = (): Size => ({
      width: area.clientWidth,
      height: area.clientHeight,
    }),
    rectOf = (c: Chosen): Rect | undefined => {
      if (c.kind === "item") return placed.cells.get(c.id);
      if (c.kind === "section") return placed.groups.get(c.id);
      const points = placed.wires.get(c.id);
      if (!points) return;
      const xs = points.map((p) => p.x),
        ys = points.map((p) => p.y),
        x = Math.min(...xs),
        y = Math.min(...ys);
      return grow(
        { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
        40,
      );
    };

  // 表示位置。動かしている間は描いた絵を動かし、止まってから描き直す。
  let calm: ReturnType<typeof setTimeout> | undefined,
    waiting = 0,
    /** いまの絵を描いたときの倍率。 */
    sharp = 0,
    /** 動かしていない間の、広さが変わったときの収め直し方。 */
    refit: (() => void) | undefined,
    /** 最後に表示位置を決めたときの広さ。 */
    last: Size = { width: 0, height: 0 };
  function move(to: View) {
    refit = undefined;
    last = room();
    view = hold(to, placed.all, last);
    area.classList.add("moving");
    // 見本を開く処理で、動きを途切れさせない。
    supply.pause();
    world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.scale})`;
    clearTimeout(calm);
    calm = setTimeout(rest, 140);
    if (!waiting) waiting = requestAnimationFrame(follow);
  }
  function follow() {
    waiting = 0;
    fill();
    overview();
    told.moved();
  }
  function rest() {
    area.classList.remove("moving");
    const inv = Math.min(6, Math.max(0.55, 1 / view.scale)),
      level: Level = levelOf(view.scale);
    world.style.setProperty("--inv", String(inv));
    area.dataset.level = level;
    if (sharp !== view.scale) {
      sharp = view.scale;
      area.classList.add("redraw");
      requestAnimationFrame(() =>
        requestAnimationFrame(() => area.classList.remove("redraw")),
      );
    }
    fill();
    label();
    supplyStills();
  }
  const overview = () =>
    map.draw(
      placed.all,
      placed.groups.values(),
      [...placed.cells].map(([id, r]) => [r, chosen?.id === id] as const),
      seen(view, room()),
    );

  // 見えている項目だけを、文書に置く。
  function fill() {
    const near = grow(seen(view, room()), 160 / view.scale),
      want = new Set(
        [...placed.cells].flatMap(([id, r]) =>
          meets(r, near) ||
          operating?.id === id ||
          shown.get(id)?.contains(document.activeElement)
            ? [id]
            : [],
        ),
      );
    for (const [id, e] of shown)
      if (!want.has(id)) {
        e.remove();
        shown.delete(id);
      }
    for (const id of want)
      if (!shown.has(id)) shown.set(id, draw(must(items.get(id)).item));
  }
  function draw(x: Item): HTMLElement {
    const r = must(placed.cells.get(x.id)),
      e = create("div", cards, {
        className: `cvItem ${x.kind ?? ""}${x.preview ? "" : " plain"}`,
      });
    Object.assign(e.style, {
      left: `${r.x}px`,
      top: `${r.y}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
    });
    e.dataset.item = x.id;
    e.dataset.face = faceOf(x);
    const b = create("button", e, {
      type: "button",
      className: "cvName",
      title: x.label,
    });
    b.dataset.pick = x.id;
    create("strong", b, {}, x.label);
    if (x.note) create("small", b, {}, x.note);
    if (x.preview) {
      const face = create("div", e, { className: "cvFace" });
      face.style.height = `${x.preview.height * shrink(x.preview)}px`;
    }
    const foot = create("div", e, { className: "cvMarks" });
    for (const m of x.marks ?? []) markOf(foot, m);
    state(e, x.id);
    return e;
  }
  /** 項目の、絞り込みの他の見た目を決めるもの。 */
  const faceOf = ({ quiet, ...x }: Item) =>
    JSON.stringify([x, placed.cells.get(x.id)]);
  const markOf = (parent: Element, m: Mark) =>
    create(
      "span",
      parent,
      { className: `cvMark ${m.kind ?? ""}`, title: m.title ?? "" },
      m.text,
    );

  // 静止した写し。見えていて、読める大きさの項目にだけ置く。
  function supplyStills() {
    const now = seen(view, room()),
      middle = { x: now.x + now.width / 2, y: now.y + now.height / 2 },
      far = (r: Rect) =>
        Math.hypot(r.x + r.width / 2 - middle.x, r.y + r.height / 2 - middle.y),
      list = [...placed.cells]
        .flatMap(([id, r]) => {
          const { preview } = must(items.get(id)).item;
          return preview && meets(r, now) && r.width * view.scale >= smallest
            ? [{ id, preview, far: far(r) }]
            : [];
        })
        .sort((a, b) => a.far - b.far)
        .slice(0, together),
      wanted = new Set(list.map((x) => x.id));
    for (const [id, e] of shown)
      if (!wanted.has(id) && operating?.id !== id)
        e.querySelector(".cvFace")?.replaceChildren();
    const put = () => {
      for (const { id, preview } of list) {
        // 操作中の見本を、遅れて届いた写しで置き換えない。
        if (id === operating?.id) continue;
        const face = shown.get(id)?.querySelector<HTMLElement>(".cvFace");
        if (!face) continue;
        const html = supply.get(preview);
        if (html !== undefined) {
          // 見本の所在が同じなら、置いた写しをそのまま使う。
          if (face.dataset.of === preview.url && face.childElementCount)
            continue;
          face.dataset.of = preview.url;
          const f = frameOf(preview);
          // スクリプトは動かさない。同じ起点にするのは、手元のファイルの CSS を読むためだけ。
          f.setAttribute("sandbox", "allow-same-origin");
          f.tabIndex = -1;
          f.inert = true;
          f.srcdoc = html;
          face.replaceChildren(f);
        } else if (!face.childElementCount || face.dataset.of !== preview.url)
          face.textContent = supply.failed(preview)
            ? "見本を表示できません"
            : "見本を用意しています";
      }
    };
    put();
    supply.want(operating ? [] : list.map((x) => x.preview), () => {
      if (!area.classList.contains("moving")) put();
    });
  }
  function frameOf(p: Preview): HTMLIFrameElement {
    const f = document.createElement("iframe");
    f.title = "見本";
    Object.assign(f.style, {
      width: `${p.width}px`,
      height: `${p.height}px`,
      transform: `scale(${shrink(p)})`,
    });
    return f;
  }

  // 選択と強調。
  const ofSection = (id: string) => items.get(id)?.section;
  const touches = (l: Link, c: Chosen): boolean =>
    c.kind === "link"
      ? l.id === c.id
      : [l.from, l.to].some(
          (x) =>
            x === c.id ||
            (c.kind === "section"
              ? ofSection(x) === c.id
              : ofSection(c.id) === x),
        );
  let related = new Set<string>();
  function relate() {
    related = new Set();
    if (!chosen) return;
    related.add(chosen.id);
    for (const l of links.values())
      if (touches(l, chosen)) {
        related.add(l.from);
        related.add(l.to);
      }
    if (chosen.kind === "section")
      for (const [id, x] of items) if (x.section === chosen.id) related.add(id);
  }
  function state(e: Element, id: string) {
    e.classList.toggle("on", chosen?.id === id);
    e.classList.toggle(
      "off",
      chosen
        ? !related.has(id) && !related.has(ofSection(id) ?? "")
        : !!items.get(id)?.item.quiet,
    );
    const b = e.querySelector(".cvName,button");
    if (chosen?.id === id) b?.setAttribute("aria-current", "true");
    else b?.removeAttribute("aria-current");
  }
  function emphasize() {
    relate();
    for (const [id, e] of shown) state(e, id);
    for (const e of boxes.children)
      state(e, must((e as HTMLElement).dataset.section));
    for (const [id, g] of paths) {
      const l = must(links.get(id)),
        on = !!chosen && touches(l, chosen);
      g.classList.toggle("on", on);
      g.classList.toggle("off", !!chosen && !on);
      // 何も選んでいないときは、主な線だけを示す。
      g.toggleAttribute("hidden", !on && !l.main);
    }
    overview();
    label();
  }
  /** 線の名前を置き直す。焦点のあった名前が残らなければ、焦点を面へ移す。 */
  function label() {
    const on = document.activeElement,
      link = names.contains(on) ? (on as HTMLElement).dataset.link : undefined;
    write();
    if (link === undefined) return;
    const same = [...names.children].find(
      (x) => (x as HTMLElement).dataset.link === link,
    );
    ((same as HTMLElement | undefined) ?? area).focus({ preventScroll: true });
  }
  /** 線の名前。項目とほかの名前に重ならない所にだけ置き、置けない数を数える。 */
  function write() {
    names.replaceChildren();
    unnamed = 0;
    const level = levelOf(view.scale),
      inv = Math.min(6, Math.max(0.55, 1 / view.scale)),
      now = seen(view, room()),
      list = [...links.values()].filter((l) =>
        chosen ? touches(l, chosen) : l.main && level === "near",
      );
    if (level === "far" && chosen?.kind !== "link") {
      unnamed = chosen ? list.length : 0;
      told.moved();
      return;
    }
    const taken: Rect[] = [...placed.cells.values()].filter((r) =>
      meets(r, now),
    );
    for (const l of list) {
      const points = placed.wires.get(l.id);
      if (!points) continue;
      const b = create("button", names, {
        type: "button",
        className: `cvLabel ${l.kind ?? ""}`,
      });
      b.dataset.link = l.id;
      create("span", b, {}, l.label);
      for (const m of l.marks ?? []) markOf(b, m);
      if (l.note && (level === "near" || chosen?.kind === "link"))
        create("small", b, {}, l.note);
      if (chosen?.id === l.id) b.setAttribute("aria-current", "true");
      const size = {
          width: b.offsetWidth * inv,
          height: b.offsetHeight * inv,
        },
        at = points
          .slice(1)
          .map((p, i) => ({ a: must(points[i]), b: p }))
          .sort(
            (p, q) =>
              Math.hypot(q.a.x - q.b.x, q.a.y - q.b.y) -
              Math.hypot(p.a.x - p.b.x, p.a.y - p.b.y),
          )
          .flatMap(({ a, b: c }) =>
            [0.5, 0.25, 0.75, 0.1, 0.9].map((t) => ({
              x: a.x + (c.x - a.x) * t - size.width / 2,
              y: a.y + (c.y - a.y) * t - size.height / 2,
              ...size,
            })),
          )
          .find((r) => meets(r, now) && !taken.some((x) => meets(x, r)));
      if (!at) {
        b.remove();
        unnamed++;
        continue;
      }
      taken.push(grow(at, 3 * inv));
      b.style.left = `${at.x}px`;
      b.style.top = `${at.y}px`;
    }
    told.moved();
  }
  function choose(to: Chosen | undefined, quiet = false) {
    if (operating && operating.id !== to?.id) leave();
    if (chosen?.id === to?.id && chosen?.kind === to?.kind) return;
    chosen = to;
    remember();
    emphasize();
    if (!quiet) told.chosen(chosen);
  }
  const remember = () => {
    if (drawing.key)
      kept.set(drawing.key, {
        ...(refit ? {} : { view: operating?.before ?? view }),
        chosen,
      });
  };

  // 全体・選択・見本の操作。
  const fit = (r: Rect, most = 1, margin?: number) =>
    move(fitTo(r, room(), most, margin));
  const fitAll = () => {
    fit(placed.all);
    refit = fitAll;
  };
  /** 図を開く。全体が収まると名前を読めないときは、読める倍率で始めの所から示す。 */
  const open = () => {
    fit(placed.all);
    const least =
      readable / Math.min(...[...placed.cells.values()].map((r) => r.width));
    if (view.scale < least && Number.isFinite(least)) {
      const { all } = placed,
        a = room(),
        at = (from: number, size: number, area: number) =>
          Math.max((area - size * least) / 2, 20) - from * least;
      move({
        scale: least,
        x: at(all.x, all.width, a.width),
        y: at(all.y, all.height, a.height),
      });
    }
    refit = open;
  };
  function show(c: Chosen, closer = false) {
    const r = rectOf(c);
    if (!r) return;
    const a = room(),
      now = seen(view, a);
    // 読める大きさで見えているなら、動かさない。
    if (
      !closer &&
      view.scale >= 0.45 &&
      r.x >= now.x &&
      r.y >= now.y &&
      r.x + r.width <= now.x + now.width &&
      r.y + r.height <= now.y + now.height
    )
      return;
    if (closer) fit(r, c.kind === "item" ? 2.2 : 1);
    else {
      const v = fitTo(r, a, 1);
      move({
        ...v,
        ...(c.kind === "item" && v.scale > 0.7
          ? fitTo(grow(r, 120), a, 0.9)
          : {}),
      });
    }
  }
  function operate(id: string) {
    const x = items.get(id)?.item,
      r = placed.cells.get(id);
    if (!x?.preview || !r || operating?.id === id) return;
    leave();
    choose({ kind: "item", id });
    const before = view;
    shown.get(id)?.remove();
    shown.delete(id);
    const face = {
      x: r.x,
      y: r.y + card.head,
      width: r.width,
      height: r.height - card.head - card.foot,
    };
    const frame = frameOf(x.preview);
    frame.className = "cvLive";
    frame.title = `${x.label} の見本（操作できる）`;
    operating = { id, before, frame };
    area.classList.add("operating");
    // 置く側が左右を畳んでから、広さに合わせる。
    told.moved();
    const most = 1 / shrink(x.preview),
      look = () => {
        fit(face, most, 12);
        refit = look;
      };
    look();
    fill();
    const e = must(shown.get(id));
    e.classList.add("live");
    frame.src = posed(x.preview.url, "live");
    find(e).replaceChildren(frame);
    frame.onload = () => frame.focus();
  }
  const find = (e: Element) => must(e.querySelector<HTMLElement>(".cvFace"));
  function leave() {
    if (!operating) return;
    const { id, before, frame } = operating;
    operating = undefined;
    frame.remove();
    const e = shown.get(id);
    e?.classList.remove("live");
    if (e) delete find(e).dataset.of;
    area.classList.remove("operating");
    told.moved();
    move(before);
    e?.querySelector<HTMLElement>(".cvName")?.focus({ preventScroll: true });
  }
  function restart() {
    if (!operating) return;
    const { frame } = operating;
    // 同じ所在を入れ直すと、始めの状態から開き直す。
    frame.src = `${frame.src}`;
  }
  const onLeave = (e: MessageEvent) => {
    if (
      operating &&
      e.source === operating.frame.contentWindow &&
      trusted(e.origin) &&
      e.data === leaveMessage
    )
      leave();
  };
  window.addEventListener("message", onLeave);

  // 選ぶ、つかんで動かす、拡縮する。
  const at = (t: Element): Chosen | undefined => {
    const data = (name: string) =>
        t.closest<HTMLElement | SVGElement>(`[data-${name}]`)?.dataset[name],
      link = data("link"),
      item = data("item"),
      section = data("section");
    return link
      ? { kind: "link", id: link }
      : item
        ? { kind: "item", id: item }
        : section
          ? { kind: "section", id: section }
          : undefined;
  };
  area.addEventListener("click", (e) => {
    const t = e.target as Element;
    const to = at(t);
    // 範囲の見出しだけが、まとまりを選ぶ。範囲の中の何もない所は、選択を外す。
    choose(to?.kind === "section" && !t.closest("button") ? undefined : to);
  });
  // キー。項目の上では隣の項目へ、キャンバスの上では表示位置を動かす。
  const steps: Readonly<Record<string, Point>> = {
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
  };
  const center = (): [number, number] => {
      const { width, height } = room();
      return [width / 2, height / 2];
    },
    /** to を、表示領域の点 where を動かさずに、倍率にする。 */
    scaleTo = (to: number, where = center()) => move(zoomAt(view, to, where)),
    step = (by: 1 | -1) =>
      scaleTo(
        nextZoom(view.scale * 100, by, limits.min * 100, limits.max * 100) /
          100,
      ),
    tool = hand(area, {
      take: (from) => {
        const was = view;
        return (to, ratio) => {
          const next = zoomAt(was, was.scale * ratio, from, to);
          move(next);
          return next.scale / was.scale;
        };
      },
      step,
      fit: () => fitAll(),
      actual: () => scaleTo(1),
      twice: (where, [target]) => {
        const to = target && at(target);
        if (operating) return;
        if (to && (to.kind !== "section" || target.closest("button"))) {
          show(to, true);
          return true;
        }
        if (Math.abs(view.scale - 1) < 0.005) fitAll();
        else scaleTo(1, where);
        return;
      },
      wheel: "All",
    });
  function beside(id: string, d: Point): string | undefined {
    const r = must(placed.cells.get(id)),
      mid = (x: Rect) => ({ x: x.x + x.width / 2, y: x.y + x.height / 2 }),
      o = mid(r);
    return [...placed.cells]
      .flatMap(([to, x]) => {
        const p = mid(x),
          along = (p.x - o.x) * d.x + (p.y - o.y) * d.y,
          off = Math.abs((p.x - o.x) * d.y) + Math.abs((p.y - o.y) * d.x);
        return to !== id && along > 1 && off < along * 1.5
          ? [{ to, far: along + off * 2 }]
          : [];
      })
      .sort((a, b) => a.far - b.far)[0]?.to;
  }
  area.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const own = (e.target as Element).closest<HTMLElement>("[data-item]")
        ?.dataset.item,
      by = steps[e.key];
    if (by && own) focus(beside(own, by) ?? own);
    else if (e.key === "2" && chosen) show(chosen, true);
    else if (e.key === "Escape" && operating) leave();
    else if (e.key === "Escape" && chosen) {
      choose(undefined);
    } else if (!tool.key(e)) return;
    e.preventDefault();
  });
  function focus(id: string) {
    show({ kind: "item", id });
    fill();
    shown
      .get(id)
      ?.querySelector<HTMLElement>(".cvName")
      ?.focus({ preventScroll: true });
  }
  // 入力欄の移動で、キャンバスの中身が独りでに送られないようにする。
  area.addEventListener("scroll", () => area.scrollTo(0, 0));

  const resized = new ResizeObserver(() => {
    const now = room();
    if (!now.width || !now.height) return;
    // 収めたままなら収め直し、そうでなければ、見ていた所の中央を保つ。
    if (refit) refit();
    else if (!last.width || !last.height) open();
    else
      move({
        ...view,
        x: view.x + (now.width - last.width) / 2,
        y: view.y + (now.height - last.height) / 2,
      });
  });
  resized.observe(area);

  function set(to: Drawing) {
    leave();
    remember();
    const before = kept.get(to.key),
      again = to.key === drawing.key,
      cells = to.sections.map((s) => ({
        id: s.id,
        cells: s.items.map((x) => ({ id: x.id, ...sizeOf(x) })),
      })),
      wires = (to.links ?? []).map(({ id, from: a, to: b }) => ({
        id,
        from: a,
        to: b,
      })),
      form = JSON.stringify([cells, wires, to.rows]);
    drawing = to;
    // 置き方に関わるものが同じなら、置き直さない。
    if (form !== shape) {
      placed = arrange(cells, wires, to.rows ? { rows: to.rows } : {});
      shape = form;
    }
    items = new Map(
      to.sections.flatMap((s) =>
        s.items.map((item) => [item.id, { item, section: s.id }] as const),
      ),
    );
    links = new Map((to.links ?? []).map((l) => [l.id, l]));
    area.setAttribute("aria-label", to.label);
    empty.hidden = items.size > 0;
    empty.textContent = to.empty ?? "示すものがありません。";
    // 示す内容の同じ項目は、写しごとそのまま残す。
    for (const [id, e] of shown) {
      const now = items.get(id)?.item;
      if (now && e.dataset.face === faceOf(now)) continue;
      e.remove();
      shown.delete(id);
    }
    boxes.replaceChildren();
    for (const s of to.sections) {
      const r = placed.groups.get(s.id);
      if (!r) continue;
      const e = create("div", boxes, { className: "cvSection" });
      Object.assign(e.style, {
        left: `${r.x}px`,
        top: `${r.y}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
      });
      e.dataset.section = s.id;
      const b = create("button", e, {
        type: "button",
        title: s.note ? `${s.label}　${s.note}` : s.label,
      });
      b.style.maxWidth = `calc(${r.width}px / var(--inv))`;
      create("strong", b, {}, s.label);
      if (s.note) create("small", b, {}, s.note);
    }
    lines.replaceChildren();
    paths = new Map();
    for (const l of links.values()) {
      const points = placed.wires.get(l.id);
      if (!points) continue;
      const g = document.createElementNS(svg, "g"),
        d = pathOf(points),
        end = must(points.at(-1)),
        before = must(points.at(-2));
      g.setAttribute("class", `cvLine ${l.kind ?? ""}`);
      g.dataset.link = l.id;
      for (const kind of ["hit", "ink"]) {
        const p = document.createElementNS(svg, "path");
        p.setAttribute("class", kind);
        p.setAttribute("d", d);
        g.append(p);
      }
      const head = document.createElementNS(svg, "path");
      head.setAttribute("class", "head");
      head.setAttribute("d", "M0 0L-9 -5L-9 5Z");
      head.style.transform = `translate(${end.x}px,${end.y}px) rotate(${Math.atan2(end.y - before.y, end.x - before.x)}rad) scale(var(--inv))`;
      g.append(head);
      lines.append(g);
      paths.set(l.id, g);
    }
    const held = before?.chosen;
    chosen =
      held &&
      (items.has(held.id) || links.has(held.id) || placed.groups.has(held.id))
        ? held
        : undefined;
    if (again && !refit) move(view);
    else if (before?.view) move(before.view);
    else open();
    rest();
    emphasize();
  }
  return {
    set,
    choose,
    show,
    focus,
    operate,
    leave,
    restart,
    step,
    fit: fitAll,
    get chosen() {
      return chosen;
    },
    get operating() {
      return operating?.id;
    },
    get scale() {
      return view.scale;
    },
    get state() {
      return {
        items: items.size,
        shown: shown.size,
        stills: area.querySelectorAll(".cvFace iframe").length,
        copies: supply.count,
        unnamed,
      };
    },
    can: (id: string): boolean => !!items.get(id)?.item.preview,
    stop() {
      supply.stop();
      resized.disconnect();
      clearTimeout(calm);
      cancelAnimationFrame(waiting);
      window.removeEventListener("message", onLeave);
      tool.stop();
      area.remove();
    },
  };
}
