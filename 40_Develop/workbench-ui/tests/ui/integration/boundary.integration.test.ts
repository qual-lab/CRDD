/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：部品・見本・Viewer の描画の境界と、公開した部位・属性の接続を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import {
  load,
  madeFiles,
  output,
  product,
  text,
  entriesOf,
  treeOf,
} from "../../../../design-system-builder/tests/support/official.ts";

const { logical } = await load("renderers/web/compiler");
const { idOf } = await load("contracts/attributes");

const { kebab } = await load("renderers/web/automatic");

const { common, rootable } = await load("renderers/web/bindings");

const { published } = await load("@product/appearance");
const { drawing } = await load("@product/drawing");

// 部品と利用側の境界：利用側は公開入力（appearance と機能の Props）だけで差を渡し、部品の内部の class・属性・変数を指定しない。

/** UI・画面の描画。構成から生成する。 */
const uses = [...product.chain.slice(1), ...product.screens].flatMap((x) =>
  madeFiles(x.id),
);
const owners = new Map(
    product.parts.flatMap((p) => madeFiles(p.key).map((f) => [f, p.key])),
  ),
  parts = [...owners.keys()],
  ownerOf = (f) => owners.get(f);
const product_css = join(output, "Products/Workbench");
/** 部品の描画が付ける class → 所有する部品。 */
const owned = new Map(
  parts.map((f) => [kebab(ownerOf(f)), new Set([ownerOf(f)])]),
);
for (const f of parts)
  for (const [, c] of text(f).matchAll(/(?:\bname=|\bdress\()"([a-z][\w-]*)/g))
    owned.set(c, (owned.get(c) ?? new Set()).add(ownerOf(f)));
// Foundations が製品全体へ公開する、部品に属さない並びと文字の色。
const shared = new Set([
  "system",
  "tools",
  "grow",
  "muted",
  "increase",
  "decrease",
  "visually-hidden",
]);
// 条件（@media・@container など）の見出しを外し、中の最初の規則も数える。
const rules = (css) =>
  [
    ...css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/@[^{};]+[{;]/g, "")
      .matchAll(/([^{}]+)\{([^{}]*)/g),
  ]
    .map((m) => [m[1].trim(), m[2]])
    .filter(([s]) => s && !s.startsWith("@"));
const classes = (s) => [...s.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]);
/** 利用側の CSS が部品の内部を指す箇所。 */
export function crossings(css) {
  const found = [];
  // 入れ子の規則は使わない（指す先が選択子だけで読めなくなる）。
  if (
    /\{[^{}]*\{/.test(
      css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@[^{};]+[{;]/g, ""),
    )
  )
    found.push("入れ子の規則");
  for (const [selector, body] of rules(css)) {
    for (const c of new Set(classes(selector)))
      if (owned.has(c) && !shared.has(c))
        found.push(`${selector}：.${c}（${[...owned.get(c)].join("・")}）`);
    // 属性と操作の要素は部品が付ける。利用側は自身の class だけを指す。
    if (/\[|:has\(/.test(selector))
      found.push(`${selector}：部品の属性・読み上げ名・:has()`);
    if (
      /(?:^|[\s>+~,(])(?:button|input|select|textarea|nav|ul|ol|li|table|details|summary|dialog|svg|hr|\*)(?![\w-])/.test(
        selector,
      )
    )
      found.push(`${selector}：部品が描く要素`);
    if (/--(?:bind-|Semantic-(?:Components|Patterns)-)/.test(body))
      found.push(`${selector}：部品の変数`);
  }
  return found;
}
/** 利用側の TSX が部品の内部を指す箇所。構文木を読むため、属性の値の形や順に左右されない。 */
export function reaches(tsx, name = "a.tsx") {
  const found = [],
    { program, errors } = treeOf(name, tsx);
  assert.deepEqual(errors, [], `${name} を読めない`);
  const key = (n) => n?.name ?? n?.value;
  // 文字列のうち読める部分。変数の部分は空にし、読める部分が一つもなければ undefined。
  const words = (n) =>
    n?.type === "Literal"
      ? String(n.value)
      : n?.type === "TemplateLiteral"
        ? n.quasis.map((q) => q.value.cooked).join("")
        : n?.type === "BinaryExpression" && n.operator === "+"
          ? [words(n.left), words(n.right)]
              .filter((x) => x !== undefined)
              .join("") || undefined
          : undefined;
  const locals = new Map();
  (function gather(n) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(gather);
    if (
      n.type === "VariableDeclarator" &&
      n.id.type === "Identifier" &&
      n.init &&
      n.init.type !== "Identifier"
    )
      locals.set(n.id.name, n.init);
    for (const k in n) if (k !== "start" && k !== "end") gather(n[k]);
  })(program);
  const component = (n) =>
    n.type === "JSXMemberExpression" ||
    (n.type === "JSXIdentifier" && /^[A-Z]/.test(n.name));
  /** 広げて渡す値の中の入力名。条件式と論理式の枝もたどる。 */
  const spread = (n, seen = []) =>
    n?.type === "ObjectExpression"
      ? n.properties.flatMap((p) =>
          p.type === "SpreadElement" ? spread(p.argument, seen) : [key(p.key)],
        )
      : n?.type === "ConditionalExpression"
        ? [...spread(n.consequent, seen), ...spread(n.alternate, seen)]
        : n?.type === "LogicalExpression"
          ? [...spread(n.left, seen), ...spread(n.right, seen)]
          : n?.type === "ParenthesizedExpression"
            ? spread(n.expression, seen)
            : n?.type === "Identifier" && !seen.includes(n.name)
              ? spread(locals.get(n.name), [...seen, n.name])
              : [];
  /** class の値の枝。 */
  const values = (n) =>
    n?.type === "JSXExpressionContainer" ||
    n?.type === "ParenthesizedExpression"
      ? values(n.expression)
      : n?.type === "ConditionalExpression"
        ? [...values(n.consequent), ...values(n.alternate)]
        : n?.type === "LogicalExpression"
          ? [...values(n.left), ...values(n.right)]
          : [words(n)];
  const inner = (s) =>
    s?.split(/\s+/).some((c) => owned.has(c) && !shared.has(c));
  function visit(n) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(visit);
    if (n.type === "JSXOpeningElement" && component(n.name))
      for (const a of n.attributes) {
        const names =
          a.type === "JSXAttribute" ? [key(a.name)] : spread(a.argument);
        for (const x of names)
          if (x === "style" || x === "className")
            found.push(`<${n.name.name ?? "部品"} ${x}>`);
      }
    // 利用側の要素に部品の class を付けない。
    if (
      n.type === "JSXAttribute" &&
      key(n.name) === "className" &&
      values(n.value).some(inner)
    )
      found.push(`class ${values(n.value).filter(Boolean).join(" ")}`);
    if (n.type === "CallExpression") {
      if (
        key(n.callee) === "createElement" ||
        key(n.callee?.property) === "createElement"
      ) {
        for (const x of n.arguments[0]?.type === "Identifier"
          ? spread(n.arguments[1])
          : [])
          if (x === "style" || x === "className")
            found.push(`<${n.arguments[0].name} ${x}>`);
      }
      // 補助の関数へ渡す選択子も調べる。
      for (const a of n.arguments) {
        const s = words(a);
        if (
          s &&
          /^\s*[.#:[\w]/.test(s) &&
          [...s.matchAll(/(?:^|[\s>+~,(\w\])])\.([a-zA-Z][\w-]*)/g)].some(
            (m) => owned.has(m[1]) && !shared.has(m[1]),
          )
        )
          found.push(`選択子 ${s}`);
      }
      const method = key(n.callee?.property),
        given = words(n.arguments[0]);
      if (
        ["querySelector", "querySelectorAll", "closest", "matches"].includes(
          method,
        )
      ) {
        // 焦点の移動と長さの計測は、公開された意味（役割・読み上げの属性・id）で探す。部品の class と data 属性は使わない。
        if (given === undefined) found.push(`${method} の対象が読めない`);
        else if (
          classes(given ?? "").some((c) => owned.has(c) && !shared.has(c)) ||
          /\[data-/.test(given ?? "")
        )
          found.push(`${method} ${given}`);
      }
      if (
        (method === "getElementsByClassName" &&
          (given === undefined ||
            given.split(/\s+/).some((c) => owned.has(c) && !shared.has(c)))) ||
        method === "getElementsByTagName"
      )
        found.push(`${method} ${given}`);
    }
    const s = words(n);
    if (s && /--(?:bind-|Semantic-(?:Components|Patterns)-)/.test(s))
      found.push(s);
    for (const k in n) if (k !== "start" && k !== "end") visit(n[k]);
  }
  visit(program);
  return found;
}
test("利用側（UI・SCR）は部品の内部の class・属性・変数を指定しない", () => {
  let seen = 0;
  for (const f of uses) {
    seen++;
    assert.deepEqual(reaches(text(f), f), [], f);
  }
  assert(seen >= 2, `検査した件数 ${seen}`);
});
test("境界の検査は、是正前の書き方をすべて見つける", () => {
  for (const css of [
    ".desk .container{max-height:65%}",
    ".desk .tabs{gap:0}",
    ".x .accordion-item-body{display:grid}",
    ".x [data-variant=Panel]{width:1px}",
    '.x [aria-label="表示"]{order:1}',
    ".x div:has(>nav){gap:0}",
    ".x{--bind-Tabs-Primary-List-Gap:0}",
    "@media(max-width:880px){.desk .tabs{gap:0}}",
    "@container(max-width:465px){@media print{.x .page-header{order:1}}}",
    ".desk button[aria-selected=true]{color:red}",
    ".desk [data-width=Fill]{width:1px}",
    ".desk [role=tablist]{gap:0}",
    ".desk nav button{gap:0}",
    ".desk{.tabs{gap:0}}",
  ])
    assert.equal(crossings(css).length > 0, true, css);
  for (const tsx of [
    "e.querySelector('.list-item')",
    "e.closest('.container')",
    "'--Semantic-Components-Tabs-Primary'",
    "<Container style={{width:1}}/>",
    '<Button variant="Primary" className="x"/>',
    '<Container appearance={{Content:{Gap:"L2"}}} style={{width:1}}/>',
    '<Button onClick={()=>{x()}} className="y"/>',
    "<Tabs {...{style:{width:1}}}/>",
    'document.getElementsByClassName("list-item")',
    'e.querySelector("[data-scroll=Vertical]")',
    'e.querySelector(id+" .list-item")',
    "e.closest(`.list-item`)",
    "<Container {...(x?{style:{width:1}}:{})}/>",
    '<Container {...(x&&{className:"y"})}/>',
    "const s={style:{width:1}};<Container {...s}/>",
    "React.createElement(Container,{style:{width:1}})",
    'rowsOf(".list-item")',
    '<div className="list-item"/>',
    '<div className={x?"list-item":"y"}/>',
    'const style=a?style:b;<Container {...style} className="y"/>',
    "<Container {...{...s,...{style:{}}}}/>",
  ])
    assert.equal(reaches(tsx).length > 0, true, tsx);
  for (const css of [
    ".desk .bucket{display:grid;gap:var(--Semantic-Base-Spacing-L3-Size)}",
    ".desk .tools{gap:0}",
  ])
    assert.deepEqual(crossings(css), []);
});
test("Main Content は自身の属性を持たず、並べる方式の属性は Split View が持つ", () => {
  // 受け継いだ部位・置いた部品の初期値は、自身の属性に数えない。
  const own = (key) =>
    logical.definitions
      .find((d) => d.owner === key)
      .attributes.map((a) => `${a.part}.${a.property}`)
      .sort();
  assert.deepEqual(own("MainContent"), []);
  // 高さの方式は、受け継いだ枠の初期値を変えたもの。
  assert.deepEqual(own("SplitView"), [
    "Container.HeightMode",
    "Region.MinHeight",
    "Region.MinWidth",
    "Stack.Gap",
    "Switch.Gap",
  ]);
  assert.deepEqual(Object.keys(published.MainContent), ["Base"]);
});

test("全 CMP・PAT の論理 Token が公開入力に載り、すべて描画か構成部品の公開入力へつながる", () => {
  const css = text(join(product_css, "themes.css")),
    ids = new Set(
      Object.keys(JSON.parse(text(join(product_css, "logical.tokens.json")))),
    );
  let count = 0;
  for (const n of logical.nodes.values())
    for (const s of n.slots.values())
      for (const state in s.cells) {
        count++;
        assert(ids.has(idOf(n, s.path, state)), idOf(n, s.path, state));
      }
  assert.equal(count, ids.size);
  for (const [o, vs] of entriesOf(published)) {
    const source = parts
      .filter(
        (f) =>
          f.endsWith(".tsx") &&
          ownerOf(f) === (o === "ScrollBar" ? "Container" : o),
      )
      .map(text)
      .join("\n")
      // 生成した描画の引用符を、手書きに揃えて照合する。
      .replaceAll('"', "'");
    assert.match(
      source,
      new RegExp(`appear\\(['"]${o}['"]`),
      `${o} が公開入力を受けていない`,
    );
    for (const [v, { a, u = {}, m = {}, o: whole = "" }] of entriesOf(vs)) {
      // 根そのものに置いた部品は、受け取った指定をまとめて受ける。
      const [to, as] = whole.split("."),
        passed = /\.whole\(/.test(source) ? published[to]?.[as]?.a : undefined;
      for (const [k, p] of entriesOf(a)) {
        const [part, property] = [
          k.slice(0, k.lastIndexOf(".")),
          k.slice(k.lastIndexOf(".") + 1),
        ];
        // 描き方は接続の対応表が持つ。対応表にないのは、根の寸法・置き方・変形・動き（root()）だけ。どれも描画へ届くことは reach の試験が確かめる。
        const how = drawing[o]?.[v]?.[k],
          local = how?.startsWith("--") && how,
          mark = how?.startsWith("data-") && how;
        assert(
          local ||
            mark ||
            /^[a-z]/.test(how ?? "") ||
            // 大きさ・置き方・変形・動きなど、根に共通の描き方で描ける属性。
            common(part, property) ||
            // 構成か計算が読み取って、置いた組み込みへ渡す属性。
            (/look\.styles\(\[([^\]]*)/.exec(source)?.[1] ?? "").includes(
              `'${k}'`,
            ) ||
            source.includes(`look.pick('${part}','${property}')`) ||
            passed?.[k] ||
            rootable(part, property),
          `${[o, v, k].join(".")} が未接続`,
        );
        // 自身の Token を持たない属性（n）は、参照先の Token が描く。
        if (local && !p.n)
          for (const s of p.s ?? [""])
            assert(
              css.includes(`var(${local}${s ? `-${s}` : ""})`),
              `${local + (s ? `-${s}` : "")} を読む描画がない`,
            );
        if (mark)
          assert(
            source.includes(`.data('${part}')`) ||
              source.includes(`.value('${part}','${property}')`),
            `${[o, v, k].join(".")} の属性を付けていない`,
          );
      }
      // 構成部位は、利用先の appearance か文字の属性として渡す。部位の中の Token は必ずこの経路を通る。
      for (const k of Object.keys(m))
        assert(
          // 根そのものに置いた部品へ渡す値は、自身の公開属性として並ぶ。
          u[k.split(".")[0]] ?? a[k],
          `${[o, v, k].join(".")} の構成部位がない`,
        );
      for (const [part, [to, via]] of entriesOf(u)) {
        const direct =
          (/\.(?:part|text)\(/.test(source) && source.includes(`'${part}'`)) ||
          // 根そのものに置いた部品の部位は、まとめて渡す。
          (via && via === published[o][v].o && /\.whole\(/.test(source));
        assert(direct, `${o}.${part} を渡していない`);
        assert(published[to.split(".")[0]]?.[to.split(".")[1]], to);
      }
    }
  }
});
