/**
 * 閲覧用の Web 描画の束（Design）。
 *
 * @responsibility 部品の公開入口に、見本・画面と共有する React を添える。
 * @trace ARCH-000003
 */
import "./host.ts";
import { input } from "@product/runtime";
import * as React from "react";

export * as builtIn from "@crdd/design/built-in";
export * from "@crdd/design/parts";
export { materials } from "@product/materials";
export * as jsx from "react/jsx-runtime";
export { createPortal } from "react-dom";
export * as dom from "react-dom/client";
export { drawnEvent } from "../../contracts/materials.ts";
// 見本の値も、部品と同じ書き方の CSS にする。
export {
  planesCSS,
  valueCSS,
  variable,
} from "../../renderers/web/bindings.ts";
// 見本に与える環境は、描画の束と同じ実体を使う。
export {
  EnvironmentContext,
  LocaleContext,
  useBrand,
  useBrandAsset,
  useNarrow,
} from "../../renderers/web/environment.tsx";
export * from "../../renderers/web/modes.ts";
export { useSettled } from "../../renderers/web/presence.tsx";
export { sayIn } from "../../renderers/web/say.ts";
export { React };
export const {
  semantic,
  entries,
  faces,
  differences,
  written,
  conditions,
  marks,
  outside,
} = input;
