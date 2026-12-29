/**
 * 定義書の本文を、閲覧画面の HTML にする。
 *
 * @responsibility 決めた書式だけを変換する。読めない書式は黙って落とさず、所有者と行を示して止める。リンクの行き先は、呼び出す側が決める。
 * @trace ARCH-000003
 */
import { posix } from "node:path";
import { must } from "../contracts/must.ts";
import {
  anchor,
  type Chapter,
  type DesignDocument,
  flow,
} from "../registry/document.ts";
import { escapeHtml, source, up } from "./html.ts";
/** リンクの行き先。url はページへの相対位置、place は閲覧画面にない文書の所在。 */
export type Reach = { url: string } | { place: string };
type Reaches = (href: string) => Reach;
/** 見出しの ID。継続して参照する設計対象（K と3桁）は、大文字で示す。 */
const idOf = (id: string) => (/^k\d{3}$/.test(id) ? id.toUpperCase() : id);
/** 文字の強調・コード・リンク。 */
export function inline(text: string, reach: Reaches): string {
  const token =
    /`([^`]+)`|\[((?:[^[\]]|`[^`]*`)+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;
  let out = "",
    at = 0;
  for (const m of text.matchAll(token)) {
    out += escapeHtml(text.slice(at, m.index));
    at = m.index + m[0].length;
    const [, code, label, href, strong] = m;
    if (code !== undefined) out += `<code>${escapeHtml(code)}</code>`;
    else if (strong !== undefined)
      out += `<strong>${inline(strong, reach)}</strong>`;
    else {
      const to = reach(must(href)),
        words = inline(must(label), reach);
      out +=
        "url" in to
          ? `<a href="${escapeHtml(to.url)}">${words}</a>`
          : `${words}（${source(to.place)}）`;
    }
  }
  return out + escapeHtml(text.slice(at));
}
const row = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((x) => x.trim().replaceAll("\\|", "|"));
/** 章の中身。ids は、同じ文書で使った ID。 */
function blocks(
  body: string,
  where: string,
  ids: Set<string>,
  reach: Reaches,
): string {
  const lines = body.split("\n"),
    out: string[] = [];
  let i = 0,
    id = "";
  const wrong = (why: string): never => {
      throw Error(`${why} ${where}「${must(lines[i]).trim()}」`);
    },
    attribute = () => {
      const given = id;
      id = "";
      return given ? ` id="${given}"` : "";
    },
    text = (s: string) => inline(s, reach),
    /** 次の区切りまでの行。 */
    take = (more: (line: string) => boolean) => {
      const from = i;
      do i++;
      while (i < lines.length && more(must(lines[i])));
      return lines.slice(from, i);
    },
    starts = /^(?:#{1,6} |\||```|<|>|!\[|\s*(?:-|\d+\.) )/;
  /** 並び。字下げの深いものを、直前の項目の中へ入れる。 */
  const list = (items: readonly string[]): string => {
    const first = must(items[0]),
      mark = /^(\s*)(-|\d+\.) /,
      [, pad = "", kind = "-"] = must(mark.exec(first)),
      parts: string[][] = [];
    for (const line of items) {
      const m = mark.exec(line);
      if (m?.[1] === pad) parts.push([line.slice(m[0].length)]);
      else must(parts.at(-1)).push(line);
    }
    const tag = kind === "-" ? "ul" : "ol";
    return `<${tag}>${parts
      .map((p) => {
        const cut = p.findIndex((x, n) => n > 0 && mark.test(x)),
          own = cut < 0 ? p : p.slice(0, cut),
          done = /^\[([ x])\] /.exec(must(own[0]));
        return (
          "<li>" +
          (done ? (done[1] === "x" ? "☑ " : "☐ ") : "") +
          text(
            flow(done ? [must(own[0]).slice(4), ...own.slice(1)] : own).trim(),
          ) +
          (cut < 0 ? "" : list(p.slice(cut))) +
          "</li>"
        );
      })
      .join("")}</${tag}>`;
  };
  while (i < lines.length) {
    const line = must(lines[i]);
    if (!line.trim()) {
      i++;
      continue;
    }
    const given = anchor.exec(line)?.[1];
    if (given) {
      if (id) wrong("見出しのない ID");
      id = idOf(given);
      if (ids.has(id)) wrong("ID の重複");
      ids.add(id);
      i++;
      continue;
    }
    const [, level, title] = /^(#{3,4}) (.+)$/.exec(line) ?? [];
    if (level && title) {
      const n = level.length;
      out.push(`<h${n}${attribute()}>${text(title.trim())}</h${n}>`);
      i++;
    } else if (line.startsWith("```")) {
      const code = take((x) => !x.startsWith("```")).slice(1);
      if (i++ >= lines.length) {
        i = lines.length - 1;
        wrong("閉じていないコード");
      }
      out.push(
        `<pre${attribute()}><code>${escapeHtml(code.join("\n"))}</code></pre>`,
      );
    } else if (line.startsWith("|")) {
      const rows = take((x) => x.startsWith("|")).map(row),
        [head = [], rule = [], ...rest] = rows;
      if (
        !rule.length ||
        rule.some((x) => !/^:?-+:?$/.test(x)) ||
        rest.some((r) => r.length !== head.length)
      ) {
        i--;
        wrong("表の形が不正");
      }
      const cells = (r: readonly string[], tag: string) =>
        `<tr>${r.map((x) => `<${tag}>${text(x)}</${tag}>`).join("")}</tr>`;
      out.push(
        `<div class="recordTable"${attribute()}><table><thead>${cells(head, "th")}</thead><tbody>${rest.map((r) => cells(r, "td")).join("")}</tbody></table></div>`,
      );
    } else if (/^(?:-|\d+\.) /.test(line)) {
      const at = attribute(),
        made = list(take((x) => /^(?:\s+\S|- |\d+\. )/.test(x)));
      out.push(at ? `<div${at}>${made}</div>` : made);
    } else if (starts.test(line)) wrong("読めない書式");
    else {
      const at = attribute();
      out.push(
        `<p${at}>${text(flow(take((x) => !!x.trim() && !starts.test(x))))}</p>`,
      );
    }
  }
  if (id) {
    i = lines.length - 1;
    wrong("見出しのない ID");
  }
  return out.join("\n");
}
export type Written = Chapter & { html: string };
/** ページごとの、定義書の本文。 */
export type Article = (
  d: DesignDocument,
  path: string,
  omit: readonly string[],
) => readonly Written[];
export const chapterHtml = (c: Written): string =>
  `<section${c.id ? ` id="${c.id}"` : ""}><h2>${escapeHtml(c.title)}</h2>\n${c.html}</section>`;
/** 文書の章。omit は、出さない章の名前。 */
export function articleOf(
  d: DesignDocument,
  omit: readonly string[],
  reach: Reaches,
): readonly Written[] {
  const ids = new Set<string>(d.chapters.flatMap((c) => (c.id ? [c.id] : [])));
  return d.chapters
    .map((c) => ({
      ...c,
      // 出さない章も読み、書式の誤りと ID の重複を見つける。
      html: blocks(c.body, `${d.where} の「${c.title}」`, ids, reach),
    }))
    .filter((c) => !omit.includes(c.title));
}
/** 定義書に書いたリンクの行き先。閲覧画面にあるページへは移れるようにし、ほかの文書は所在を示す。 */
export function reachOf(at: {
  /** 出力するページ（出力フォルダーからの位置）。 */
  path: string;
  /** 定義書の所在（リポジトリからの位置）。 */
  file: string;
  /** 今の製品のページの置き場所。 */
  base: string;
  /** 部品・画面の定義書の所在 → ページ。 */
  known: ReadonlyMap<string, string>;
  /** 製品の中のページ。 */
  pages: ReadonlySet<string>;
}): Reaches {
  const root = posix.join(posix.dirname(at.file), "../../Design_System/");
  return (href) => {
    if (/^(?:https?|mailto):/.test(href)) return { url: href };
    const [target = "", hash = ""] = href.split("#"),
      tail = hash ? `#${idOf(hash)}` : "";
    if (!target) return { url: tail };
    const file = posix.join(posix.dirname(at.file), target),
      known = at.known.get(file);
    if (known) return { url: up(at.path) + known + tail };
    if (!file.startsWith(root)) return { place: href.replace(target, file) };
    // 部品は、見ている製品のページへ移る。
    const page = file.slice(root.length),
      own = page.replace(/^Products\/\w+\//, "");
    return {
      url:
        up(at.path) +
        (own !== page && at.pages.has(own) ? at.base + own : page) +
        tail,
    };
  };
}
