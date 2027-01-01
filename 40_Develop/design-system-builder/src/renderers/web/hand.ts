/**
 * 広い面を、つかんで動かす操作。
 *
 * @responsibility マウス・指・ホイール・キーの入力を読み、つかむ・動かす・拡縮する、に分ける。押しただけの操作は、面の上の項目へそのまま渡す。描き方と、面の意味は知らない。
 * @trace ARCH-000003
 */
import { type Point, pinch } from "./panzoom.ts";

/** つかんだ点を to へ移し、倍率を、つかんだときの ratio 倍にする。範囲に収めた後の、実際の比を返す。 */
export type Carry = (to: Point, ratio: number) => number;
/** 動かされる面。位置はどれも、面の左上からの画面上の距離。 */
export type Ground = {
  /** 点をつかむ。つかめるものがなければ undefined。 */
  take: (at: Point) => Carry | undefined;
  /** つかんでいたものを放した。 */
  settle?: () => void;
  step: (direction: 1 | -1) => void;
  fit: () => void;
  actual: () => void;
  /** 同じ所を続けて二度押した。path は、一度目に押したものから面までの並び。true を返すと、二度目を、いま下にある項目へ渡さない。 */
  twice: (at: Point, path: readonly Element[]) => boolean | undefined;
  /** Zoom は、面に焦点がある間の拡縮だけを受け取り、移動はブラウザーの送りに任せる。All は、移動も受け取る。 */
  wheel: "Zoom" | "All";
};
/** 引いても動かさない所。編集する欄、写せる文字、それ自身が引いて動くもの。 */
const own =
  "input,select,textarea,[contenteditable]:not([contenteditable=false]),[data-selectable=true],[data-drag]";
/** この距離（画面の px）を超えたら、押したのではなく、引いたとみなす。 */
export const slack = (kind: string): number => (kind === "touch" ? 8 : 4);
/** 指を離してから、押したことが届くまで待つ上限（ミリ秒）。 */
const late = 400;
type Finger = Pick<PointerEvent, "pointerId" | "pointerType">;
const line = 16,
  arrow = { near: 64, far: 256 } as const,
  arrows: Readonly<Record<string, Point>> = {
    ArrowLeft: [1, 0],
    ArrowRight: [-1, 0],
    ArrowUp: [0, 1],
    ArrowDown: [0, -1],
  };
/** ホイールの一回分を、移動量か、倍率の比として読む。二本指の拡縮は、ブラウザーが Ctrl の付いたホイールとして知らせる。 */
export function wheelOf(
  e: Pick<
    WheelEvent,
    "deltaX" | "deltaY" | "deltaMode" | "ctrlKey" | "metaKey" | "shiftKey"
  >,
  page: number,
): { by: Point } | { ratio: number } {
  const unit = e.deltaMode === 1 ? line : e.deltaMode === 2 ? page : 1,
    x = e.deltaX * unit,
    y = e.deltaY * unit;
  if (e.ctrlKey || e.metaKey)
    // 指の拡縮は細かく、ホイールの一目盛りは大きく届く。
    return {
      ratio: Math.exp(
        -Math.max(-60, Math.min(60, y)) * (Math.abs(y) < 20 ? 0.01 : 0.004),
      ),
    };
  return { by: e.shiftKey && !x ? [-y, 0] : [-x, -y] };
}
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** area の上の操作を ground へ結ぶ。key は、面が受け取るキーなら処理して true を返す。 */
export function hand(
  area: HTMLElement,
  ground: Ground,
): { key: (e: KeyboardEvent) => boolean; stop: () => void } {
  const all = new AbortController(),
    fingers = new Map<number, Point>();
  let during: AbortController | undefined,
    box = { left: 0, top: 0 },
    held: { at: Point; spread: number; carry: Carry } | undefined,
    moved = false,
    /** ハンドツールで押した。動かさずに離しても、下の項目を押さない。 */
    mute = false,
    /** Space を押している間。used は、その間に面を動かしたか。 */
    space: { used: boolean } | undefined,
    last: { at: Point; time: number; path: readonly Element[] } | undefined,
    /** 引いた直後か、ハンドツールで押した直後で、届く押した知らせを項目へ渡さない間。 */
    quiet: number | undefined,
    turn: { at: Point; time: number; ratio: number; carry: Carry } | undefined;
  const local = (e: MouseEvent): Point => [
      e.clientX - box.left,
      e.clientY - box.top,
    ],
    place = () => {
      const r = area.getBoundingClientRect();
      box = { left: r.left + area.clientLeft, top: r.top + area.clientTop };
    },
    mark = (name: "hand" | "panning", on: boolean) =>
      area.toggleAttribute(`data-${name}`, on),
    spread = () => {
      const [a, b] = [...fingers.values()];
      return a && b ? pinch(a, b) : { center: a ?? [0, 0], distance: 0 };
    };
  /** いまの指の位置で、つかみ直す。指の数が変わっても、面は動かない。 */
  function grip() {
    const { center, distance } = spread(),
      carry = ground.take(center as Point);
    held = carry && { at: center as Point, spread: distance, carry };
  }
  /** 次の操作には、渡さない間を残さない。 */
  const heard = () => {
    clearTimeout(quiet);
    quiet = undefined;
  };
  function start() {
    moved = true;
    last = undefined;
    if (space) space.used = true;
    mark("panning", true);
    // 離れた所へ動いても続け、途中の項目を光らせない。
    for (const id of fingers.keys()) area.setPointerCapture(id);
  }
  /** 放す。押したままの指は覚えておき、離したときの項目への操作を止める。 */
  function drop() {
    if (!held) return;
    held = undefined;
    mark("panning", false);
    for (const id of fingers.keys())
      if (area.hasPointerCapture(id)) area.releasePointerCapture(id);
    if (moved) ground.settle?.();
  }
  function end({ pointerId: id, pointerType }: Finger) {
    if (!fingers.delete(id)) return;
    if (fingers.size) {
      if (held) grip();
      return;
    }
    during?.abort();
    drop();
    if (!moved && !mute) return;
    // 動かした直後に届く一回だけを止める。次の操作には残さない。指では、離した少し後に届く。
    heard();
    quiet = window.setTimeout(heard, pointerType === "touch" ? late : 0);
  }
  function follow(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return;
    // 窓の外で離した知らせは届かない。戻ったときに押していなければ、終わりとする。
    if (e.pointerType === "mouse" && !e.buttons) return end(e);
    const to = local(e);
    if (!held) {
      // 途中で放した後の指。次につかむときに、いまの位置から始める。
      fingers.set(e.pointerId, to);
      return;
    }
    if (!moved) {
      if (far(to, held.at) < slack(e.pointerType)) return;
      start();
    }
    fingers.set(e.pointerId, to);
    const { center, distance } = spread();
    held.carry(
      center as Point,
      held.spread ? distance / Math.max(1, held.spread) : 1,
    );
  }
  const on = <K extends keyof HTMLElementEventMap>(
      kind: K,
      run: (e: HTMLElementEventMap[K]) => void,
      passive = true,
    ) =>
      area.addEventListener(kind, run, {
        capture: true,
        passive,
        signal: all.signal,
      }),
    /** 面の上の、引く操作を自身で受け持つ所。 */
    kept = (e: Event) => {
      const t = (e.target as Element).closest(own);
      return !!t && t !== area && area.contains(t);
    },
    /** 送りのつまみの上。 */
    barred = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      return (
        (t.scrollHeight > t.clientHeight || t.scrollWidth > t.clientWidth) &&
        t.clientWidth > 0 &&
        (e.offsetX >= t.clientWidth || e.offsetY >= t.clientHeight)
      );
    },
    /** 何の上でも面をつかむ操作。 */
    forced = (e: MouseEvent) => e.button === 1 || (e.button === 0 && !!space);
  on("pointerdown", (e) => {
    if (e.button > 1 || (!forced(e) && (kept(e) || barred(e)))) return;
    if (forced(e)) e.stopPropagation();
    // 前の操作の終わりが届いていないときは、ここで終える。
    if (e.isPrimary)
      for (const pointerId of [...fingers.keys()])
        end({ pointerId, pointerType: e.pointerType });
    heard();
    turn = undefined;
    if (!fingers.size) {
      place();
      moved = false;
      mute = forced(e) && !e.button;
      during = new AbortController();
      const o = { capture: true, signal: during.signal };
      window.addEventListener("pointermove", follow, o);
      for (const kind of ["pointerup", "pointercancel"] as const)
        window.addEventListener(kind, end, o);
      window.addEventListener(
        "keydown",
        (x) => {
          if (x.key !== "Escape" || !moved || !held) return;
          x.stopImmediatePropagation();
          x.preventDefault();
          drop();
        },
        o,
      );
    }
    fingers.set(e.pointerId, local(e));
    grip();
    if (held && fingers.size > 1) start();
  });
  on(
    "mousedown",
    (e) => {
      // 項目への焦点の移動・文字の選択と、中ボタンの自動の送りを起こさない。
      if (!forced(e) || !held) return;
      e.preventDefault();
      e.stopPropagation();
    },
    false,
  );
  // 指は、押した項目がはじめに捕捉している。面へ移したときの、項目からの知らせは、失ったことではない。
  on("lostpointercapture", (e) => {
    if (e.target === area && fingers.has(e.pointerId)) drop();
  });
  on(
    "dragstart",
    (e) => {
      if (!kept(e)) e.preventDefault();
    },
    false,
  );
  const whole = { capture: true, signal: all.signal },
    swallow = (e: Event) => {
      e.stopImmediatePropagation();
      e.preventDefault();
    };
  for (const kind of ["pointerdown", "keydown"] as const)
    window.addEventListener(kind, heard, whole);
  window.addEventListener(
    "auxclick",
    (e) => {
      if (quiet !== undefined) swallow(e);
    },
    whole,
  );
  // 一度目の応答で、面が動くことも、面の外のものが下に来ることもある。二度目は、どこに届いても、一度目に押したものへの操作とする。
  window.addEventListener(
    "click",
    (e) => {
      // キーや処理から押した click は、回数を持たない。
      if (!e.detail) return;
      if (quiet !== undefined) {
        last = undefined;
        swallow(e);
        return;
      }
      const path = e.composedPath() as Element[],
        outside = !path.includes(area);
      if (outside ? !last : kept(e)) return;
      place();
      const at = local(e),
        first =
          last && e.timeStamp - last.time < 400 && far(at, last.at) < line
            ? last
            : undefined;
      last =
        first || outside
          ? undefined
          : {
              at,
              time: e.timeStamp,
              path: path.slice(0, path.indexOf(area) + 1),
            };
      if (first && ground.twice(at, first.path)) swallow(e);
    },
    whole,
  );
  on(
    "wheel",
    (e) => {
      const read = wheelOf(e, area.clientHeight);
      // 送った後の拡縮は、送る前の表示から計算しない。
      if ("by" in read) turn = undefined;
      if (
        ground.wheel === "Zoom" &&
        ("by" in read || !area.contains(document.activeElement))
      )
        return;
      e.preventDefault();
      if (fingers.size) return;
      place();
      const at = local(e);
      if ("by" in read) {
        ground.take(at)?.([at[0] + read.by[0], at[1] + read.by[1]], 1);
        ground.settle?.();
        return;
      }
      // 続けて回す間は、始めにつかんだ点から計算し、丸めの誤差をためない。
      if (!turn || far(at, turn.at) || e.timeStamp - turn.time > 200) {
        const carry = ground.take(at);
        turn = carry && { at, ratio: 1, time: 0, carry };
      }
      if (!turn) return;
      turn.time = e.timeStamp;
      turn.ratio = turn.carry(at, turn.ratio * read.ratio);
    },
    false,
  );
  const release = (e?: KeyboardEvent) => {
    if (!space || (e && e.key !== " ")) return;
    // 面を動かすために押していた Space で、焦点のあるボタンを押さない。
    if (space.used) e?.preventDefault();
    space = undefined;
    mark("hand", false);
  };
  window.addEventListener("keyup", release, whole);
  window.addEventListener(
    "blur",
    () => {
      drop();
      release();
    },
    { signal: all.signal },
  );
  return {
    key(e) {
      const t = e.target as Element;
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        !area.contains(t) ||
        (t !== area && t.closest(own))
      )
        return false;
      turn = undefined;
      if (e.key === " ") {
        space ??= { used: false };
        mark("hand", true);
        // 項目の上では、その項目を押すキーのままにする。
        return t === area;
      }
      const by = t === area && arrows[e.key];
      if (by) {
        const far = e.shiftKey ? arrow.far : arrow.near;
        ground.take([0, 0])?.([by[0] * far, by[1] * far], 1);
        ground.settle?.();
      } else if (e.key === "+" || e.key === "=" || e.key === ";")
        ground.step(1);
      else if (e.key === "-") ground.step(-1);
      else if (e.key === "0") ground.fit();
      else if (e.key === "1") ground.actual();
      else if (e.key === "Escape" && space) release();
      else return false;
      return true;
    },
    stop() {
      drop();
      during?.abort();
      all.abort();
      heard();
      release();
    },
  };
}
