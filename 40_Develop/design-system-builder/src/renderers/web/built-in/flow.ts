/**
 * 文の流れの中であることの受け渡し。
 *
 * @responsibility 段落・ボタンの中に置いた領域が、その中に置ける要素を選べるようにする。
 * @trace ARCH-000003
 */
import { createContext } from "react";
export const Flow = createContext(false);
