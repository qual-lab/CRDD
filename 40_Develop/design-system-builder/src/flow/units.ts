/**
 * 構成を持つ定義の一覧から、遷移の抽出が読む単位を作る。
 *
 * @responsibility 検査を終えた配置と、定義の本文の読み取りを組にする。描画と生成物は読まない。
 * @trace ARCH-000003
 */
import { join } from "node:path";
import { sourceOf } from "../build/rules.ts";
import type { Definition } from "../contracts/attributes.ts";
import { must } from "../contracts/must.ts";
import type { Plan } from "../contracts/placement.ts";
import type { Product } from "../registry/collect.ts";
import { compositionsOf } from "../registry/compositions.ts";
import type { Unit, Units } from "./place.ts";
import { readingOf } from "./read.ts";

/** 使うときに初めて読む。製品にない部品までは読まない。 */
export function unitsOf(
  product: Product,
  definitions: readonly Definition[],
  plans: ReadonlyMap<string, Plan>,
): { units: Units; views: () => readonly Unit[] } {
  const all = new Map(
      compositionsOf(product, definitions).map((c) => [c.id, c]),
    ),
    by = new Map(definitions.map((d) => [d.owner, d])),
    ids = new Map(product.parts.map((p) => [p.key, p.id])),
    made = new Map<string, Unit>(),
    unit = (id: string): Unit => {
      const known = made.get(id);
      if (known) return known;
      const { kind, subject, dir } = must(all.get(id)),
        d = kind === "part" ? by.get(subject.name) : undefined,
        u: Unit = {
          id,
          kind,
          subject,
          plan: must(plans.get(id)),
          reading: readingOf(sourceOf(join(dir, "definition.ts")), subject),
          ...(d?.selects ? { selects: d.selects } : {}),
        };
      made.set(id, u);
      return u;
    };
  return {
    units: (t) => unit(t.id ?? must(ids.get(t.owner))),
    views: () =>
      [...all.values()].flatMap((c) => (c.kind === "part" ? [] : [unit(c.id)])),
  };
}
