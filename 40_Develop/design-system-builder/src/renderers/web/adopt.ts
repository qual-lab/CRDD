/**
 * 受け継いだ属性を、自身の根へ描く部品の構造。
 *
 * @responsibility 根を組み込みの要素で描く部品が受け継いだ属性を、継承元の要素ではなく、その部品自身が描くものとして数える。公開する経路・値・継承の記録は変えない。
 * @trace ARCH-000003
 */
import {
  type Attribute,
  type Declaration,
  type Declared,
  type Definition,
  type Node,
  type Slot,
  type Structure,
  slotAt,
  within,
} from "../../contracts/attributes.ts";
import { must } from "../../contracts/must.ts";
import { common, rootable } from "./bindings.ts";

/** owners は、根を組み込みの要素で描く部品。 */
export function adopt(s: Structure, owners: ReadonlySet<string>): Structure {
  if (!owners.size) return s;
  /** どの部品の根でも同じ描き方をする属性は、宣言した部品のまま数える。 */
  const shared = ({ path, property }: Slot) => {
    const part = path.slice(0, path.lastIndexOf("."));
    return !!common(part, property) || rootable(part, property);
  };
  const taken = (node: Node, x: Slot) =>
    owners.has(node.owner) &&
    !within(node, x.path) &&
    (x.origin === "inherit" || (x.origin === "own" && !!x.initial)) &&
    !shared(x);
  const known = new Map<Slot, Declared>(),
    byOf = (node: Node, x: Slot): Declared => {
      const had = known.get(x);
      if (had) return had;
      const from = x.from.split("."),
        made = taken(node, x)
          ? { owner: node.owner, variant: node.variant }
          : x.origin === "own"
            ? x.by
            : byOf(
                must(s.nodes.get(`${from[2]}.${from[3]}`)),
                slotAt(s, x.from),
              );
      known.set(x, made);
      return made;
    };
  const nodes = new Map(
      [...s.nodes].map(([ref, node]) => [
        ref,
        {
          ...node,
          slots: new Map(
            [...node.slots].map(([path, x]) => {
              const { initial, ...rest } = x,
                by = byOf(node, x);
              return [
                path,
                taken(node, x) ? { ...rest, by } : { ...x, by },
              ] as const;
            }),
          ),
        },
      ]),
    ),
    more = new Map<string, Declaration & { list: string[] }>();
  for (const node of s.nodes.values())
    for (const x of node.slots.values()) {
      if (!taken(node, x)) continue;
      const states = Object.keys(x.cells),
        key = [node.owner, x.path, ...states].join("|"),
        same = more.get(key);
      if (same) {
        same.list.push(node.variant);
        continue;
      }
      more.set(key, {
        owner: node.owner,
        path: x.path,
        property: x.property,
        list: [node.variant],
        states,
        ...(s.declared.some(
          (d) =>
            d.kinds &&
            d.owner === x.by.owner &&
            (x.path === d.path || x.path.endsWith(`.${d.path}`)),
        )
          ? { kinds: true }
          : {}),
        ...(x.role ? { role: x.role } : {}),
        ...(x.side ? { side: x.side } : {}),
      });
    }
  /** 接続を決めるときに、自身の属性と同じように読める形。値は使わない。 */
  const written = (d: Declaration): Attribute => ({
    part: d.path.slice(0, d.path.lastIndexOf(".")),
    property: d.property,
    variant: d.list,
    source: (d.states.some(Boolean)
      ? Object.fromEntries(d.states.map((k) => [k, "Value.None"]))
      : "Value.None") as Attribute["source"],
    ...(d.kinds ? { kinds: true } : {}),
    ...(d.role ? { role: d.role } : {}),
    ...(d.side ? { side: d.side } : {}),
  });
  const list = [...more.values()];
  return {
    ...s,
    nodes,
    declared: [...s.declared, ...list],
    definitions: s.definitions.map((d): Definition => {
      const own = list.filter((x) => x.owner === d.owner);
      return own.length
        ? { ...d, attributes: [...d.attributes, ...own.map(written)] }
        : d;
    }),
  };
}
