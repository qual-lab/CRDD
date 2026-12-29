/**
 * 公開 Interface の表示。
 *
 * @responsibility 定義から求めた公開契約と、差し込み先が中身に求めるものを、部品の詳細と画面の利用関係の両方で同じ言葉にする。
 * @trace ARCH-000003
 */

import type { Interface } from "../../contracts/interface.ts";
import {
  type Contract,
  type InputSpec,
  specOf,
} from "../../contracts/shape.ts";
import { isStr } from "../../contracts/strings.ts";
export type ContractRow = {
  name: string;
  text: string;
  note?: string;
  /** 差し込み先が中身に求めるもの。 */
  asks?: readonly ContractGroup[];
};
export type ContractGroup = {
  title: string;
  rows: readonly ContractRow[];
};
const signature = (m: Contract) =>
    `(${(m.args ?? []).join("・")})${m.returns === undefined ? "" : ` → ${m.returns}`}`,
  noted = (note: string | undefined) => (note === undefined ? {} : { note }),
  property = (name: string, s: InputSpec): ContractRow => {
    const { default: initial } = s,
      asks = demandsOf(s);
    return {
      name,
      text: [
        s.type.replace(/\?$/, "") + (s.of ? `（${s.of.join("・")}）` : ""),
        s.type.endsWith("?") || initial !== undefined ? "任意" : "必須",
        ...(initial === undefined
          ? []
          : [
              `既定値 ${isStr(initial) ? `文言 ${initial.id}` : JSON.stringify(initial)}`,
            ]),
        ...(s.count === undefined ? [] : [`必要な数 ${s.count}`]),
        ...(s.requires ? [`${s.requires.join("・")} と一緒に渡す`] : []),
        ...(s.excludes ? [`${s.excludes.join("・")} と一緒には渡せない`] : []),
      ].join("・"),
      ...noted(s.note),
      ...(asks.length ? { asks } : {}),
    };
  },
  call = (name: string, m: Contract, optional: boolean): ContractRow => ({
    name,
    text: signature(m) + (optional ? "・任意" : ""),
    ...noted(m.note),
  }),
  filled = (list: readonly ContractGroup[]) =>
    list.filter((g) => g.rows.length);
function demandsOf(s: InputSpec): readonly ContractGroup[] {
  const groups = (
    x: Pick<InputSpec, "events" | "methods">,
    title: string,
  ): ContractGroup[] => [
    {
      title: `${title}公開Methods`,
      rows: Object.entries(x.methods ?? {}).map(([k, m]) => call(k, m, false)),
    },
    {
      title: `${title}Events`,
      rows: Object.entries(x.events ?? {}).map(([k, e]) =>
        call(k, e, !!e.optional),
      ),
    },
  ];
  return filled([
    {
      title: "中身へ渡すProperties",
      rows: Object.entries(s.properties ?? {}).map(([k, x]) =>
        property(k, specOf(x)),
      ),
    },
    ...groups(s, "中身に求める"),
    ...Object.entries(s.supports ?? {}).flatMap(([k, p]) =>
      groups(p, `対応するときにそろえる ${k} の`),
    ),
  ]);
}
/** 外へ約束するもの。Properties・公開Methods・Events の順。 */
export const contractGroups = (i: Interface): readonly ContractGroup[] =>
  filled([
    {
      title: "Properties",
      rows: [
        ...(i.appearance
          ? [
              {
                name: "appearance",
                text: `見た目の指定・任意・Variant ${i.appearance.variants.join("・")}`,
              },
            ]
          : []),
        ...Object.entries(i.properties).map(([k, s]) => property(k, s)),
      ],
    },
    {
      title: "公開Methods",
      rows: Object.entries(i.methods).map(([k, m]) => call(k, m, false)),
    },
    {
      title: "Events",
      rows: Object.entries(i.events).map(([k, s]) =>
        call(k, s, s.type.endsWith("?")),
      ),
    },
  ]);
