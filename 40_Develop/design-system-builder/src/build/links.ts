/**
 * 出力した HTML の参照の検査。
 *
 * @responsibility 出力の外・存在しないファイル・存在しない見出しへのリンクを、書いた場所とともに示して止める。
 * @trace ARCH-000003
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { must } from "../contracts/must.ts";

const slash = (p: string) => p.replaceAll("\\", "/");
const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? pages(join(dir, e.name))
      : e.name.endsWith(".html")
        ? [join(dir, e.name)]
        : [],
  );
/** 本文の論理的な参照（design:・screen:）を、製品の出力フォルダーからの相対位置へ変える。 */
export const locate = (html: string, root: string, namespace: string): string =>
  html.replace(
    /((?:href|src)=")(design|screen):/g,
    (_, head: string, kind: string) =>
      head + root + (kind === "design" ? `Products/${namespace}/` : "Screens/"),
  );
/** 書いた場所（file）からの参照（raw）を調べ、不正なら理由を返す。描画の後に見出しができるページ（data-part を持つ）は、id の有無を実際のブラウザーの試験で確かめる。 */
export function referenceCheck(
  out: string,
): (file: string, raw: string) => string | undefined {
  const ids = new Map<string, Set<string> | null>();
  const anchors = (file: string) => {
    let known = ids.get(file);
    if (known === undefined) {
      const html = readFileSync(file, "utf8");
      known =
        /<body[^>]*(?:data-part|data-scroll-sections)=|<main[^>]* data-usage-index/.test(
          html,
        )
          ? null
          : new Set(
              [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => must(m[1])),
            );
      ids.set(file, known);
    }
    return known;
  };
  return (file, raw) => {
    const url = raw.replaceAll("&amp;", "&");
    if (!url || /^(?:https?|data|mailto):/.test(url)) return;
    const [, path = "", anchor = ""] =
        /^([^?#]*)(?:\?[^#]*)?(?:#(.*))?$/.exec(url) ?? [],
      target = path ? resolve(dirname(file), path) : file,
      at = `${slash(relative(out, file))} → ${url}`;
    if (slash(relative(out, target)).startsWith("../"))
      return `出力の外への参照 ${at}`;
    if (!existsSync(target) || !statSync(target).isFile())
      return `参照先がない ${at}`;
    if (
      anchor &&
      target.endsWith(".html") &&
      !target.includes(join(out, "Trials")) &&
      anchors(target)?.has(decodeURIComponent(anchor)) === false
    )
      return `見出しがない ${at}`;
    return;
  };
}
/** 出力した全ページの参照を調べる。 */
export function checkLinks(out: string, folders: readonly string[]): void {
  const check = referenceCheck(out),
    wrong: string[] = [];
  for (const file of folders.flatMap((f) =>
    existsSync(join(out, f)) ? pages(join(out, f)) : [],
  )) {
    const html = readFileSync(file, "utf8").replace(
      /<script\b[^>]*>[\s\S]*?<\/script>/g,
      (m) => m.slice(0, m.indexOf(">") + 1),
    );
    for (const [, raw] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      const found = check(file, must(raw));
      if (found) wrong.push(found);
    }
  }
  if (wrong.length)
    throw Error(`${wrong.length} 件の参照が不正\n${wrong.join("\n")}`);
}
