/**
 * @packageDocumentation
 * @responsibility 正式な定義のテーマを、試験の間だけ差し替える補助。
 * @trace ERB-IT-051
 * @level IT
 * @scope 試験の準備
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { must } from "../../src/contracts/must.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Free, load, product } from "./official.ts";
const { roles } = await load("@product/roles");
export const read = (name: string): Free => {
  const cut = name.indexOf("/"),
    ui = product.chain.find((u) => u.namespace === name.slice(0, cut));
  if (!ui) throw Error(name);
  return JSON.parse(readFileSync(join(ui.dir, name.slice(cut + 1)), "utf8"));
};
/** 共通の役割の値だけを替えた写し。name は「分類.対象.属性」、narrow・coarse を付けると、その条件の値を替える。 */
export const rolesWith = (values: Record<string, unknown>): Free => {
  const next = structuredClone(roles);
  for (const [id, value] of Object.entries(values)) {
    const [name, choice] = id.split("@") as [string, string?],
      role = next[name];
    if (!role) throw Error(name);
    if (choice) role.conditions = { ...role.conditions, [choice]: value };
    else role.value = value;
  }
  return next;
};
export const px = (value: number) => ({ value, unit: "px" });
export const color = (r: number, g: number, b: number, alpha = 1) => ({
  $type: "color",
  $value: { colorSpace: "srgb", components: [r, g, b], alpha },
});
export const ref = (id: string) => ({ $type: "color", $value: `{${id}}` });
/** 一色の塗り。色の指定（値・参照・式）を、そのまま一層にする。 */
export const fill = (token: { $value: unknown }) => ({
  $type: "fill",
  $value: [{ kind: "solid", color: token.$value }],
});
/** 塗り全体の参照。 */
export const fillRef = (id: string) => ({ $type: "fill", $value: `{${id}}` });
/** 一色の塗りの色。塗りなしは透明、塗りでなければそのままの値。 */
export const flat = (value: unknown): Free => {
  if (!Array.isArray(value)) return value;
  // 何も塗らない。
  if (!value.length)
    return { colorSpace: "srgb", components: [0, 0, 0], alpha: 0 };
  if (value[0].kind === undefined) return value;
  if (value.length !== 1 || value[0].kind !== "solid")
    throw Error("一色の塗りではない");
  return value[0].color;
};
export const write = (tree: Free, id: string, token: unknown) => {
  const p = id.split(".");
  const last = must(p.at(-1));
  let at = tree;
  for (const k of p.slice(0, -1)) at = at[k] ??= {};
  if (token) at[last] = token;
  else delete at[last];
};
export const patch =
  (
    files: Record<string, Record<string, unknown>>,
    mutate: Record<string, (tree: Free) => void> = {},
  ) =>
  (file: string) => {
    const tree = read(file);
    for (const [id, token] of Object.entries(files[file] ?? {}))
      write(tree, id, token);
    mutate[file]?.(tree);
    return tree;
  };
export const theme = (name: string) =>
  `Standard/Brands/crdd/Themes/${name}.tokens.json`;
export const identity = "Standard/Brands/crdd/identity.tokens.json";
/** 登録にないテーマ・ブランドを足して解決する。登録は、終えたら戻す。 */
const { sources } = await load("@product/sources");
export function registered<T>(
  change: (sources: Free) => void,
  run: () => T,
): T {
  const kept = structuredClone(sources.brands);
  try {
    change(sources);
    return run();
  } finally {
    for (const k of Object.keys(sources.brands)) delete sources.brands[k];
    Object.assign(sources.brands, kept);
  }
}
/** 既存のテーマ（既定は default）と同じ並びに probe を足す。先頭のファイルだけを theme("probe") に置き換える。 */
export const withProbe = <T>(run: () => T, base = "default"): T =>
  registered((s) => {
    const b = s.brands.crdd;
    b.themes.probe = { name: "Probe", source: "probe" };
    b.themeFiles.probe = b.themeFiles[base].map((x: Free) =>
      x.name === theme(base) ? { ...x, name: theme("probe") } : x,
    );
  }, run);
