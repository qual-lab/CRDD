/**
 * 描画の環境（ブランドとテーマ）の受け渡し。
 *
 * @responsibility 部品の名前を持たず、供給と読取りだけを行う。
 * @trace ARCH-000003
 */
import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import type { Environment } from "../../contracts/environment.ts";
import { must } from "../../contracts/must.ts";
import { assetUrl } from "./assets.ts";
import { brands, defaultBrand, defaultLocale, narrowWidth } from "./modes.ts";
import { useSettled } from "./presence.tsx";
/** 現在のブランドとテーマ。CSS 変数で表せない列挙値（向き・スクロール・大きさの方式）のテーマ差を、適用処理が求めるために読む。
 *  供給するのは共通の表示領域（BrandScope とそれを使う画面のルート）だけで、部品・画面は変えない。 */
export const standard: Environment = {
  brand: defaultBrand,
  theme: brands[defaultBrand]?.defaultTheme ?? "",
};
export const EnvironmentContext = createContext<Environment>(standard);
/** 文言のロケール。ブランド・テーマとは独立に選ぶ。 */
export const LocaleContext = createContext<string>(defaultLocale);
export const useBrand = (): string => useContext(EnvironmentContext).brand;
/** 現在のブランドとテーマが差し替える図柄。図柄を描く部品が、登録済みの図柄より優先して使う。 */
export function useBrandIcons(): Readonly<Record<string, string>> {
  const { brand, theme } = useContext(EnvironmentContext),
    b = brands[brand];
  return useMemo(
    () => ({ ...b?.icons, ...b?.themes[theme]?.icons }),
    [b, theme],
  );
}
/** 現在のブランドとテーマの名前と素材の所在。テーマが素材を持てば、それを使う。 */
export type BrandAsset = {
  readonly name: string;
  readonly logo: string;
  readonly image: string;
};
export function useBrandAsset(): BrandAsset {
  const { brand, theme } = useContext(EnvironmentContext);
  return useMemo(() => {
    const b = must(brands[brand]),
      at = (kind: "logo" | "image") =>
        assetUrl(must(b.assets[b.themes[theme]?.[kind] ?? b[kind]]));
    return { name: b.name, logo: at("logo"), image: at("image") };
  }, [brand, theme]);
}
/** この下の描画へブランドとテーマを渡す。theme を省くとブランドの既定。要素は作らない。 */
export function BrandScope({
  id,
  theme,
  children,
}: {
  id: string;
  theme?: string;
  children: ReactNode;
}) {
  const value = brands[id],
    current = theme ?? value?.defaultTheme ?? "",
    environment = useMemo(() => ({ brand: id, theme: current }), [id, current]);
  if (!value || value.reason)
    return <p role="status">{value?.reason || "利用できる設定がありません"}</p>;
  return (
    <EnvironmentContext.Provider value={environment}>
      {children}
    </EnvironmentContext.Provider>
  );
}
/** 画面のルート。ブランドとテーマの値・図柄・書体と、文言のロケールを、この下の部品すべてへ適用する。locale を省くと、囲む範囲のロケールを使う。
 *  size は高さの決め方で、Auto は置いた場所に従う（埋め込み）、Viewport は表示領域の高さいっぱいに置き、ルート自身は送らない（中の各領域が送る）。
 *  narrow は幅の判定（値は利用側が決める）で、狭い幅だけの共通の見せ方を選ぶ。 */
export function DesignRoot({
  brand,
  theme,
  narrow = false,
  size = "Auto",
  locale,
  children,
}: {
  brand: string;
  theme: string;
  locale?: string | undefined;
  narrow?: boolean;
  size?: "Auto" | "Viewport";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null),
    around = useContext(LocaleContext),
    language = locale ?? around;
  useSettled(ref, `${brand}/${theme}/${narrow}`);
  return (
    <BrandScope id={brand} theme={theme}>
      <LocaleContext.Provider value={language}>
        <div
          ref={ref}
          lang={language}
          className="system"
          data-brand={brand}
          data-mode={theme}
          data-narrow={narrow}
          data-root={size}
        >
          {children}
        </div>
      </LocaleContext.Provider>
    </BrandScope>
  );
}
const media = () => matchMedia(`(max-width:${narrowWidth}px)`),
  watch = (changed: () => void) => {
    const m = media();
    m.addEventListener("change", changed);
    return () => m.removeEventListener("change", changed);
  };
/** 表示領域が、UI の定義の狭い幅の条件に当たるか。 */
export const useNarrow = (): boolean =>
  useSyncExternalStore(
    watch,
    () => media().matches,
    // 画面のない所で描くときは、幅が分からない。広い幅として描き、画面に出たときに合わせる。
    () => false,
  );
