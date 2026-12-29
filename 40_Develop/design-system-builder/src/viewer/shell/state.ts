/**
 * 閲覧の状態。
 *
 * @responsibility 閲覧中の版（出力の所在）ごとに分け、位置・開閉・選択だけを残す。入力の中身は残さない。
 * @trace ARCH-000003
 */
import { rootUrl } from "../common/index.ts";
import type { TreeState } from "./tree.ts";
export type State = TreeState & {
  product?: string;
  brand?: string;
  theme?: string;
  page?: Record<string, string>;
  y: Record<string, number>;
};
export function restore(kind: string): { state: State; persist: () => void } {
  const key = `visual-design:${rootUrl.href}${kind}`;
  let state: State = { y: {} };
  // 前回の続き（製品・ページ・ブランド・テーマ）は窓をまたいで残し、位置は同じ窓だけで残す。
  try {
    state = {
      ...JSON.parse(localStorage.getItem(key) || "{}"),
      y: {},
      ...JSON.parse(sessionStorage.getItem(key) || "{}"),
    };
  } catch {
    /* 保存できない環境では毎回初期値から始める */
  }
  return {
    state,
    persist() {
      const { product, brand, theme, page } = state;
      try {
        sessionStorage.setItem(key, JSON.stringify(state));
        localStorage.setItem(
          key,
          JSON.stringify({ product, brand, theme, page }),
        );
      } catch {
        /* 同上 */
      }
    },
  };
}
