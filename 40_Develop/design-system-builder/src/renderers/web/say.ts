/**
 * 文言の表示。
 *
 * @responsibility 意味 ID と引数を、いまのブランドとロケールの文へ解く。解決は共通の処理（contracts/strings.ts）だけを使い、ここでは文言を持たない。
 * @trace ARCH-000003
 */

import { book } from "@product/words";
import { isValidElement, type ReactNode, useContext, useMemo } from "react";
import {
  fillString,
  isStr,
  resolveString,
  type Str,
} from "../../contracts/strings.ts";
import { EnvironmentContext, LocaleContext } from "./environment.tsx";

export { type Str, str as sayable } from "../../contracts/strings.ts";
/** いまのロケール。日付・曜日・数の書き方を選ぶ。 */
export const useLocale = (): string => useContext(LocaleContext);
/** 文言を文字へ解いた後の型。差し込む内容と関数は、そのまま。 */
export type Said<T> = [ReactNode] extends [T]
  ? T
  : T extends Str
    ? string
    : T extends (...args: never[]) => unknown
      ? T
      : T extends readonly (infer X)[]
        ? readonly Said<X>[]
        : T extends object
          ? { [K in keyof T]: Said<T[K]> }
          : T;
export type Say = <T>(value: T) => Said<T>;
const plain = (v: object): boolean => {
  const p: unknown = Object.getPrototypeOf(v);
  return (p === Object.prototype || p === null) && !isValidElement(v);
};
/** 値の中の文言をすべて解く。文言がなければ、渡した値をそのまま返す。 */
export function sayIn(brand: string, locale: string): Say {
  const seen = new WeakMap<object, unknown>(),
    one = (v: unknown): unknown => {
      if (!v || typeof v !== "object") return v;
      if (isStr(v))
        return fillString(
          resolveString(book, { brand, locale }, v.id).text,
          Object.fromEntries(
            Object.entries(v.params ?? {}).map(([k, x]) => [
              k,
              one(x) as string | number | readonly string[],
            ]),
          ),
          locale,
        );
      const list = Array.isArray(v);
      if (!list && !plain(v)) return v;
      if (seen.has(v)) return seen.get(v);
      let changed = false;
      const made = Object.entries(v).map(([k, x]) => {
        const y = one(x);
        if (y !== x) changed = true;
        return [k, y] as const;
      });
      const out = !changed
        ? v
        : list
          ? made.map(([, y]) => y)
          : Object.fromEntries(made);
      seen.set(v, out);
      return out;
    };
  return one as Say;
}
/** 文言を解く関数。given は、自身がこれから適用する外観（UI の構成が、描画の環境より内側で使う）。 */
export function useSay(given?: {
  brand: string;
  locale?: string | undefined;
}): Say {
  const around = useContext(EnvironmentContext).brand,
    language = useContext(LocaleContext),
    brand = given?.brand ?? around,
    locale = given?.locale ?? language;
  return useMemo(() => sayIn(brand, locale), [brand, locale]);
}
