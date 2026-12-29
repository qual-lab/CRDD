/**
 * 論理 ID の値の CSS。
 *
 * @responsibility 解いた値を、論理 ID の属性に合わせた CSS へ変える。属性・型と CSS の対応は bindings.ts、状態の選択子は states.ts が持つ。
 * @trace ARCH-000003
 */

import { locate } from "../../contracts/attributes.ts";
import { must } from "../../contracts/must.ts";
import type { Token } from "../../contracts/token-types.ts";
import { logical } from "../../registry/logical.ts";
import { valueCSS } from "./bindings.ts";
/** 論理 ID の属性の名前。共通の役割では末尾の名前。 */
export const propertyAt = (id: string): string =>
  locate(logical, id)?.slot.property ?? must(id.split(".").at(-1));
/** 解いた値の CSS。id は、値の意味を決める論理 ID。 */
export const tokenCSS = ({ $type, $value }: Token, id: string): string =>
  valueCSS($type, $value, propertyAt(id));
