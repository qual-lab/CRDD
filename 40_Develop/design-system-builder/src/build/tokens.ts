/**
 * 解決結果の JSON。
 *
 * @responsibility 製品ごとに、テーマまで重ねた値・利用先・ブランドの識別情報を書き出す。
 * @trace ARCH-000003
 */
type Token = { $type: string; $value: unknown };
type Dict = Readonly<Record<string, Token>>;
type Branch = { [key: string]: Branch | Token };

import { must } from "../contracts/must.ts";
export type Runtime = {
  brands: Record<string, { family: string }>;
  marks: Record<string, Token>;
  conditions: Record<string, Dict>;
  defaultBrand: string;
  defaultMode: string;
  entries: readonly { key: string }[];
  semantic: Record<
    string,
    Record<string, { declarations: Dict; links: unknown; expressions: unknown }>
  >;
  css: string;
};
function tree(dict: Dict): Branch {
  const result: Branch = {};
  for (const [k, t] of Object.entries(dict)) {
    const path = k.split("."),
      leaf = must(path.pop());
    let at = result;
    // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
    for (const key of path) at = (at[key] ??= {}) as Branch;
    at[leaf] = t;
  }
  return result;
}
const text = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`,
  map = <A, B>(
    o: Record<string, A>,
    f: (v: A, k: string) => B,
  ): Record<string, B> =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]));
export function tokenFiles(input: Runtime): Record<string, string> {
  const modes = Object.fromEntries(
    Object.entries(input.semantic).flatMap(([brand, themes]) =>
      Object.entries(themes).map(([id, m]) => [
        `${brand}/${id}`,
        {
          ...tree(m.declarations),
          $extensions: {
            "design.sources": m.links,
            "design.formulas": m.expressions,
          },
        },
      ]),
    ),
  );
  return {
    "resolved.tokens.json": text({
      brands: map(input.brands, (b, id) => ({
        identity: {
          mark: input.marks[id],
          family: { $type: "fontFamily", $value: b.family },
        },
      })),
      conditions: map(input.conditions, tree),
    }),
    "semantic.tokens.json": text({
      ...tree(
        must(must(input.semantic[input.defaultBrand])[input.defaultMode])
          .declarations,
      ),
      $extensions: {
        "design.modes": modes,
        "design.bindings": input.entries,
      },
    }),
  };
}
