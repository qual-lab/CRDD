/**
 * @packageDocumentation
 * @responsibility 正式な定義の全属性の色を読み、一部を変えたときに変わる属性と、参照でつながる属性を求める補助。
 * @trace ERB-IT-051
 * @level IT
 * @scope 試験の準備
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import {
  type Free,
  load,
} from "../../../../design-system-builder/tests/support/official.ts";
import {
  flat,
  patch,
  theme,
} from "../../../../design-system-builder/tests/support/theme.ts";
const { resolve } = await load("resolver/resolve"),
  { logical } = await load("registry/logical"),
  { idOf } = await load("contracts/attributes"),
  { valueAt, routeOf, derivedOf } = await load("generator/design"),
  { references } = await load("contracts/token-types");
export const B = "Semantic.Base.",
  C = "Semantic.Components.";
/** 正式な定義のままの解決。 */
export const base = resolve(),
  themes = Object.keys(base.semantic.crdd);
/** 一部の値だけを変えた解決。 */
export const run = (
  files: Record<string, Record<string, unknown>>,
  mutate?: Record<string, (tree: Free) => void>,
): Free => resolve(patch(files, mutate));
export const env = (t: string) => ({ brand: "crdd", theme: t });
const types = new Map<string, string>(
  [...logical.nodes.values()].flatMap((n) =>
    [...n.slots.values()].flatMap((s) =>
      Object.keys(s.cells).map(
        (state) => [idOf(n, s.path, state), s.type] as const,
      ),
    ),
  ),
);
/** 全属性の論理 ID。 */
export const ids = [...types.keys()];
export const logicalType = (id: string) => types.get(id);
/** 描く値。一色の塗りは色として、重ねた塗りは層の並びとして比べる。 */
export const value = (
  r: Free,
  id: string,
  t: string,
  c: object = {},
): string => {
  const own = id.startsWith(B)
    ? r.semantic.crdd[t].tokens[id].$value
    : valueAt(r, id, env(t), c).$value;
  return JSON.stringify(
    Array.isArray(own) && own.length > 1 && own[0].kind ? own : flat(own),
  );
};
const first = new Map<string, Map<string, string>>();
/** 正式な定義のままの値。 */
export const was = (t: string, c: object = {}): Map<string, string> => {
  const k = t + JSON.stringify(c),
    known =
      first.get(k) ?? new Map(ids.map((id) => [id, value(base, id, t, c)]));
  first.set(k, known);
  return known;
};
/** 標準から変わった論理 ID。 */
export const moved = (r: Free, t: string, c: object = {}): string[] =>
  ids.filter((id) => value(r, id, t, c) !== was(t, c).get(id));
/** 一つの役割の色を、テーマごとに変えて確かめる。 */
export const every = (
  name: string,
  token: unknown,
  check: (r: Free, t: string) => void,
): void => {
  for (const t of themes)
    check(run({ [theme(t)]: { [`${B + name}.Color`]: token } }), t);
};
/** 式の材料の ID。 */
export const made = (r: Free, x: string, t: string): string[] => {
  const f = derivedOf(r, x, env(t));
  return f
    ? references(Array.isArray(f) ? "fill" : "color", f).map(
        (x: { id: string }) => x.id,
      )
    : [];
};
/** 経路と式の材料に、その役割を含むか。 */
export const reaches = (r: Free, id: string, to: string, t: string) => {
  const seen = new Set<string>();
  const go = (x: string): boolean => {
    if (seen.has(x)) return false;
    seen.add(x);
    const route: string[] = routeOf(r, x, env(t));
    return (
      x === to ||
      route.includes(to) ||
      made(r, x, t).some(go) ||
      route.slice(1).some(go)
    );
  };
  return go(id);
};
