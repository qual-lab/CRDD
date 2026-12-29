/**
 * 最前面に重ねた領域の中にいることの受け渡し。
 *
 * @responsibility 起点に合わせて浮かせた領域と対話が、中の部品へ重ねて開いたことを伝える。流れの中に置いた領域は伝えない。
 * @trace ARCH-000003
 */
import { createContext, useContext } from "react";
export const Floated = createContext(false);
export const useFloated = (): boolean => useContext(Floated);
