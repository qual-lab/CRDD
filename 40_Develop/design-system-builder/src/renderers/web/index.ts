/**
 * 生成した CMP・UDC・UI・SCR の描画と、見本・閲覧画面が読む公開入口。
 *
 * @packageDocumentation
 * @responsibility Viewer・見本・Node.js の処理を含まない。使う所のない名前は公開しない。
 * @trace ARCH-000003
 */

export type { Color } from "../../contracts/color.ts";
export type { Series } from "../../contracts/series.ts";
export {
  type Appearance,
  appear,
  type Derived,
  dress,
  type Keyword,
  type Styled,
  solid,
} from "./appearance.ts";
export { asked, lapsing, passing, settling } from "./asking.ts";
export { useUnloadGuard } from "./back.ts";
export { filled, start, useBehaved, useKept } from "./behave.ts";
export {
  type BrandAsset,
  BrandScope,
  DesignRoot,
  LocaleContext,
  useBrand,
  useBrandAsset,
  useNarrow,
} from "./environment.tsx";
export { useField } from "./field.ts";
export { useFloated } from "./floated.ts";
export { type Option, type Press, toOptions } from "./inputs.ts";
export { kept, tied } from "./kept.ts";
export { ModalScope, useModalScope } from "./modal.tsx";
export { brands, defaultBrand, type Mode } from "./modes.ts";
export { useAfterUpdate, useOffered, usePlaces } from "./places.ts";
export { Presence, useSettled } from "./presence.tsx";
export { counted, present } from "./present.ts";
export { usePressable } from "./pressable.ts";
export { idOf, PlaceScope, RememberScope, useKeptAs } from "./region.tsx";
export { type Str, sayable, useLocale, useSay } from "./say.ts";
