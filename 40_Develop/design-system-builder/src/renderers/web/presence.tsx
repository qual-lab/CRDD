/**
 * 表示の出入り。
 *
 * @responsibility 条件で消えた中身を、退場の動きが終わるまで描き続ける。時間の計測・要素の一時保持・中断と片付けをここに閉じる。動かす属性と姿は部品の Token（Motion・Presence）が決め、表示の条件は置いた側が決める。
 * @trace ARCH-000003
 */
import {
  Fragment,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useReducer,
  useState,
} from "react";
import { present } from "./present.ts";
import { members } from "./target.ts";

const phase = "data-presence",
  /** 完了の知らせが届かないときに、終わる予定の時刻から待つ余裕（ms）。 */
  margin = 100;
const moving = (el: Element) =>
  el.getAnimations().filter((x) => x instanceof CSSTransition);
/** 一つの置き場所の、出入りの進み。 */
function passage() {
  const { held, ref } = members(() => {});
  /** 退場中の要素 → 退場の前に操作を受けていたか。 */
  const leaving = new Map<Element, boolean>();
  let last: ReactNode = null,
    shown: boolean | undefined,
    /** 退場の番号。途中で再表示したら進め、古い完了を捨てる。 */
    turn = 0,
    timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    turn++;
    clearTimeout(timer);
  };
  const enter = (list: readonly Element[]) => {
    const able = list.filter((x) => x.matches("[data-motion]"));
    for (const el of able) el.setAttribute(phase, "Enter");
    // 現れる前の姿を確定してから外し、表示中の姿まで動かす。
    for (const el of able) void getComputedStyle(el).opacity;
    for (const el of able) el.removeAttribute(phase);
  };
  /** 退場を始める。動くものがなければ false。 */
  const leave = (done: () => void): boolean => {
    const list = [...held].filter((x) => x.matches("[data-motion]"));
    if (!list.length) return false;
    // 動かない兄弟も、消えるまで残る。どれも、焦点・操作・読み上げから外す。
    for (const el of held) {
      leaving.set(el, (el as HTMLElement).inert);
      (el as HTMLElement).inert = true;
    }
    for (const el of list) el.setAttribute(phase, "Exit");
    const mine = ++turn;
    const wait = (): boolean => {
      const running = list.flatMap(moving);
      if (!running.length) return false;
      const end = Math.max(
          ...running.map(
            (x) =>
              Number(x.effect?.getComputedTiming().endTime ?? 0) -
              Number(x.currentTime ?? 0),
          ),
        ),
        next = (late: boolean) => {
          if (mine !== turn) return;
          clearTimeout(timer);
          if (late || !wait()) {
            turn++;
            done();
          }
        };
      clearTimeout(timer);
      timer = setTimeout(() => next(true), end + margin);
      // 中断された動きも、終わったものとして数える。続けて始まった動きがあれば、それも待つ。
      void Promise.allSettled(running.map((x) => x.finished)).then(() =>
        next(false),
      );
      return true;
    };
    return wait();
  };
  /** 退場をやめ、今見えている姿から戻す。 */
  const back = () => {
    stop();
    for (const [el, inert] of leaving) {
      (el as HTMLElement).inert = inert;
      el.removeAttribute(phase);
    }
  };
  return {
    ref,
    stop,
    last: () => last,
    /** 描画の確定ごとに、表示の有無の変化だけを扱う。 */
    settle: (now: boolean, children: ReactNode, redraw: () => void) => {
      const before = shown;
      shown = now;
      if (now) {
        last = children;
        if (before !== false) return;
        const kept = new Set(leaving.keys());
        back();
        leaving.clear();
        enter([...held].filter((x) => !kept.has(x)));
        return;
      }
      if (!before) return;
      const done = () => {
        leaving.clear();
        last = null;
        redraw();
      };
      if (!leave(done)) done();
    },
  };
}
/**
 * 条件付きの中身の、出入りを動かす。中身を `条件 && <部品/>` の形で渡す。
 *
 * - 部品の Motion.Target が挙げた属性だけが、Presence の Enter から現れ、Exit へ消える。動きのない部品は、その場で消える。
 * - 最初から表示している中身と、描き直しただけの中身は動かない。
 * - 退場中の中身は、操作・焦点・読み上げを受けない。途中で再表示すると、同じ要素が今の姿から戻る。
 */
export function Presence({ children }: { children?: ReactNode }) {
  const now = present(children),
    [way] = useState(passage),
    [, redraw] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => way.settle(now, children, redraw));
  useLayoutEffect(() => way.stop, [way]);
  return <Fragment ref={way.ref}>{now ? children : way.last()}</Fragment>;
}
/** テーマなどの切替（key の変化）では動かさず、すぐに新しい値で描く。ref は、切り替える範囲の要素。 */
export function useSettled(ref: RefObject<Element | null>, key: string): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: key が変わったときだけ行う
  useLayoutEffect(() => {
    for (const x of ref.current?.getAnimations({ subtree: true }) ?? [])
      if (
        x instanceof CSSTransition &&
        (x.effect as KeyframeEffect | null)?.target?.matches("[data-motion]")
      )
        x.finish();
  }, [ref, key]);
}
