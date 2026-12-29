/**
 * 描画の束が読む文言。
 *
 * @responsibility 辞書から、解決に要る項目（意味 ID・仮文言・訳）だけを取り出す。どの文言を使うかは定義が決め、ここでは選ばない。
 * @trace ARCH-000003
 */

import type { StringBook, Strings } from "../contracts/strings.ts";
import { head } from "../registry/context.ts";
/** 作業領域に書くモジュール。 */
export function wordsModule(strings: Strings, contract: string): string {
  const book: StringBook = {
    owner: strings.owner,
    entries: Object.fromEntries(
      Object.entries(strings.entries).map(([id, { owner, draft }]) => [
        id,
        { owner, draft },
      ]),
    ),
    dictionaries: strings.dictionaries,
  };
  return (
    head +
    `import type {StringBook} from ${contract}\n` +
    `export const defaultLocale=${JSON.stringify(strings.defaultLocale)}\n` +
    `/** ブランド → 選べるロケール。 */\nexport const locales:Readonly<Record<string,readonly string[]>>=${JSON.stringify(strings.locales)}\n` +
    `export const book:StringBook=${JSON.stringify(book, null, 1)}\n`
  );
}
