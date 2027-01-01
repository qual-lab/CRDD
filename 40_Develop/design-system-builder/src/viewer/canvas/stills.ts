/**
 * 見本の静止した写しの供給。
 *
 * @responsibility 見本を一つずつ裏で開き、写しを受け取って枠を使い回す。写しは上限を超えると古いものから捨てる。何の見本かは知らない。
 * @trace ARCH-000003
 */
import { trusted } from "../common/channel.ts";
import { poseKey, type Still, stillMessage } from "./pose.ts";
import type { Size } from "./view.ts";

/** 見本の所在と、その見本を描く画面の大きさ。 */
export type Preview = Size & { url: string };
export type Stills = ReturnType<typeof stills>;
const most = 120,
  /** 応えない見本を待つ上限。次の見本へ進むためだけに使う。 */
  patience = 15_000;
export const posed = (url: string, as: string): string => {
  const to = new URL(url, location.href);
  to.searchParams.set(poseKey, as);
  return to.href;
};
const keyOf = (p: Preview) => `${p.width}x${p.height} ${p.url}`;
export function stills(host: HTMLElement) {
  const kept = new Map<string, string>(),
    /** 写しを受け取れなかった回数。重い間だけ間に合わないことがあるため、一度だけ、ほかの後に試し直す。 */
    missed = new Map<string, number>(),
    misses = (p: Preview) => missed.get(keyOf(p)) ?? 0;
  let queue: readonly Preview[] = [],
    tell: () => void = () => {},
    studio: HTMLIFrameElement | undefined,
    now: string | undefined,
    paused = false,
    timer: ReturnType<typeof setTimeout> | undefined;
  const receive = (e: MessageEvent) => {
    const data = e.data as Still | undefined;
    if (
      now &&
      e.source === studio?.contentWindow &&
      trusted(e.origin) &&
      data?.type === stillMessage &&
      typeof data.html === "string"
    )
      end(data.html || undefined);
  };
  window.addEventListener("message", receive);
  // 隠れている間は、描く合図が届かない。作りかけは失敗に数えずにやめ、見えるようになってから続ける。
  const turned = () => {
    if (!document.hidden) return next();
    clearTimeout(timer);
    now = undefined;
    studio?.remove();
    studio = undefined;
  };
  document.addEventListener("visibilitychange", turned);
  function end(html: string | undefined) {
    clearTimeout(timer);
    if (now) {
      if (html === undefined) missed.set(now, (missed.get(now) ?? 0) + 1);
      else {
        kept.set(now, html);
        for (const old of kept.keys()) {
          if (kept.size <= most) break;
          kept.delete(old);
        }
      }
    }
    now = undefined;
    tell();
    next();
  }
  function next() {
    if (now || paused || document.hidden) return;
    const left = queue.filter((x) => !kept.has(keyOf(x))),
      p = left.find((x) => !misses(x)) ?? left.find((x) => misses(x) < 2);
    if (!p) {
      // 使わない間は、見本を動かし続けない。
      studio?.remove();
      studio = undefined;
      return;
    }
    now = keyOf(p);
    studio?.remove();
    studio = document.createElement("iframe");
    studio.className = "cvStudio";
    studio.tabIndex = -1;
    studio.inert = true;
    studio.setAttribute("aria-hidden", "true");
    Object.assign(studio.style, {
      width: `${p.width}px`,
      height: `${p.height}px`,
    });
    studio.src = posed(p.url, "still");
    host.append(studio);
    timer = setTimeout(() => end(undefined), patience);
  }
  return {
    /** 要る見本を、要る順に渡す。前の求めは置き換わる。 */
    want(list: readonly Preview[], ready: () => void) {
      queue = list;
      tell = ready;
      paused = false;
      next();
    },
    /** 次に求められるまで、新しい見本を開かない。 */
    pause() {
      paused = true;
    },
    /** 写し。使ったものを新しい側へ移す。 */
    get(p: Preview): string | undefined {
      const key = keyOf(p),
        html = kept.get(key);
      if (html !== undefined) {
        kept.delete(key);
        kept.set(key, html);
      }
      return html;
    },
    failed: (p: Preview): boolean => misses(p) > 1,
    get count() {
      return kept.size;
    },
    stop() {
      window.removeEventListener("message", receive);
      document.removeEventListener("visibilitychange", turned);
      clearTimeout(timer);
      queue = [];
      now = undefined;
      studio?.remove();
      studio = undefined;
    },
  };
}
