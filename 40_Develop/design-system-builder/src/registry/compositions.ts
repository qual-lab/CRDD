/**
 * 構成を持つ定義の一覧。
 *
 * @responsibility 部品・UI・画面の構成を、同じ検査と生成へ渡せる一つの形にそろえる。どの定義も単独で解決し、親子の接続は通常の配置だけが持つ。
 * @trace ARCH-000003
 */
import type { Definition } from "../contracts/attributes.ts";
import { must } from "../contracts/must.ts";
import {
  entriesOf,
  type Subject,
  subjectOf,
  type Target,
} from "../contracts/placement.ts";
import type { ScreenDefinition } from "../contracts/screen.ts";
import type { UIView } from "../contracts/ui.ts";
import type { Product } from "./collect.ts";
export type Composition = {
  /** 所有する CMP・UDC・UI・SCR の ID。 */
  id: string;
  kind: "part" | "ui" | "screen";
  dir: string;
  subject: Subject;
};
/** UI の構成。外観の適用は、構成の外で使う値として調べる。 */
export const uiSubject = (where: string, d: UIView): Subject => ({
  ...d,
  where,
  ...(d.surface ? { also: d.surface } : {}),
});
/** 画面の構成。 */
export const screenSubject = (where: string, d: ScreenDefinition): Subject => ({
  ...d,
  where,
});
/** 製品の範囲にある、構成を持つ UI と画面。別の UI は、構成が ID で置いたものだけを含む。 */
export function viewsOf(product: Product): readonly Composition[] {
  const { chain, screens, beside } = product;
  return [
    ...[...chain, ...beside.uis].flatMap((u): Composition[] =>
      u.definition.view
        ? [
            {
              id: u.id,
              kind: "ui",
              dir: u.dir,
              subject: uiSubject(u.id, u.definition.view),
            },
          ]
        : [],
    ),
    ...[...screens, ...beside.screens].map(
      (s): Composition => ({
        id: s.id,
        kind: "screen",
        dir: s.dir,
        subject: screenSubject(s.id, s.definition),
      }),
    ),
  ];
}
export function compositionsOf(
  product: Product,
  definitions: readonly Definition[],
): readonly Composition[] {
  const by = new Map(definitions.map((d) => [d.owner, d]));
  return [
    ...product.parts.map(
      (p): Composition => ({
        id: p.id,
        kind: "part",
        dir: p.dir,
        subject: subjectOf(must(by.get(p.key))),
      }),
    ),
    ...viewsOf(product),
  ];
}
/** UI と画面の構成から置ける入口。部品のほか、画面と UI を ID で置ける。 */
export const placeable = (
  product: Product,
  definitions: readonly Definition[],
): ((of: string) => Target | undefined) =>
  entriesOf(definitions, viewsOf(product));
