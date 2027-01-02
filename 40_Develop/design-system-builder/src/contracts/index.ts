/**
 * 定義（definition.ts）が読む公開入口。
 *
 * @packageDocumentation
 * @responsibility React・DOM・CSS を含まない。
 * @trace ARCH-000003
 */

export { attr, conditional, type Use } from "./attributes.ts";
export type {
  Definition,
  Method,
  Named,
  Placed,
  Property,
  ScreenDefinition,
  Style,
  Styles,
  UIDefinition,
} from "./authoring.ts";
export { nodes } from "./authoring.ts";
export type { Color } from "./color.ts";
export {
  all,
  any,
  bind,
  call,
  choose,
  concat,
  equals,
  event,
  given,
  not,
  present,
  raised,
  repeat,
  type Str,
  sequence,
  str,
  style,
  type Test,
  type Value,
} from "./composition.ts";
export { foldCase } from "./fold.ts";
export { messageKinds, messages } from "./messages.ts";
export { assignSeriesColors, legendOf, syntaxColors } from "./series.ts";
export type { InputSpec, Inputs, TypeName, Types } from "./shape.ts";
export { solid } from "./token-types.ts";
export * from "./zoom.ts";
