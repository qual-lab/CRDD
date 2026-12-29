/**
 * 画面（Web）と Viewer が使う一覧。
 *
 * @responsibility 共通の入口（generator/design.ts）からは読まない。
 * @trace ARCH-000003
 */

import type { Mode } from "@product/catalog";
import { input } from "@product/runtime";
import { defaultLocale, locales } from "@product/words";
import { must } from "../../contracts/must.ts";

export type { Mode };
export { defaultLocale, locales };
export const { css, brands, defaultBrand, narrowWidth } = input;
export const defaultMode = input.defaultMode as Mode;
/** URL の指定から、使えるブランドとそのテーマ・ロケールを選ぶ。指定がないか、そのブランドにないテーマなら、ブランドの既定のテーマにする。 */
export function requested(search = location.search): {
  brand: string;
  theme: Mode;
  locale: string;
} {
  const query = new URLSearchParams(search),
    b = query.get("brand") ?? "",
    t = query.get("theme") ?? "",
    l = query.get("locale") ?? "",
    brand = Object.hasOwn(brands, b) ? b : defaultBrand,
    { themes, defaultTheme } = must(brands[brand]);
  return {
    brand,
    theme: (Object.hasOwn(themes, t) ? t : defaultTheme) as Mode,
    locale: locales[brand]?.includes(l) ? l : defaultLocale,
  };
}
