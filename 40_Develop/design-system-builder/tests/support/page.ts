/**
 * @packageDocumentation
 * @responsibility 生成した部品を利用者として置くページを、Viewer と見本を使わずに作る。操作の順序や二つの所有者など、見本の JSON では書かない条件を確かめるために使う。
 * @trace ERB-ST-050
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { area, run } from "./area.ts";
/** root の定義から ui の描画を生成し、source（export function Page を持つ TSX）を束ねる。戻り値は、開くページ。 */
export async function placedPage(
  root: string,
  ui: string,
  source: string,
  name: string,
): Promise<string> {
  const at = area(name);
  writeFileSync(join(at, "page.tsx"), source);
  const r = await run([
    join(import.meta.dirname, "page-child.ts"),
    join(root, "04_UI/Definitions"),
    ui,
    at,
  ]);
  if (r.code) throw Error(`試験のページを作れない ${r.error}`);
  if (!existsSync(join(at, "page.css")))
    writeFileSync(join(at, "page.css"), "");
  return join(at, "index.html");
}
