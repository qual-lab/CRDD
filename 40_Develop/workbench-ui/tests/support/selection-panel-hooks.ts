/**
 * 設定パネルの試験で、同じマウント内の状態と効果を保持する。
 * @responsibility 一つのパネルの描画と破棄を合成し、実DOMやReactの実装を検証済みとは扱わない。
 * @trace ERB-IT-021
 * @boundary このモジュールを使う一つの試験インスタンスだけ。
 */

import type { DependencyList, EffectCallback, SetStateAction } from "react";

const state = new Map<number, unknown>();
const refs = new Map<number, { current: unknown }>();
const effects = new Map<
  number,
  {
    dependencies: DependencyList | undefined;
    cleanup: ReturnType<EffectCallback>;
  }
>();
const scheduled: (() => void)[] = [];
let position = 0;
let updatesAfterUnmount = 0;

export function useState<T>(initial: T) {
  const index = position++;
  if (!state.has(index)) state.set(index, initial);
  return [
    state.get(index) as T,
    (next: SetStateAction<T>) => {
      if (!state.has(index)) {
        updatesAfterUnmount++;
        return;
      }
      state.set(
        index,
        typeof next === "function"
          ? (next as (previous: T) => T)(state.get(index) as T)
          : next,
      );
    },
  ] as const;
}

export function useRef<T>(initial: T) {
  const index = position++;
  const ref = refs.get(index) ?? { current: initial };
  refs.set(index, ref);
  return ref as { current: T };
}

export function useEffect(
  effect: EffectCallback,
  dependencies?: DependencyList,
) {
  const index = position++;
  const previous = effects.get(index);
  if (
    dependencies &&
    previous?.dependencies?.length === dependencies.length &&
    dependencies.every((value, slot) =>
      Object.is(value, previous.dependencies?.[slot]),
    )
  )
    return;
  scheduled.push(() => {
    previous?.cleanup?.();
    effects.set(index, { dependencies, cleanup: effect() });
  });
}

/** 描画で予約した効果を描画終了後に反映する。 */
export function renderSelectionPanel<T>(render: () => T): T {
  position = 0;
  const value = render();
  for (const effect of scheduled.splice(0)) effect();
  return value;
}

/** マウントを終了し、同じ試験内に状態や効果を残さない。 */
export function unmountSelectionPanel() {
  for (const effect of effects.values()) effect.cleanup?.();
  effects.clear();
  scheduled.length = 0;
  state.clear();
  refs.clear();
}

/** 遅れて届いた応答による、破棄後の状態更新の試みを数える。 */
export function observeSelectionPanelUpdatesAfterUnmount() {
  return updatesAfterUnmount;
}
