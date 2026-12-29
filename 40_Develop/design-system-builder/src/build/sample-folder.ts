/**
 * 見本の置き場所。
 *
 * @responsibility 生成と型検査の入口で、見本を持つ定義のフォルダーは、Samples 直下の通常ファイル sample.json 一つだけを持つことを確かめる。違反は、所有者と該当するパスを示して止める。
 * @trace ARCH-000003
 */
import { readdirSync } from "node:fs";
import { basename, join } from "node:path";

const folder = "Samples",
  only = "sample.json";
export const sampleFile = `${folder}/${only}`;
/** 置き方の違反。 */
const misplaced = (dir: string): readonly string[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.name.toLowerCase() === folder.toLowerCase())
    .flatMap((e) => {
      if (e.name !== folder || !e.isDirectory()) return [e.name];
      const list = readdirSync(join(dir, folder), { withFileTypes: true });
      return list.length
        ? list
            .filter((x) => x.name !== only || !x.isFile())
            .map((x) => `${folder}/${x.name}`)
        : [`${folder}/（空）`];
    })
    .map((x) => `${basename(dir)}/${x}`);
/** 定義のフォルダー（CMP・UDC・UI・SCR）をすべて確かめる。設計情報の解決は、見本の有無と置き方に左右されない。 */
export function checkSampleFolders(definitions: string): void {
  const wrong = readdirSync(definitions)
    .filter((id) => /^(?:CMP|UDC|UI|SCR)-\d{6}$/.test(id))
    .flatMap((id) => misplaced(join(definitions, id)));
  if (wrong.length)
    throw Error(`見本は ${sampleFile} 一つだけに書く ${wrong.join("・")}`);
}
