/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：差分・コードの表示部品の行の組み立てを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  internals,
  load,
} from "../../../../design-system-builder/tests/support/official.ts";

const { zoomSteps, nextZoom, zoomStops, zoomChoices, zoomBounds, clampZoom } =
  await load("contracts/zoom");
const { fitScale, scaleRange, contentAt, placeAt, zoomAbout, pinch } =
  await load("renderers/web/panzoom");
const { tokenize, tokenLines, languageOf } = await internals("CodeViewer", [
  "tokenize",
  "tokenLines",
  "languageOf",
]);
const {
  parseMarkdown: parse,
  resolveReference: resolve,
  blocks,
  inline,
  slug,
  plain,
} = await internals("MarkdownViewer", ["blocks", "inline", "slug", "plain"]);

/** 置き方を決める前の、解析した構造。 */
const blocksOf = (source: string) =>
  blocks(source.split("\n"), new Map(), [], []);
test("倍率の刻みは共通の段を範囲で絞り、段の間からは指定方向の次の段へ進む", () => {
  assert.deepEqual(
    [...zoomSteps],
    [10, 25, 50, 75, 100, 125, 150, 175, 200, 300, 400, 600, 800],
  );
  assert.equal(nextZoom(100, 1, 10, 800), 125);
  assert.equal(nextZoom(100, -1, 10, 800), 75);
  // 段の間（連続操作で得た 73%）から
  assert.equal(nextZoom(73, 1, 10, 800), 75);
  assert.equal(nextZoom(73, -1, 10, 800), 50);
  assert.equal(nextZoom(74.7, 1, 10, 800), 100, "ほぼ段の値は同じ段とみなす");
  // 範囲の端
  assert.equal(nextZoom(200, 1, 25, 200), 200);
  assert.equal(nextZoom(25, -1, 25, 200), 25);
  // 範囲の端が段でない場合（全体表示で得た 7%）も端を段に含める
  assert.deepEqual(zoomStops(7, 150).slice(0, 3), [7, 10, 25]);
  assert.equal(nextZoom(10, -1, 7, 150), 7);
  assert.equal(nextZoom(140, 1, 25, 150), 150);
  assert.equal(clampZoom(900, 10, 800), 800);
});
test("倍率の選択肢は範囲の刻みに現在の倍率を加え、上下限では該当する操作だけを止める", () => {
  assert.deepEqual(
    zoomChoices(100, 25, 200),
    [25, 50, 75, 100, 125, 150, 175, 200],
  );
  assert.deepEqual(
    zoomChoices(73, 25, 200),
    [25, 50, 73, 75, 100, 125, 150, 175, 200],
  );
  assert.deepEqual(zoomBounds(25, 25, 200), { minimum: true, maximum: false });
  assert.deepEqual(zoomBounds(200, 25, 200), { minimum: false, maximum: true });
  assert.deepEqual(zoomBounds(100, 25, 200), {
    minimum: false,
    maximum: false,
  });
});
test("全体表示は原寸と上限を超えず、巨大な内容では全体表示を下限にする", () => {
  assert.equal(
    fitScale({ width: 200, height: 100 }, { width: 800, height: 600 }, 1),
    1,
  );
  assert.equal(
    fitScale({ width: 1600, height: 600 }, { width: 800, height: 600 }, 1),
    0.5,
  );
  assert.equal(
    fitScale({ width: 100, height: 100 }, { width: 800, height: 600 }, 1.5),
    1.5,
  );
  assert.equal(
    fitScale({ width: 0, height: 0 }, { width: 800, height: 600 }, 1),
    1,
  );
  // 画像：最小は 10% と Fit の小さい方、最大 800%
  assert.deepEqual(scaleRange(0.05, 0.1, 8), { min: 0.05, max: 8 });
  assert.deepEqual(scaleRange(0.5, 0.1, 8), { min: 0.1, max: 8 });
  // 依存図：通常 25〜200%、全体表示の上限 150%
  const fit = fitScale(
    { width: 20000, height: 600 },
    { width: 800, height: 600 },
    1.5,
  );
  assert.ok(fit < 0.25);
  assert.equal(scaleRange(fit, 0.25, 2).min, fit);
});
test("拡縮の基準点の下にある内容は動かない", () => {
  const content = { width: 1000, height: 800 },
    viewport = { width: 400, height: 300 };
  const view = { x: 100, y: 50, scale: 1 };
  const point = [120, 80];
  const at = contentAt(view, point, content, viewport, false);
  const next = zoomAbout(view, 2, point, content, viewport, false);
  const after = contentAt(next, point, content, viewport, false);
  assert.deepEqual(
    after.map((v) => Math.round(v * 1000) / 1000),
    at.map((v) => Math.round(v * 1000) / 1000),
  );
  // 中央寄せ：内容が表示領域より小さいとき
  const small = { width: 100, height: 100 };
  const c = zoomAbout(
    { x: 0, y: 0, scale: 1 },
    2,
    [200, 150],
    small,
    viewport,
    true,
  );
  assert.deepEqual([c.x, c.y], [0, 0]);
  assert.deepEqual(
    contentAt({ x: 0, y: 0, scale: 1 }, [200, 150], small, viewport, true),
    [50, 50],
  );
  // 範囲の外へ出さない
  assert.deepEqual(
    placeAt([0, 0], [0, 0], 1, content, viewport, false),
    [0, 0],
  );
  assert.deepEqual(
    placeAt([1000, 800], [0, 0], 1, content, viewport, false),
    [600, 500],
  );
  assert.deepEqual(pinch([0, 0], [30, 40]), { distance: 50, center: [15, 20] });
});
test("構文の区分は原文を失わず、対応しない言語は区分なしにする", () => {
  const code =
    'const a = "日本語" // 説明\nfunction f(x: Rows) { return 42 }\n\n\tlet t = `x`';
  const tokens = tokenize(code, "typescript");
  assert.equal(tokens.map((t) => t.text).join(""), code);
  const kinds = Object.fromEntries(
    tokens
      .filter((t) => t.kind !== "plain")
      .map((t) => [t.text.trim(), t.kind]),
  );
  assert.equal(kinds.const, "keyword");
  assert.equal(kinds['"日本語"'], "string");
  assert.equal(kinds["// 説明"], "comment");
  assert.equal(kinds.f, "function");
  assert.equal(kinds.Rows, "type");
  assert.equal(kinds["42"], "number");
  assert.deepEqual(tokenize("a b", "cobol"), [{ kind: "plain", text: "a b" }]);
  assert.deepEqual(tokenize("", undefined), []);
  const lines = tokenLines(code, "typescript");
  assert.equal(lines.length, 4);
  assert.deepEqual(lines[2], [], "空行は空の行");
  assert.equal(lines[3].map((t) => t.text).join(""), "\tlet t = `x`");
  // 行をまたぐコメントは各行で同じ区分
  assert.deepEqual(
    tokenLines("/* a\nb */ x", "javascript").map((l) => l[0].kind),
    ["comment", "comment"],
  );
  assert.equal(languageOf("src/a.tsx"), "typescript");
  assert.equal(languageOf("README"), undefined);
});
test("Markdown の見出しは位置の名前を持ち、重複は番号で区別する", () => {
  const doc = parse(
    '# 概要\n\n## 手順\n\n## 手順\n\n### Step 1: 準備!\n\n<a id="custom"></a>\n\n#### 補足',
  );
  assert.deepEqual(
    doc.toc.map((t) => [t.level, t.id]),
    [
      [1, "概要"],
      [2, "手順"],
      [2, "手順-1"],
      [3, "step-1-準備"],
      [4, "補足"],
    ],
  );
  assert.deepEqual(doc.anchors, ["custom"]);
  assert.equal(slug("Hello, World"), "hello-world");
});
test("Markdown の行内要素と HTML の扱い", () => {
  assert.deepEqual(inline("a **b** *c* `d` [e](f.md) ![g](h.png)"), [
    { type: "text", value: "a " },
    { type: "strong", children: [{ type: "text", value: "b" }] },
    { type: "text", value: " " },
    { type: "emphasis", children: [{ type: "text", value: "c" }] },
    { type: "text", value: " " },
    { type: "code", value: "d" },
    { type: "text", value: " " },
    { type: "link", href: "f.md", children: [{ type: "text", value: "e" }] },
    { type: "text", value: " " },
    { type: "image", alt: "g", src: "h.png" },
  ]);
  assert.deepEqual(
    inline('<b onclick="x()">太字</b>').map((n) => n.type),
    ["html", "text", "html"],
  );
  assert.deepEqual(inline("a\\*b snake_case_name"), [
    { type: "text", value: "a*b snake_case_name" },
  ]);
  assert.equal(plain(inline("**a** [b](c)")), "a b");
  assert.deepEqual(
    blocksOf("<script>alert(1)</script>\n\n段落").map((b) => b.type),
    ["html", "paragraph"],
  );
});
test("Markdown のブロック：表・コード・mermaid・引用・入れ子の箇条書き", () => {
  const made = blocksOf(
    [
      "| 名前 | 値 \\| 単位 | 右 |",
      "|:--|:-:|--:|",
      "| a | b | c |",
      "",
      "```ts",
      "const a = 1",
      "```",
      "",
      "```mermaid",
      "graph LR",
      "a --> b",
      "```",
      "",
      "> 引用",
      "> 続き",
      "",
      "- 一つ目",
      "  - 入れ子",
      "- 二つ目",
      "",
      "1. 番号",
      "2. 次",
      "",
      "---",
      "",
      "本文の",
      "続き",
    ].join("\n"),
  );
  assert.deepEqual(
    made.map((b) => b.type),
    ["table", "code", "mermaid", "quote", "list", "list", "rule", "paragraph"],
  );
  const [table, code, mermaid, quote, list, ordered, , para] = made;
  assert.deepEqual(table.align, ["left", "center", "right"]);
  assert.equal(plain(table.head[1]), "値 | 単位");
  assert.equal(code.language, "ts");
  assert.equal(code.value, "const a = 1");
  assert.equal(mermaid.value, "graph LR\na --> b");
  assert.equal(quote.children[0].type, "paragraph");
  assert.equal(list.items.length, 2);
  assert.equal(list.items[0][1].type, "list", "入れ子の箇条書き");
  assert.equal(ordered.ordered, true);
  assert.equal(ordered.start, 1);
  assert.equal(plain(para.children), "本文の 続き");
});
test("参照先の解決：相対パス・アンカー・範囲外", () => {
  assert.deepEqual(resolve("#手順", "docs/a.md"), {
    kind: "anchor",
    id: "手順",
  });
  assert.deepEqual(resolve("b.md#x", "docs/a.md"), {
    kind: "file",
    path: "docs/b.md",
    anchor: "x",
  });
  assert.deepEqual(resolve("../c/d.md", "docs/a.md"), {
    kind: "file",
    path: "c/d.md",
    anchor: undefined,
  });
  assert.equal(resolve("../../x.md", "docs/a.md").kind, "outside");
  assert.equal(resolve("/etc/x", "docs/a.md").kind, "outside");
  assert.equal(resolve("file:///c:/x", "docs/a.md").kind, "outside");
  assert.equal(resolve("https://example.com", "docs/a.md").kind, "external");
});
