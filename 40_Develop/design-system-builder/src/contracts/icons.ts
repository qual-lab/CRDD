/**
 * 図柄の指定の検査。
 *
 * @responsibility 図柄の一覧そのものは、UI の Assets/Icons/symbols.json が持つ。用途で指定し、同じ形でも用途別に上書きできるようにする。
 * @trace ARCH-000003
 */
export type Glyph = { readonly name: string; readonly path: string };
const drawn = /^M[\d\s.,MLHVCSQTAZ+-]+$/i;
/** 図柄の一覧の形。キーは用途、name は表示名、path は 24×24 の座標の線の経路。 */
export function readIcons(
  value: unknown,
  file: string,
): Readonly<Record<string, Glyph>> {
  const list = Object.entries((value ?? {}) as Record<string, Partial<Glyph>>);
  for (const [key, g] of list)
    if (
      !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key) ||
      typeof g?.name !== "string" ||
      !g.name ||
      !drawn.test(g.path ?? "") ||
      Object.keys(g).length !== 2
    )
      throw Error(`図柄の一覧が不正 ${file} ${key}`);
  return value as Readonly<Record<string, Glyph>>;
}
export function validateIcons(
  symbols: Readonly<Record<string, Glyph>>,
  map: Readonly<Record<string, string>>,
): void {
  for (const [key, path] of Object.entries(map))
    if (!Object.hasOwn(symbols, key) || !drawn.test(path))
      throw Error(`図柄の指定不正: ${key}`);
}
