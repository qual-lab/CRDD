/**
 * 押せる領域の中にいることの受け渡し。
 *
 * @responsibility 親が操作を持つことを子の部品へ伝え、操作の入れ子を防ぐ。
 * @trace ARCH-000003
 */
import { createContext, useContext } from "react";
/** 押せる面（選べる Card・押せる行）の中であることを子へ伝える。中の部品は独立した操作を出さない（Identifier のコピーなど）。
 *  面の側が値を渡し、中の部品が読む。置き場所の部品の名前やクラスは参照しない。 */
export const Pressable = createContext(false);
export const usePressable = () => useContext(Pressable);
/** 押せる面の中に置けない要素（別の操作・入力・焦点の移る場所）。 */
export const nestedControls =
  'button,a[href],input,select,textarea,summary,[contenteditable=true],[tabindex]:not([tabindex="-1"])';
