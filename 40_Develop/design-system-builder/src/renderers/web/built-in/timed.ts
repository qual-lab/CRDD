/**
 * 見せていた時間の計測。
 *
 * @responsibility 見えていて、触れていない間だけを数える。時間が過ぎた後に何をするかは、置いた側が決める。
 * @trace ARCH-000003
 */
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { afterward } from "./shared.ts";

export type Timed = {
  duration?: number | undefined;
  onElapsed?: (() => void) | undefined;
  onPaused?: ((left: number) => void) | undefined;
};
export function useTimed(
  at: RefObject<HTMLElement | null>,
  { duration, onElapsed, onPaused }: Timed,
): void {
  const told = useRef({ onElapsed, onPaused, duration }),
    again = useRef<(ms: number) => void>(undefined),
    used = useRef(duration),
    on = duration !== undefined;
  useLayoutEffect(() => {
    told.current = { onElapsed, onPaused, duration };
  });
  useEffect(() => {
    const el = at.current;
    if (!on || !el) return;
    used.current = told.current.duration;
    let left = used.current ?? 0,
      from: number | undefined,
      timer: ReturnType<typeof setTimeout> | undefined,
      over = el.matches(":hover"),
      within = el.contains(document.activeElement),
      done = false;
    const stop = () => {
      if (from === undefined) return;
      clearTimeout(timer);
      left = Math.max(0, left - (performance.now() - from));
      from = undefined;
    };
    /** 読んでいる途中・操作の途中・隠れたタブでは止め、離れたら残りから続ける。 */
    const settle = () => {
      if (over || within || document.hidden) return stop();
      if (from !== undefined || done) return;
      from = performance.now();
      timer = setTimeout(() => {
        done = true;
        from = undefined;
        afterward(() => told.current.onElapsed?.());
      }, left);
    };
    const events: readonly [EventTarget, string, (e: Event) => void][] = [
      [
        el,
        "pointerenter",
        (e) => {
          over = (e as PointerEvent).pointerType !== "touch";
        },
      ],
      [
        el,
        "pointerleave",
        () => {
          over = false;
        },
      ],
      [
        el,
        "focusin",
        () => {
          within = true;
        },
      ],
      [
        el,
        "focusout",
        (e) => {
          within = el.contains((e as FocusEvent).relatedTarget as Node | null);
        },
      ],
      [document, "visibilitychange", () => {}],
    ];
    const heard = events.map(([on, name, run]) => {
      const f = (e: Event) => {
        run(e);
        settle();
      };
      on.addEventListener(name, f);
      return () => on.removeEventListener(name, f);
    });
    again.current = (ms) => {
      stop();
      left = ms;
      done = false;
      settle();
    };
    settle();
    return () => {
      again.current = undefined;
      for (const off of heard) off();
      stop();
      if (!done) afterward(() => told.current.onPaused?.(left));
    };
  }, [at, on]);
  // 見せている途中で時間が替わったら、その時間から数え直す。外れたとは知らせない。
  useEffect(() => {
    if (duration === undefined || used.current === duration) return;
    used.current = duration;
    again.current?.(duration);
  }, [duration]);
}
