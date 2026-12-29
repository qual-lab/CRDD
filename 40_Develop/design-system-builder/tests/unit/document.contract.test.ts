/**
 * @packageDocumentation
 * @responsibility 定義書の読取りと HTML への変換を検証する。
 * @trace ERB-UT-056
 * @level UT
 * @scope registry/document と build/article
 * @boundary メモリ内。定義書のファイルだけは試験の作業領域に置く
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test, { after } from "node:test";
import { articleOf, reachOf } from "../../src/build/article.ts";
import {
  bodyOf,
  documentOf,
  leadOf,
  withoutLead,
} from "../../src/registry/document.ts";
const base = resolve(import.meta.dirname, "../../../../.crdd-tmp/tests");
mkdirSync(base, { recursive: true });
const area = mkdtempSync(join(base, "document-"));
after(() => rmSync(area, { recursive: true, force: true }));
let turn = 0;
const read = (body: string, head = "# CMP-000901 札\n\n") => {
    const dir = join(area, String(++turn), "CMP-000901");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "component_definition.md"), head + body);
    return documentOf(dir, "component_definition.md");
  },
  file = "04_UI/Definitions/CMP-000901/component_definition.md",
  reach = reachOf({
    path: "Products/Acme/Components/Tile/tile.html",
    file,
    base: "Products/Acme/",
    known: new Map([
      [
        "04_UI/Definitions/CMP-000902/component_definition.md",
        "Products/Acme/Components/Note/note.html",
      ],
    ]),
    pages: new Set(["Guidelines/usage.html"]),
  }),
  html = (body: string) =>
    articleOf(read(`## 概要と責務\n\n${body}`), [], reach)
      .map((c) => c.html)
      .join("\n");
test("1文ごとの改行を一つの段落へつなぎ、概要は最初の段落だけを使う", () => {
  const d = read(
    "## 概要と責務\n\n一文目。\n二文目は Tool\nBar を使う。\n\n次の段落。\n\n## 履歴\n\n第1版\n",
  );
  assert.equal(d.name, "札");
  assert.equal(leadOf(d), "一文目。二文目は Tool Bar を使う。");
  assert.deepEqual(bodyOf(withoutLead(d)), {
    概要と責務: "次の段落。",
    履歴: "第1版",
  });
  const [first] = articleOf(d, ["履歴"], reach);
  assert.equal(articleOf(d, ["履歴"], reach).length, 1);
  assert.equal(
    first?.html,
    "<p>一文目。二文目は Tool Bar を使う。</p>\n<p>次の段落。</p>",
  );
});
test("見出し・一覧・表・コード・強調を変換し、文字をそのまま要素にしない", () => {
  assert.equal(
    html(
      '始まり。\n\n<a id="k001"></a>\n### K001 `a<b` の**使い方**\n\n- 一\n  続き\n  - 内側\n- 二\n\n1. 先\n\n| 名 | 値 |\n|---|---|\n| `x\\|y` | <i> |\n\n```\n<Tile a="b">\n```\n',
    ),
    [
      "<p>始まり。</p>",
      '<h3 id="K001">K001 <code>a&lt;b</code> の<strong>使い方</strong></h3>',
      "<ul><li>一続き<ul><li>内側</li></ul></li><li>二</li></ul>",
      "<ol><li>先</li></ol>",
      '<div class="recordTable"><table><thead><tr><th>名</th><th>値</th></tr></thead><tbody><tr><td><code>x|y</code></td><td>&lt;i&gt;</td></tr></tbody></table></div>',
      "<pre><code>&lt;Tile a=&quot;b&quot;&gt;</code></pre>",
    ].join("\n"),
  );
});
test("リンクは、閲覧画面にあるページへ移り、ほかの文書は所在を示す", () => {
  assert.equal(
    html(
      "[甲](../CMP-000902/component_definition.md#k002)、[乙](../../Design_System/Products/Other/Guidelines/usage.html#a)、[丙](../../Design_System/Screens/UI-000901/index.html)、[丁](../UI-000901/ui_definition.md#x)、[戊](#k001)。",
    ),
    '<p><a href="../../../../Products/Acme/Components/Note/note.html#K002">甲</a>、<a href="../../../../Products/Acme/Guidelines/usage.html#a">乙</a>、<a href="../../../../Screens/UI-000901/index.html">丙</a>、丁（<code class="source">04_UI/Definitions/UI-000901/ui_definition.md#x</code>）、<a href="#K001">戊</a>。</p>',
  );
});
test("読めない書式・重なった ID・宛先のない ID・形の違う表は、場所を示して止める", () => {
  for (const [body, wanted] of [
    ["始まり。\n\n<b>強い</b>", /読めない書式 .*「<b>強い<\/b>」/],
    ["始まり。\n\n> 引用", /読めない書式/],
    ["始まり。\n\n##### 深い", /読めない書式/],
    ["始まり。\n\n```\n閉じない", /閉じていないコード/],
    ["始まり。\n\n| a | b |\n|---|---|\n| 1 |", /表の形が不正/],
    [
      '始まり。\n\n<a id="a"></a>\n一。\n\n<a id="a"></a>\n二。',
      /ID の重複 CMP-000901/,
    ],
    ['始まり。\n\n<a id="a"></a>', /見出しのない ID/],
  ] as const)
    assert.throws(() => html(body), wanted, body);
  // 出さない章も読み、誤りを隠さない。
  assert.throws(
    () =>
      articleOf(
        read("## 概要と責務\n\n始まり。\n\n## 履歴\n\n<b>x</b>\n"),
        ["履歴"],
        reach,
      ),
    /読めない書式/,
  );
  assert.throws(
    () => read("## 概要と責務\n\n一。\n\n## 概要と責務\n"),
    /章の重複/,
  );
  assert.throws(() => read("## 目的\n\n一。\n"), /章がない/);
  assert.throws(() => read("", "# CMP-000902 札\n"), /ID の不一致/);
  assert.throws(() => leadOf(read("## 概要と責務\n\n- 一\n")), /概要がない/);
});
