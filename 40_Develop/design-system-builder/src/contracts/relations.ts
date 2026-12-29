/**
 * 定義から求める利用関係。
 *
 * @responsibility 部品・UI・画面が、どの部品・画面・UI を、どの部位・条件で使うかを定義だけから求める。見本・型だけの参照は数えない。スタイルの継承と部品の配置を分ける。
 * @trace ARCH-000003
 */
import type { Definition } from "./attributes.ts";
import { rootPlace } from "./normalize.ts";
import type { Placement, Target } from "./placement.ts";
/** inherit は見た目の継承、compose は部品を置く構成。 */
export const relationKinds = ["inherit", "compose"] as const;
export type RelationKind = (typeof relationKinds)[number];
/** 使う場所の一つ。 */
export type Place = {
  /** 配置の ID。同じ部位を二か所以上に置くときの、部位の名前と違うもの。 */
  id?: string;
  /** 利用側の部位。継承では継承先の Variant。 */
  part: string;
  /** 使う部品と Variant（Text.BodySmall など）。 */
  of?: string;
  /** 使う候補の Variant。条件で切り替わるものをすべて含む。 */
  uses?: readonly string[];
  /** 利用側のどの Variant で使うか。書かなければすべて。 */
  variants?: readonly string[];
  when?: string;
  each?: string;
  parent?: string;
  slot?: string;
  reason?: string;
};
export type Relation = {
  /** 使う部品の技術名。 */
  to: string;
  kind: RelationKind;
  places: readonly Place[];
};
/** 使う部品の技術名か ID で示した利用関係。 */
export type Linked = Omit<Relation, "to"> & { id: string };
type Entry = (of: string) => Target | undefined;
const collect = (
  found: Map<string, Relation & { places: Place[] }>,
  to: string,
  kind: RelationKind,
  place: Place,
): void => {
  const key = `${kind} ${to}`,
    r = found.get(key) ?? { to, kind, places: [] };
  r.places.push(place);
  found.set(key, r);
};
/** 登録のない部品・Variant は、持ち主と部位を示して止める。 */
const aim = (entry: Entry, of: string, where: string): Target => {
  const t = entry(of);
  if (!t) throw Error(`登録のない部品・Variant ${where} → ${of}`);
  return t;
};
const spot = (x: Placement, part = x.id): Partial<Place> => ({
  ...(x.id === part ? {} : { id: x.id }),
  ...(x.when ? { when: x.when } : {}),
  ...(x.each ? { each: x.each } : {}),
  ...(x.parent ? { parent: x.parent } : {}),
  ...(x.slot ? { slot: x.slot } : {}),
});
const list = (v: string | readonly string[] | undefined) =>
  v === undefined ? undefined : typeof v === "string" ? [v] : v;
/** 書いた Variant と、それを同じ部品の中で受け継ぐ Variant。受け継ぐ側が同じ部位を書き直していれば含めない。 */
function heirs(
  d: Definition,
  variants: readonly string[],
  part?: string,
): readonly string[] {
  const own = (v: string) =>
      part !== undefined &&
      (d.uses ?? []).some(
        (u) => u.part === part && list(u.variant)?.includes(v),
      ),
    found = [...variants];
  for (const from of found)
    for (const x of d.inherits ?? [])
      if (
        x.from === d.owner &&
        x.fromVariant === from &&
        !found.includes(x.variant) &&
        !own(x.variant) &&
        (part === undefined || !x.parts || x.parts.includes(part))
      )
        found.push(x.variant);
  return found;
}
/** 部品の利用関係。placements は、構成を持つ部品の配置（条件・繰り返し・差し込み先）。 */
export function relationsOf(
  d: Definition,
  entry: Entry,
  placements: readonly Placement[] = [],
): readonly Relation[] {
  const found = new Map<string, Relation & { places: Place[] }>();
  for (const x of d.inherits ?? []) {
    if (x.from === d.owner) continue;
    const of = `${x.from}.${x.fromVariant}`,
      t = aim(entry, of, `${d.owner} の継承`);
    collect(found, t.owner, "inherit", {
      of,
      part: x.variant,
      uses: [t.variant],
      variants: heirs(d, [x.variant]),
      ...(x.reason ? { reason: x.reason } : {}),
    });
  }
  for (const u of d.uses ?? []) {
    const part = u.part || rootPlace,
      t = aim(entry, u.of, `${d.owner} ${part}`),
      all = list(u.variant),
      // すべての Variant で置く部品は、Variant を示さない。
      variants = d.variants?.every((v) => all?.includes(v)) ? undefined : all,
      at = placements.filter((p) => p.part === u.part);
    for (const p of at.length ? at : [undefined])
      collect(found, t.owner, "compose", {
        of: u.of,
        part,
        uses: [t.variant],
        ...(variants ? { variants: heirs(d, variants, u.part) } : {}),
        ...(p ? spot(p, part) : {}),
      });
  }
  return [...found.values()];
}
/** UI・画面が、その場に置く部品・画面・UI。 */
export function placedRelations(
  where: string,
  placements: readonly Placement[],
  entry: Entry,
): readonly Relation[] {
  const found = new Map<string, Relation & { places: Place[] }>();
  for (const x of placements) {
    if (!x.owner || !x.of) continue;
    const t = aim(entry, x.of, `${where} ${x.id}`);
    collect(found, t.owner, "compose", {
      of: x.of,
      part: x.id,
      ...(t.variant ? { uses: x.variants ?? [t.variant] } : {}),
      ...spot(x),
    });
  }
  return [...found.values()];
}
/** 使う側から届く一つの部品。 */
export type Reach = {
  to: string;
  /** 直接置く部品から、この部品までの道筋（直接置く部品を含み、この部品を含まない）。 */
  via: readonly string[];
};
/**
 * 直接置く部品から先に届く部品。同じ部品へ届く道筋は、直接置くものと、間に挟む apart のものが違えば分ける。使う Variant で実際に置かれ得る部位だけをたどる。
 * 条件で現れるもの・利用側が中身を渡したときだけ現れるものは、置かれ得る候補として含む。
 */
export function reachOf(
  direct: readonly Relation[],
  of: (owner: string) => readonly Relation[],
  apart: (owner: string) => boolean = () => false,
): readonly Reach[] {
  const found = new Map<string, Reach>(),
    visit = (
      from: Relation,
      path: readonly string[],
      seen: readonly string[],
    ): void => {
      const { to } = from,
        variants = new Set(from.places.flatMap((p) => p.uses ?? []));
      if (path.length) {
        const key = `${path.filter((x, i) => !i || apart(x)).join(" ")} ${to}`;
        if (!found.has(key)) found.set(key, { to, via: path });
      }
      const state = `${to} ${[...variants].sort()}`;
      if (seen.includes(state)) return;
      for (const next of of(to)) {
        const places = next.places.filter(
          (p) =>
            p.variants === undefined ||
            !variants.size ||
            p.variants.some((v) => variants.has(v)),
        );
        if (places.length)
          visit({ ...next, places }, [...path, to], [...seen, state]);
      }
    };
  for (const r of direct) visit(r, [], []);
  return [...found.values()];
}
/** 循環する構成を、道筋を示して止める。 */
export function acyclic(
  owners: readonly string[],
  of: (owner: string) => readonly Relation[],
  id: (owner: string) => string = (x) => x,
): void {
  const done = new Set<string>(),
    visit = (owner: string, path: readonly string[]): void => {
      if (path.includes(owner))
        throw Error(
          `構成の循環 ${[...path.slice(path.indexOf(owner)), owner]
            .map(id)
            .join(" → ")}`,
        );
      if (done.has(owner)) return;
      for (const r of of(owner)) visit(r.to, [...path, owner]);
      done.add(owner);
    };
  for (const o of owners) visit(o, []);
}
