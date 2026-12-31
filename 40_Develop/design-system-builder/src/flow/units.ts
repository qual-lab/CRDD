/**
 * 構成を持つ定義の一覧から、遷移の抽出が読む単位を作る。
 *
 * @responsibility 検査を終えた配置と、定義の本文の構文木を組にする。描画と生成物は読まない。
 * @trace ARCH-000003
 */
import { join } from "node:path";
import { sourceOf } from "../build/rules.ts";
import type { Definition } from "../contracts/attributes.ts";
import { must } from "../contracts/must.ts";
import { plan } from "../contracts/placement.ts";
import { ownedTypes, shapeOf, type Types } from "../contracts/shape.ts";
import type { Product } from "../registry/collect.ts";
import { compositionsOf, placeable } from "../registry/compositions.ts";
import type { Unit, Units } from "./tree.ts";

/** 使うときに初めて読む。製品にない部品までは読まない。 */
export function unitsOf(
  product: Product,
  definitions: readonly Definition[],
): { units: Units; views: () => readonly Unit[] } {
  const entry = placeable(product, definitions),
    all = compositionsOf(product, definitions),
    by = new Map(definitions.map((d) => [d.owner, d])),
    made = new Map<string, Unit>(),
    /** 自身の型に、通知の引数で借りている、ほかの所有者の型を合わせたもの。 */
    borrowing = ({ inputs, types = {} }: Unit["subject"]): Types => {
      const owners = new Set(
        Object.values(inputs ?? {}).flatMap((x) =>
          typeof x === "string"
            ? []
            : (x.args ?? []).flatMap((t) =>
                shapeOf(t).any.flatMap(({ name }) => {
                  const [owner, own] = name.split(".");
                  return owner && own ? [owner] : [];
                }),
              ),
        ),
      );
      return Object.assign(
        {},
        types,
        ...[...owners].map((o) =>
          ownedTypes(
            o,
            all.find((x) => x.subject.name === o)?.subject.types ?? {},
          ),
        ),
      );
    },
    unit = (id: string): Unit => {
      const known = made.get(id);
      if (known) return known;
      const c = must(all.find((x) => x.id === id)),
        d = c.kind === "part" ? by.get(c.subject.name) : undefined,
        u: Unit = {
          id,
          key: c.kind === "part" ? c.subject.name : id,
          kind: c.kind,
          subject: c.subject,
          types: borrowing(c.subject),
          plan: plan(c.subject, entry),
          source: sourceOf(join(c.dir, "definition.ts")),
          ...(d?.selects ? { selects: d.selects } : {}),
        };
      made.set(id, u);
      return u;
    },
    ids = new Map(product.parts.map((p) => [p.key, p.id]));
  return {
    units: (t) => unit(t.id ?? must(ids.get(t.owner))),
    views: () => all.filter((c) => c.kind !== "part").map((c) => unit(c.id)),
  };
}
