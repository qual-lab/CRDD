/**
 * 定義の論理構造の組立。
 *
 * @responsibility 製品の範囲の定義と方針から、テーマの差と出力先に関わらない一つの構造を作る。誤りには定義のファイルを添える。
 * @trace ARCH-000003
 */

import { catalog } from "@product/catalog";
import { definitions } from "@product/definitions";
import { roles } from "@product/roles";
import { Misfit, type Structure, structure } from "../contracts/attributes.ts";
/** 定義の論理構造。テーマの差と出力先に関わらず一つで、すべての論理 ID・直接の参照・由来を持つ。 */
export const customs: ReadonlySet<string> = new Set(
  catalog.filter((it) => it.custom).map((it) => it.key),
);
const build = (): Structure => {
  try {
    return structure(
      definitions,
      new Map(catalog.map((it) => [it.key, "Components"])),
      roles,
      customs,
    );
  } catch (e) {
    const id =
      e instanceof Misfit
        ? catalog.find((it) => it.key === e.owner)?.id
        : undefined;
    throw id
      ? Error(`${id}/definition.ts：${(e as Error).message}`, { cause: e })
      : e;
  }
};
export const logical = build();
