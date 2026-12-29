/**
 * 部品・方式の色の属性を通さずに、共通の役割の色を直接読むコードの一覧。
 *
 * @responsibility Color Palette の「未参照の候補」を、不要と早合点しないために使う。
 * @trace ARCH-000003
 */

import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { must } from "../contracts/must.ts";
/** product は部品・共通の CSS と系列色の生成、screen は画面定義、viewer は閲覧画面だけ。 */
/** product は共通の CSS と系列色の生成、viewer は閲覧画面だけ。 */
export type Outside = Readonly<
  Record<
    string,
    Readonly<Partial<Record<"product" | "viewer", readonly string[]>>>
  >
>;
export function outside(): Outside {
  const found: Record<
    string,
    Partial<Record<"product" | "viewer", string[]>>
  > = {};
  const scan = (
    base: string,
    label: string,
    kind: "product" | "viewer",
  ): void => {
    for (const e of readdirSync(base, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : 1,
    )) {
      const file = `${label}/${e.name}`;
      if (e.isDirectory()) {
        scan(join(base, e.name), file, kind);
        continue;
      }
      if (!/\.(css|tsx?)$/.test(e.name)) continue;
      for (const [, id, suffix] of readFileSync(
        join(base, e.name),
        "utf8",
      ).matchAll(/Semantic[-.]Base[-.](\w+(?:[-.]\w+)*)[-.](Color|Fill)/g)) {
        // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
        const list = ((found[
          `Semantic.Base.${must(id).replaceAll("-", ".")}.${suffix}`
        ] ??= {})[kind] ??= []);
        if (!list.includes(file)) list.push(file);
      }
    }
  };
  const src = resolve(import.meta.dirname, "..");
  scan(join(src, "renderers/web"), "renderers/web", "product");
  scan(join(src, "viewer/system"), "viewer/system", "viewer");
  return found;
}
