/**
 * 選択肢の扱い。
 *
 * @responsibility 適用先が持つ候補だけを渡す。表示用の「全…」は選択値にしない。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import type { Choices } from "./dom.ts";
export type Choice = {
  value: string;
  disabled: boolean;
  reason: string;
  all: string;
};
export function chooseFrom(
  list: Choices,
  current: string | null | undefined,
  initial: string | undefined,
  all = "",
): Choice {
  const keys = Object.keys(list),
    has = (k: string | null | undefined): k is string =>
      typeof k === "string" && Object.hasOwn(list, k);
  if (!keys.length)
    return {
      value: "",
      disabled: true,
      reason: "利用できる設定がありません",
      all: "",
    };
  const value = has(current)
    ? current
    : has(initial)
      ? initial
      : keys.length === 1
        ? must(keys[0])
        : "";
  return {
    value,
    disabled: keys.length === 1 || !!all,
    reason: keys.length === 1 ? "候補は1件" : all,
    all: keys.length > 1 ? all : "",
  };
}
