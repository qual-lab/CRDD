/**
 * 部品を使う場所だけの意匠・レイアウトの差（公開入力 appearance）の型。
 *
 * @responsibility 公開する属性・型・標準値は、定義（definition.ts）から組み立てる @product/appearance が持つ。検証と値の選択は evaluate.ts、画面への適用（局所変数・data 属性）は renderers/web/appearance.ts。
 * @trace ARCH-000003
 */
import type { Appearances, Keyword } from "@product/appearance";
export type Owner = keyof Appearances;
export type VariantOf<O extends Owner> = keyof Appearances[O] & string;
/** Variant を一つに決められない場所では、公開する属性を持つ Variant のどれかの形で受け、持たない属性は描画時に知らせる。 */
export type Appearance<
  O extends Owner,
  V extends VariantOf<O> = VariantOf<O>,
> = V extends unknown ? Appearances[O][V] : never;
/** variant と appearance の組。D は variant を省いたときの標準。 */
export type Styled<
  O extends Owner,
  D extends VariantOf<O>,
  V extends VariantOf<O> = VariantOf<O>,
> =
  | { [K in V]: { variant: K; appearance?: Appearances[O][K] | undefined } }[V]
  | { variant?: D | undefined; appearance?: Appearances[O][D] | undefined }
  | { variant?: V | undefined; appearance?: undefined };
export type { Keyword };
