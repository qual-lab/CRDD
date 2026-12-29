/**
 * 利用関係の読取り。
 *
 * @responsibility 定義だけから、現在の構成と利用関係を求める。見本・生成物は読まず、束ねる道具も読み込まない。
 * @trace ARCH-000003
 */

import type { Definition } from "../contracts/attributes.ts";
import { prepare } from "../registry/context.ts";
import { register } from "../registry/hooks.ts";
import { type Usage, usageOf } from "../registry/usage.ts";
/** 定義だけから求めた、構成と利用関係。 */
export async function read(
  root: string,
  id: string,
  area: string,
): Promise<{
  product: ReturnType<typeof prepare>["product"];
  definitions: readonly Definition[];
  usage: Usage;
}> {
  const context = prepare(root, id, area);
  register(context.modules);
  const { logical } = (await import(
    "../registry/logical.ts"
  )) as typeof import("../registry/logical.ts");
  return {
    product: context.product,
    definitions: logical.definitions,
    usage: usageOf(context.product, logical.definitions),
  };
}
