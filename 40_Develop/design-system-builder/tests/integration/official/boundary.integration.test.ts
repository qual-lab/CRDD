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
import { join, resolve } from "node:path";
import {
  load,
  structure,
  filesOf,
  madeFiles,
  output,
  product,
  text,
  valuesOf,
  entriesOf,
  treeOf,
  type Free,
} from "../../support/official.ts";

const { input } = await load("@product/runtime");
const { generate } = await load("generator/appearance");
const { logical } = await load("renderers/web/compiler");
const { idOf, attr, project } = await load("contracts/attributes");
const { literal } = await load("contracts/style-properties");
const { connect } = await load("renderers/web/connect");
const { complete } = await load("renderers/web/compose");
const { kebab } = await load("renderers/web/automatic");
const { bindings } = await load("renderers/web/stylesheet");
const { common, rootable } = await load("renderers/web/bindings");
const { drawing: describeDrawing } = await load("renderers/web/table");
const { definitions } = await load("@product/definitions");
const { catalog } = await load("@product/catalog");
const { apply } = await load("renderers/web/appearance");
const { published } = await load("@product/appearance");
const { drawing } = await load("@product/drawing");

// 部品と利用側の境界：利用側は公開入力（appearance と機能の Props）だけで差を渡し、部品の内部の class・属性・変数を指定しない。
/** 適用の計算。画面の外でも確かめられるよう、ブランド・テーマを直接渡す。 */
const draw = (o, v, a, theme = "crdd/default") => apply(o, v, a, theme);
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
test("Viewer は、部品の class・属性・変数を指さない", () => {
  // Viewer 自身の操作と表は部品ではないため、要素・属性の指定は対象にしない。
  const files = filesOf(resolve(import.meta.dirname, "../../../src/viewer")),
    css = files.filter((f) => f.endsWith(".css"));
  let seen = 0;
  for (const f of css)
    for (const [selector] of rules(text(f))) {
      seen++;
      assert.ok(
        !classes(selector).some((c) => owned.has(c) && !shared.has(c)),
        `${f} ${selector}`,
      );
    }
  assert.ok(seen > 40, String(seen));
  for (const f of files.filter((x) => x.endsWith(".tsx")))
    assert.deepEqual(
      reaches(text(f), f).filter((x) => x.startsWith("<")),
      [],
      f,
    );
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
test("適用処理は、型を通らない値・存在しない参照を描画へ流さず知らせる", () => {
  const bad = [
    ["Button", "Primary", { Container: { Height: "Semantic.Base.None.Size" } }],
    [
      "Button",
      "Primary",
      { Container: { Height: "Semantic.Base.Structural.Muted.Color" } },
    ],
    ["Button", "Primary", { Container: { Height: { value: -10, unit: "%" } } }],
    ["Button", "Primary", { Container: { Height: 12 } }],
    ["Button", "Primary", { Border: { Style: "Foo" } }],
    ["Frame", "Primary", { Container: { Scroll: "Foo" } }],
    ["Frame", "Primary", { Container: { Wrap: "true" } }],
    [
      "Frame",
      "Primary",
      {
        Container: {
          Direction: "Semantic.Components.Frame.Primary.Container.Align",
        },
      },
    ],
  ];
  for (const [o, v, a] of bad) {
    let look: Free;
    const out = report(() => {
      look = draw(o, v, a);
    });
    assert.equal(out.length, 1, JSON.stringify(a));
    assert.equal(look.style, undefined, JSON.stringify(a));
  }
  let look: Free;
  assert.deepEqual(
    report(() => {
      look = draw("Frame", "Primary", {
        Container: {
          Wrap: false,
          Gap: 0,
          Scroll: "Semantic.Components.Tabs.Primary.List.Scroll",
        },
      });
    }),
    [],
  );
  assert.equal(look.value("Container", "Scroll"), "None");
  assert.equal(look.value("Container", "Wrap"), false);
  assert.equal(valuesOf(look.style).includes("0px"), true);
});
// 公開入力の生成と接続。
const kinds = new Map(catalog.map((x) => [x.key, "Components"])),
  custom = new Set(catalog.filter((x) => x.custom).map((x) => x.key));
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
            common(part, property as Property) ||
            // 構成か計算が読み取って、置いた組み込みへ渡す属性。
            (/look\.styles\(\[([^\]]*)/.exec(source)?.[1] ?? "").includes(
              `'${k}'`,
            ) ||
            source.includes(`look.pick('${part}','${property}')`) ||
            passed?.[k] ||
            rootable(part, property as Property),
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
test("生成物は現在の定義から作った結果と一致する", () => {
  const made = generate();
  assert.deepEqual(
    published,
    JSON.parse(made.text.match(/export const published:unknown=(.*)/)[1]),
  );
  assert.deepEqual(
    JSON.parse(text(join(product_css, "logical.tokens.json"))),
    made.list,
  );
  assert.deepEqual(
    drawing,
    JSON.parse(describeDrawing().match(/export const drawing:unknown=(.*)/)[1]),
  );
});
/** 変えた定義の生成に要る最小の入力。値は、既存の Token は現在の値、足した Token は定義に書いた直接値から取る。 */
function lite(shape) {
  const { entries, near } = project(shape),
    now = input.semantic.crdd.default,
    usage = { ...now.usage };
  for (const e of entries) usage[e.key] ??= literal(e.property, e.recipe);
  return {
    entries,
    near,
    defaultBrand: "crdd",
    defaultMode: "default",
    semantic: { crdd: { default: { tokens: now.tokens, usage } } },
  };
}
test("定義へ属性を足すだけで、公開型・適用の対応表・描画の指定が追従する", () => {
  const next = definitions.map((d) =>
    d.owner !== "ToolBar"
      ? d
      : {
          ...d,
          attributes: [
            ...d.attributes,
            {
              ...attr("Container", "Justify", "Value.Start"),
              variant: ["Primary"],
            },
            {
              ...attr("Container", "Scroll", "Value.None"),
              variant: ["Primary"],
            },
          ],
        },
  );
  const shape = structure(next, kinds, custom),
    made = generate(shape, lite(shape)).text;
  const table = JSON.parse(made.match(/export const published:unknown=(.*)/)[1])
    .ToolBar.Primary.a;
  assert.equal(table["Container.Justify"].k, "Start");
  assert.equal(table["Container.Scroll"].k, "None");
  // 列挙値の描き方（data 属性か CSS か）も、接続を書き足さずに決まる。
  const web = connect(shape, complete(shape)),
    how = JSON.parse(
      describeDrawing(web).match(/export const drawing:unknown=(.*)/)[1],
    ).ToolBar.Primary;
  assert.equal(how["Container.Scroll"], "data-scroll");
  assert(
    bindings(web, project(shape).near).includes(
      `justify-content:var(${how["Container.Justify"]})`,
    ),
    "描画の指定",
  );
  assert.equal(published.ToolBar.Primary.a["Container.Justify"], undefined);
});
/** appearance の誤りの報告を集める。 */
function report(run, how: "error" | "warn" = "error") {
  const saved = console[how],
    out = [];
  console[how] = (m) => out.push(m);
  try {
    run();
  } finally {
    console[how] = saved;
  }
  return out;
}
test("0・false は有効な値、undefined は標準へ戻し、公開していない属性・組み合わせの誤りを知らせる", () => {
  const style = (o, v, a) => draw(o, v, a).style;
  assert.deepEqual(
    style("Tabs", "Primary", { List: { Gap: 0, Wrap: false } }),
    { "--bind-Tabs-List-Gap": "0px", "--bind-Tabs-List-Wrap": "nowrap" },
  );
  assert.equal(
    style("Tabs", "Primary", { List: { Gap: undefined } }),
    undefined,
  );
  assert.equal(
    draw("Tabs", "Primary", { List: { Scroll: undefined } }).value(
      "List",
      "Scroll",
    ),
    "None",
  );
  // Hover の指定は、定義で Hover を参照する Pressed だけに追従し、Default・Disabled は変えない。Pressed を直接指定すればそれを優先する。
  assert.deepEqual(
    Object.keys(
      style("Button", "Primary", { Background: { Fill: { Hover: "None" } } }),
    ),
    [
      "--bind-Button-Background-Fill-Hover",
      "--bind-Button-Background-Fill-Pressed",
    ],
  );
  assert.deepEqual(
    style("Button", "Primary", { Background: { Fill: { Pressed: "None" } } }),
    { "--bind-Button-Background-Fill-Pressed": "transparent" },
  );
  assert.equal(
    report(() =>
      style("Container", "Base", { Container: { WidthMode: "Fixed" } }),
    ).length,
    1,
  );
  assert.equal(
    report(() =>
      style("Container", "Base", {
        Container: { WidthMode: "Fixed", Width: { value: 50, unit: "%" } },
      }),
    ).length,
    0,
  );
  // 今の方式では効かない正しい値は、誤りにせず、保ったまま知らせる。方式を変えれば、その値が使われる。
  for (const [owner, variant, idle, name, on] of [
    [
      "Container",
      "Base",
      { Container: { Width: { value: 240, unit: "px" } } },
      "Width",
      { WidthMode: "Fixed" },
    ],
    [
      "Frame",
      "Primary",
      { Container: { Scrollbar: "Always" } },
      "Scrollbar",
      { Scroll: "Vertical" },
    ],
  ] as const) {
    const value = idle.Container[name],
      kept = () => {
        const v = draw(owner, variant, idle).value("Container", name);
        assert.deepEqual(v, value);
      };
    assert.deepEqual(report(kept), []);
    assert.equal(report(kept, "warn").length, 1);
    const active = () =>
      assert.deepEqual(
        draw(owner, variant, { Container: { ...idle.Container, ...on } }).value(
          "Container",
          name,
        ),
        value,
      );
    assert.deepEqual([report(active), report(active, "warn")], [[], []]);
  }
  assert.equal(
    report(() =>
      style("Tabs", "Primary", {
        List: { Columns: "Three", Scroll: "Horizontal" },
      }),
    ).length,
    1,
  );
  for (const bad of [
    { List: { Gap: "12px" } },
    { List: { Gap: 12 } },
    { List: { Unknown: 0 } },
    { List: { Wrap: "yes" } },
  ])
    assert.equal(
      report(() => style("Tabs", "Primary", bad)).length,
      1,
      JSON.stringify(bad),
    );
});
