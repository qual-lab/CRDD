/**
 * 定義書（Markdown）の読取り。
 *
 * @responsibility 見出し・一覧・章を、書いたとおりに取り出す。書式の変換と表示は行わず、章の意味も判断しない。
 * @trace ARCH-000003
 */
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { must } from "../contracts/must.ts";
export type Chapter = {
  title: string;
  /** 見出しの前に書いた ID。 */
  id?: string;
  body: string;
};
export type DesignDocument = {
  /** 場所を示す名前（ID/ファイル名）。 */
  where: string;
  id: string;
  name: string;
  chapters: readonly Chapter[];
};
/** 必ず持つ章。最初の段落を、目次と一覧の概要に使う。 */
const summary = "概要と責務";
/** 部品のページに出さず、定義書の所在だけを示す章。 */
export const kept: readonly string[] = ["検証・未決事項", "履歴"];
/** 見出しの前に置く ID。 */
export const anchor = /^<a id="([\w-]+)"><\/a>\s*$/;
/** 一つの部品か画面の定義書を読む。 */
export function documentOf(dir: string, file: string): DesignDocument {
  const id = basename(dir),
    where = `${id}/${file}`,
    at = join(dir, file);
  if (!existsSync(at)) throw Error(`定義書がない ${where}`);
  const [head = "", ...lines] = readFileSync(at, "utf8").split(/\r?\n/),
    name = new RegExp(`^# ${id} (\\S.*)$`).exec(head)?.[1]?.trim();
  if (!name) throw Error(`ID の不一致 ${where}（1行目は「# ${id} 名称」）`);
  const chapters: { title: string; id?: string; body: string[] }[] = [];
  let given: string | undefined,
    fenced = false;
  for (const line of lines) {
    if (line.startsWith("```")) fenced = !fenced;
    const title = fenced ? undefined : /^## (.+)$/.exec(line)?.[1]?.trim();
    if (title) {
      if (chapters.some((c) => c.title === title))
        throw Error(`章の重複 ${where} ${title}`);
      chapters.push({ title, ...(given ? { id: given } : {}), body: [] });
    } else {
      if (given) chapters.at(-1)?.body.push(`<a id="${given}"></a>`);
      given = fenced ? undefined : anchor.exec(line)?.[1];
      if (!given) chapters.at(-1)?.body.push(line);
      continue;
    }
    given = undefined;
  }
  if (given) throw Error(`見出しのない ID ${where} ${given}`);
  if (!chapters.some((c) => c.title === summary))
    throw Error(`章がない ${where} ${summary}`);
  return {
    where,
    id,
    name,
    chapters: chapters.map((c) => ({ ...c, body: c.body.join("\n").trim() })),
  };
}
export const partDocument = (dir: string): DesignDocument =>
  documentOf(dir, "component_definition.md");
export const screenDocument = (dir: string): DesignDocument =>
  documentOf(dir, "screen_definition.md");
/** 1文ごとの改行を、一つの段落へつなぐ。英数字どうしの間だけ、空白を残す。 */
export const flow = (lines: readonly string[]): string =>
  lines
    .map((x) => x.trim())
    .reduce((a, b) =>
      /[\w.,;:!?)]$/.test(a) && /^[\w(]/.test(b) ? `${a} ${b}` : a + b,
    );
/** 概要。最初の段落の文。 */
export function leadOf(d: DesignDocument): string {
  const body = must(d.chapters.find((c) => c.title === summary)).body,
    [first = ""] = body.split(/\n\s*\n/);
  if (!first || /^(?:[#|<]|- |\d+\. |```)/.test(first))
    throw Error(`概要がない ${d.where}（「${summary}」の最初に段落を書く）`);
  return flow(first.split("\n"));
}
/** 概要を別に示すページの本文。同じ文を二度出さない。 */
export const withoutLead = (d: DesignDocument): DesignDocument => ({
  ...d,
  chapters: d.chapters.map((c) =>
    c.title === summary
      ? {
          ...c,
          body: c.body
            .split(/\n\s*\n/)
            .slice(1)
            .join("\n\n"),
        }
      : c,
  ),
});
/** 照会で返す形。章の名前 → 本文。 */
export const bodyOf = (d: DesignDocument): Readonly<Record<string, string>> =>
  Object.fromEntries(d.chapters.map((c) => [c.title, c.body]));
