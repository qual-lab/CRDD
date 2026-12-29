/**
 * 図柄の利用先。
 *
 * @responsibility 定義が渡す値から、図柄を指定する場所を集める。手で書いた一覧は持たない。計算して選ぶところは、キーを推測せず「動的」と示す。
 * @trace ARCH-000003
 */
import { must } from "../contracts/must.ts";
import type { Product } from "../registry/collect.ts";
import type { Usage } from "../registry/usage.ts";
/** 図柄を指定する場所。to は受け取る部品の ID で、データの一覧の中に書いた指定では、受け取る部品が決まらない。 */
export type IconPoint = {
  id: string;
  /** 配置の名前。 */
  at: string;
  to?: string;
  /** 条件によって替わる。 */
  either?: true;
};
export type MaterialRecord = {
  key: string;
  name: string;
  /** 自分で指定する部品・画面・UI。 */
  direct: readonly IconPoint[];
  /** 指定する部品を中に置く部品・画面・UI。 */
  contained: readonly string[];
};
export type Materials = {
  icons: readonly MaterialRecord[];
  /** 計算して選ぶ場所。 */
  dynamic: readonly IconPoint[];
};
/** 製品の範囲の、図柄の利用先。 */
export function materialsOf(
  product: Product,
  usage: Usage,
  symbols: Readonly<Record<string, { name: string }>>,
): Materials {
  const idOf = new Map(product.parts.map((p) => [p.key, p.id] as const)),
    points = [
      ...usage.parts.map((p) => ({ id: p.part.id, icons: p.icons })),
      ...usage.views,
    ].flatMap(({ id, icons }) => icons.map((u) => ({ id, ...u })));
  for (const p of points)
    if (p.key !== undefined && !Object.hasOwn(symbols, p.key))
      throw Error(`図柄の一覧にないキー ${p.id} の ${p.at} ${p.key}`);
  const pointOf = ({ id, at, to, either }: (typeof points)[number]) => ({
    id,
    at,
    ...(to !== undefined && idOf.has(to) ? { to: must(idOf.get(to)) } : {}),
    ...(either ? { either: true as const } : {}),
  });
  return {
    icons: Object.entries(symbols).map(([key, { name }]) => {
      const direct = points.filter((p) => p.key === key).map(pointOf),
        ids = new Set(direct.map((p) => p.id)),
        holds = new Set(ids);
      for (const x of holds)
        for (const p of usage.parts)
          if (p.components.includes(x)) holds.add(p.part.id);
      return {
        key,
        name,
        direct,
        contained: [
          ...[...holds].filter((x) => !ids.has(x)),
          ...usage.views.flatMap((v) =>
            !ids.has(v.id) &&
            ([...ids].some((x) => v.routes[x] !== undefined) ||
              usage.views.some(
                (x) => ids.has(x.id) && x.placed.some((u) => u.from === v.id),
              ))
              ? [v.id]
              : [],
          ),
        ],
      };
    }),
    dynamic: points.filter((p) => p.key === undefined).map(pointOf),
  };
}
