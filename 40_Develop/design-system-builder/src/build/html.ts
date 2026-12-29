/**
 * 出力するページの枠。
 *
 * @responsibility 見出しと本文だけを受け取り、読み込むファイルと属性を一か所で決める。
 * @trace ARCH-000003
 */
import { must } from "../contracts/must.ts";
export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"]/g, (c) =>
    must({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]),
  );
/** 閉じタグで途切れないようにして、データを本文へ置く。 */
export const data = (name: string, value: unknown): string =>
  '<script class="' +
  name +
  '" type="application/json">' +
  JSON.stringify(value).replaceAll("<", "\\u003c") +
  "</script>";
export const source = (path: string): string =>
  `<code class="source">${escapeHtml(path)}</code>`;
/** 出力フォルダー（Design_System）の先頭までの相対位置。 */
export const up = (path: string): string =>
  "../".repeat(path.split("/").length - 1);
const css = (href: string) => `<link rel="stylesheet" href="${href}">\n`,
  js = (src: string) => `<script defer src="${src}"></script>\n`;
type Parts = { styles?: readonly string[]; scripts?: readonly string[] };
/** 閲覧に共通の読み込み。path は出力フォルダーからの位置、styles・scripts も同じ基準で書く。 */
export function links(
  path: string,
  { styles = [], scripts = [] }: Parts,
): string {
  const root = up(path);
  return (
    [...styles, "Viewer/viewer.css"].map((f) => css(root + f)).join("") +
    ["index.js", ...scripts, "Viewer/viewer.js"]
      .map((f) => js(root + f))
      .join("")
  );
}
export function page(
  path: string,
  title: string,
  attributes: Readonly<Record<string, string>>,
  parts: Parts,
  body: string,
): string {
  return (
    '<!doctype html>\n<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n<title>' +
    escapeHtml(title) +
    "</title>\n" +
    links(path, parts) +
    "</head><body" +
    Object.entries(attributes)
      .map(([k, v]) => ` ${k}="${escapeHtml(v)}"`)
      .join("") +
    ">" +
    body +
    "</body></html>\n"
  );
}
