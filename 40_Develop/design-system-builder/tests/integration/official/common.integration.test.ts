/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：定義・値・公開契約が、画面の実装がなくても成り立つことを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { flat } from "../../support/theme.ts";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve as resolvePath } from "node:path";
import { pathToFileURL } from "node:url";
import { locateModule } from "../../../src/registry/context.ts";
import {
  context,
  definitionsRoot,
  entriesOf,
  load,
  product,
  repository,
  structure,
  text,
  treeOf,
} from "../../support/official.ts";
const { describe, evaluator, generate, logical, resolve, routeOf, valueAt } =
  await load("generator/design");
const { attr, project } = await load("contracts/attributes");
const { customs } = await load("registry/logical");
const { definitions } = await load("@product/definitions");
const { catalog } = await load("@product/catalog");

// デザイン定義と Web の描画の分離：共通（定義・参照・値・公開契約）は、画面の実装・生成物がなくても成り立ち、描き方の変更に影響されない。
const builder = resolvePath(import.meta.dirname, "../../.."),
  entry = join(builder, "bin/design-system-builder.ts"),
  C = "Semantic.Components.",
  r = resolve(),
  standard = { brand: "crdd", theme: "default" };
const kinds = new Map(catalog.map((x) => [x.key, "Components"])),
  build = (list) => structure(list, kinds, customs);
/** 入口から、型の参照・再公開・動的な読込みを含めてたどれるファイルと、外部の名前。 */
function reachable(entries) {
  const files = new Set(),
    outside = new Set<string>();
  const visit = (file) => {
    if (files.has(file)) return;
    files.add(file);
    const { program, errors } = treeOf(file, text(file));
    assert.deepEqual(errors, [], file);
    (function walk(n) {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(walk);
      if (
        [
          "ImportDeclaration",
          "ExportNamedDeclaration",
          "ExportAllDeclaration",
          "ImportExpression",
          "TSImportType",
        ].includes(n.type)
      ) {
        const source = n.source ?? n.argument?.literal ?? n.argument;
        if (source) {
          assert.equal(
            typeof source.value,
            "string",
            `${file} の読込み先が読めない`,
          );
          const to = source.value.startsWith("@")
            ? locateModule(context.modules, source.value)
            : source.value.startsWith(".")
              ? resolvePath(dirname(file), source.value)
              : undefined;
          // 定義は、公開入力から生成した部品の型だけを読む。実行時には残らない。値として読むものは、たどって確かめる。
          if (
            to &&
            n.importKind === "type" &&
            file.endsWith("definition.ts") &&
            source.value.startsWith("@ui/")
          )
            return;
          if (to) visit(to);
          else outside.add(source.value);
        }
      }
      for (const k in n) if (k !== "start" && k !== "end") walk(n[k]);
    })(program);
  };
  entries.map((f) => resolvePath(builder, "src", f)).forEach(visit);
  return {
    files: [...files]
      .map((f) => relative(repository, f).replaceAll("\\", "/"))
      .sort(),
    outside: [...outside].sort(),
  };
}
const common = reachable(["generator/design.ts"]);
/** 画面の実装：部品と UI の描画・見本、Web と Viewer の処理。 */
const screen =
  /\/(?:Web|Samples)\/|\/src\/(?:renderers\/web|viewer)\/|\.tsx$|\.css$/;
test("共通の入口からは、型の参照を含めて、画面の実装・見本・CSS・Viewer へたどれない", () => {
  assert.deepEqual(
    common.files.filter((f) => screen.test(f)),
    [],
  );
  assert.deepEqual(
    common.outside.filter((x) => !x.startsWith("node:")),
    [],
  );
  assert.equal(
    common.files.filter((f) => f.endsWith("/definition.ts")).length,
    definitions.length,
  );
  assert.equal(definitions.length, product.parts.length);
  // 公開入力の型だけは、共通の生成物（型と公開契約）を読む。
  assert.deepEqual(
    reachable(["contracts/appearance.ts"])
      .files.map((f) => f.replace(/^.*\//, ""))
      .sort(),
    ["appearance.ts", "appearance.ts"],
  );
});
test("共通の定義は、選択子・CSS の変数・CSS の性質・React の型を値として持たない", () => {
  for (const f of common.files.filter((f) =>
    /\/src\/(?:contracts|resolver|generator)\/|\/definition\.ts$|\/(?:roles|policy|uses|formats)\.ts$/.test(
      f,
    ),
  )) {
    const { program } = treeOf(f, text(resolvePath(repository, f))),
      // 自身で付けた名前（公開入力の window を受け取る引数など）は、画面の機能の参照ではない。
      own = new Set<string>();
    (function gather(n, bound = false) {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) {
        for (const x of n) gather(x, bound);
        return;
      }
      if (bound && n.type === "Identifier") own.add(n.name);
      for (const k in n)
        if (k !== "start" && k !== "end")
          gather(
            n[k],
            (n.type === "ObjectPattern" && k === "properties") ||
              (bound && n.type === "Property" && k === "value") ||
              (n.type === "VariableDeclarator" && k === "id"),
          );
    })(program);
    (function walk(n) {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(walk);
      const s =
        n.type === "Literal" && typeof n.value === "string"
          ? n.value
          : n.type === "TemplateElement"
            ? n.value.cooked
            : undefined;
      if (s !== undefined && !/[ぁ-んァ-ヶ一-龠]/.test(s))
        assert.doesNotMatch(
          s,
          /var\(--|^--|\[data-|::|:is\(|:not\(|color-mix|:(?:hover|active|focus|disabled|checked|not|has)\b|^\.[a-z][\w-]+(?:[ >:.[].*)?$/,
          `${f} ${s}`,
        );
      if (n.type === "Identifier")
        assert(
          ![
            "document",
            "window",
            "cssProperty",
            "ReactNode",
            "CSSProperties",
            "getComputedStyle",
          ].includes(n.name) || own.has(n.name),
          `${f} ${n.name}`,
        );
      // 項目の名前（公開入力 window など）は、画面の機能の参照ではない。
      for (const k in n)
        if (
          k !== "start" &&
          k !== "end" &&
          !(!n.computed && n.type === "Property" && !n.shorthand && k === "key")
        )
          walk(n[k]);
    })(program);
  }
});
test("画面の実装・見本・CSS・外部の部品を読めなくしても、構造・値・公開契約・参照の記録が同じになる", () => {
  const file = join(context.work, "common-only.ts"),
    at = (f) => JSON.stringify(pathToFileURL(join(builder, "src", f)).href);
  writeFileSync(
    file,
    `import {registerHooks} from 'node:module'
import {createHash} from 'node:crypto'
registerHooks({load(url,context,next){if(/\\/(?:Web|Samples)\\/|\\/src\\/(?:renderers\\/web|viewer)\\/|\\.tsx$|\\.css$|node_modules/.test(url))throw Error('共通の計算が画面の実装を読んだ '+url);return next(url,context)}})
const {prepare}=await import(${at("registry/context.ts")}),{register}=await import(${at("registry/hooks.ts")})
register(prepare(${JSON.stringify(definitionsRoot)},'UI-000021',${JSON.stringify(join(context.work, "common-only"))}).modules)
const {resolve,generate,logical,describe}=await import(${at("generator/design.ts")})
const r=resolve(),h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),g=generate(logical,r)
console.log(JSON.stringify([logical.nodes.size,describe(r,'Container','Panel',{brand:'crdd',theme:'cosmos'},{narrow:true}),...[g.list,g.contract,g.text,r.entries,r.semantic].map(h)]))`,
  );
  try {
    const run = (args) =>
        JSON.parse(
          execFileSync(process.execPath, args, {
            encoding: "utf8",
            maxBuffer: 1 << 28,
          }),
        ),
      [size, panel, ...hashes] = run([file]);
    const made = generate(logical, r),
      h = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex"),
      here = JSON.parse(
        JSON.stringify(
          describe(
            r,
            "Container",
            "Panel",
            { brand: "crdd", theme: "cosmos" },
            { narrow: true },
          ),
        ),
      );
    assert.equal(size, logical.nodes.size);
    assert.deepEqual(panel, here);
    assert.deepEqual(
      hashes,
      [made.list, made.contract, made.text, r.entries, r.semantic].map(h),
    );
    // 問い合わせには、値に加えて、定義書の設計の本文が付く。
    const { document, ...asked } = run([
      entry,
      "describe",
      "--ui",
      "UI-000021",
      "--root",
      repository,
      "Container.Panel",
      "crdd/cosmos",
      "narrow",
    ]);
    assert.deepEqual(asked, here);
    assert.match(document.概要と責務, /^見出し・本文・下部の領域を持つ/);
    assert.ok(document.履歴);
  } finally {
    rmSync(file, { force: true });
  }
});
test("Container の領域の並び・省略・境界と、Panel の見出しの面の参照を、画面の実装を読まずに取り出せる", () => {
  const panel = describe(r, "Container", "Panel", standard);
  // 並びと、中身がないときの省略は、構成が持つ。境界は隣の領域と同じ条件で消える。
  const regions = definitions
    .find((d) => d.owner === "Container")
    .composition.group.find((x) => !x.id)
    .children.map((x) => [x.part, x.when?.of.path]);
  assert.deepEqual(regions, [
    ["Header", "header"],
    ["HeaderDivider", "header"],
    ["Content", undefined],
    ["FooterDivider", "footer"],
    ["Footer", "footer"],
  ]);
  for (const [part] of regions) assert(panel.uses[part], part);
  assert.throws(
    () =>
      build(
        definitions.map((d) =>
          d.owner !== "AccordionItem"
            ? d
            : { ...d, layout: [{ part: "Body", at: "Region.Missing" }] },
        ),
      ),
    /領域の部位がない AccordionItem\.Primary:Region\.Missing/,
  );
  const at = (k) => panel.attributes.find((a) => a.path === k);
  assert.deepEqual(
    at("Header.Background.Fill").route,
    [
      "Container.Panel.Header.Background.Fill",
      "Container.Base.Header.Background.Fill",
      "Frame.Primary.Background.Fill",
    ].map((x) => C + x),
  );
  // Container 自身が Frame から受け継いだ面と、見出しの Frame の面は別の Token。
  assert.notDeepEqual(
    at("Background.Fill").route,
    at("Header.Background.Fill").route,
  );
  assert.deepEqual(at("Content.Container.HeightMode").value, "Fill");
  assert.equal(
    new Set(panel.attributes.map((a) => a.id)).size,
    panel.attributes.length,
  );
});
test("全件の値が、標準の条件では解決済みの一覧と、狭い幅では条件の値と一致する", () => {
  for (const theme of Object.keys(r.semantic.crdd)) {
    const usage = r.semantic.crdd[theme].usage,
      own = r.differences.crdd[theme];
    for (const e of r.entries) {
      assert.deepEqual(
        valueAt(r, e.key, { brand: "crdd", theme }).$value,
        usage[e.key].$value,
        `${theme} ${e.key}`,
      );
      const narrow = valueAt(
          r,
          e.key,
          { brand: "crdd", theme },
          { narrow: true },
        ),
        source = r.conditions.narrow[e.recipe];
      if (!e.alias && source && !own[e.key])
        assert.deepEqual(narrow.$value, source.$value, `${theme} ${e.key}`);
    }
  }
  assert(Object.keys(r.conditions.narrow).length > 5);
  for (const n of logical.nodes.values())
    for (const s of n.slots.values())
      for (const state of Object.keys(s.cells)) {
        const id = [
            "Semantic",
            n.kind,
            n.owner,
            n.variant,
            s.path,
            ...(state ? [state] : []),
          ].join("."),
          route = routeOf(r, id, standard);
        assert.equal(new Set(route).size, route.length, `循環 ${id}`);
      }
});
test("使う場所の指定は、その場所だけの値を変え、外すとテーマ・条件の値へ戻る", () => {
  const at = (given, k, condition?) =>
    describe(
      r,
      "Container",
      "Panel",
      standard,
      condition,
      given,
    ).attributes.find((a) => a.path === k);
  const given = {
    Header: {
      Container: { PaddingInline: "L5", PaddingInlineEnd: 0, Wrap: false },
    },
  };
  assert.deepEqual(
    at(given, "Header.Container.PaddingInlineStart").value,
    valueAt(r, "Semantic.Base.Spacing.L5.Size", standard).$value,
    "辺が軸に追従する",
  );
  assert.deepEqual(
    at(given, "Header.Container.PaddingInlineEnd").value,
    { value: 0, unit: "px" },
    "辺の指定が軸に優先する",
  );
  assert.equal(at(given, "Header.Container.Wrap").value, false);
  for (const k of [
    "Content.Container.PaddingInline",
    "Footer.Container.PaddingInline",
    "Footer.Container.Wrap",
  ])
    assert.deepEqual(at(given, k), at(undefined, k), k);
  for (const condition of [
    {},
    { narrow: true },
    { narrow: true, coarse: true },
  ])
    assert.deepEqual(
      at(
        { Header: { Container: { PaddingInline: undefined } } },
        "Header.Container.PaddingInline",
        condition,
      ),
      at(undefined, "Header.Container.PaddingInline", condition),
    );
  assert.throws(
    () =>
      at({ Header: { Container: { Gap: "12px" } } }, "Header.Container.Gap"),
    /Gap/,
  );
});
test("属性を一つ足すと、使うすべての部位の公開契約と値へ、画面の接続なしで加わる", () => {
  const shape = build(
    definitions.map((d) =>
      d.owner !== "Divider"
        ? d
        : {
            ...d,
            attributes: [
              ...d.attributes,
              { ...attr("Line", "Opacity", "Value.0.4"), variant: d.variants },
            ],
          },
    ),
  );
  const slots = [...shape.nodes].flatMap(([ref, n]) =>
    [...n.slots.keys()]
      .filter((p) => p.endsWith("Line.Opacity"))
      .map((p) => `${ref}.${p}`),
  );
  assert(
    slots.includes("Container.Panel.HeaderDivider.Line.Opacity") &&
      slots.includes("Divider.Horizontal.Line.Opacity") &&
      slots.length > 20,
  );
  const made = generate(shape, { ...r, ...project(shape) });
  for (const x of slots) {
    const [owner, variant] = x.split(".");
    assert(
      made.list[`Semantic.${shape.nodes.get(`${owner}.${variant}`).kind}.${x}`],
      `公開属性の一覧にない ${x}`,
    );
  }
  assert("Line.Opacity" in made.contract.published.Divider.Horizontal.a);
  assert.equal(
    project(shape).entries.find(
      (e) => e.key === `${C}Divider.Horizontal.Line.Opacity`,
    ).recipe,
    "Value.0.4",
  );
  const said = [];
  assert.equal(
    evaluator(made.contract, (m) => said.push(m)).evaluate(
      "Divider",
      "Horizontal",
      { Line: { Opacity: 0 } },
      "crdd/default",
    ).chosen["Line.Opacity"],
    0,
  );
  assert.deepEqual(said, []);
});
test("入れ子の指定は、書いた属性とその追従だけを指定として返し、ほかは指定がないときと同じになる", () => {
  for (const [owner, variant, given, expected] of [
    [
      "DiffViewer",
      "Primary",
      { Panel: { Header: { Container: { Gap: "L5" } } } },
      /^Panel\.Header\.Container\.(?:Gap|ColumnGap|RowGap)$/,
    ],
    [
      "AccordionItem",
      "Primary",
      { Region: { Header: { Container: { Gap: "L5" } } } },
      /^Region\.Header\.Container\.(?:Gap|ColumnGap|RowGap)$/,
    ],
    [
      "DiffViewer",
      "Primary",
      { File: { Region: { Header: { Container: { PaddingInline: 0 } } } } },
      /^File\.Region\.Header\.Container\.PaddingInline(?:Start|End)?$/,
    ],
  ] as [string, string, object, RegExp][]) {
    const plain = describe(r, owner, variant, standard).attributes,
      next = describe(r, owner, variant, standard, {}, given).attributes,
      hit = next.filter((a) => a.given);
    assert(hit.length > 0, owner);
    for (const a of hit) assert.match(a.path, expected);
    for (const [i, a] of next.entries())
      if (!a.given) assert.deepEqual(a, plain[i]);
  }
  // 標準と同じ Token を明示しても、指定として扱う。
  const same = `${C}Container.Panel.Header.Container.Gap`;
  assert(
    describe(
      r,
      "Container",
      "Panel",
      standard,
      {},
      { Header: { Container: { Gap: same } } },
    ).attributes.find((a) => a.path === "Header.Container.Gap").given,
  );
});
test("None と 0 は値の形で返り、未知のテーマ・条件は理由を示して拒む", () => {
  const at = (given, k) =>
    describe(r, "Container", "Card", standard, {}, given).attributes.find(
      (a) => a.path === k,
    ).value;
  assert.deepEqual(
    at(
      { Header: { Container: { PaddingInline: "None" } } },
      "Header.Container.PaddingInline",
    ),
    { value: 0, unit: "px" },
  );
  assert.deepEqual(
    at(
      { Header: { Container: { MaxHeight: "None" } } },
      "Header.Container.MaxHeight",
    ),
    { value: 0, unit: "none" },
  );
  assert.equal(
    at({ Header: { Background: { Fill: "None" } } }, "Header.Background.Fill")
      .length,
    0,
  );
  assert.throws(
    () => describe(r, "Container", "Card", { brand: "crdd", theme: "cosmo" }),
    /ブランド・テーマがない crdd\/cosmo/,
  );
  const cli = spawnSync(
    process.execPath,
    [
      entry,
      "describe",
      "--ui",
      "UI-000021",
      "--root",
      repository,
      "Container.Card",
      "crdd/default",
      "narow",
    ],
    { encoding: "utf8" },
  );
  assert.notEqual(cli.status, 0);
  assert.match(cli.stderr, /条件は narrow・coarse だけを受ける narow/);
});
test("公開入力の検証は、画面のない場所でも誤りを知らせ、使わない", () => {
  const said = [],
    { evaluate } = evaluator(generate(logical, r).contract, (m) =>
      said.push(m),
    );
  assert.deepEqual(
    evaluate(
      "Tabs",
      "Primary",
      { List: { Gap: "12px", Wrap: false } },
      "crdd/default",
    ).chosen,
    { "List.Wrap": false },
  );
  assert.equal(said.length, 1);
  assert.match(said[0], /Tabs \/ Primary .*List\.Gap/);
});
test("参照・状態・相対値・式を、すべてのテーマで解決した値と一緒に残す", () => {
  const entry = (k) => {
    const x = r.entries.find((e) => e.key === C + k);
    assert(x, k);
    return x;
  };
  const height = entry("Button.Primary.Container.Height");
  assert.equal(height.alias, "Semantic.Base.Interactive.Control.Height");
  assert.match(
    r.near(`${C}Badge.Filled.Text.FontSize`),
    /^Semantic\.Components\.Text\.BodySmall\./,
  );
  const hover = r.entries.find(
    (e) =>
      e.owner === "ListItem" && e.state === "Hover" && e.property === "Fill",
  );
  assert.match(hover.key, /\.Hover$/);
  const relative = r.entries.filter((e) => /^Value\.\d+(%|lh)$/.test(e.recipe));
  assert(relative.length);
  for (const [theme, m] of entriesOf(r.semantic.crdd)) {
    assert.deepEqual(m.usage[height.key].$value, { value: 36, unit: "px" });
    // 状態は、標準とは別の Token として値を持つ。
    const plain = hover.key.replace(/Hover$/, "Default");
    assert(m.usage[hover.key], theme);
    assert(m.usage[plain], `${theme} ${plain}`);
    for (const e of relative) {
      const v = m.usage[e.key].$value;
      if (!r.differences.crdd[theme]?.[e.key])
        assert.equal(`Value.${v.value}${v.unit}`, e.recipe, e.key);
    }
    // 式で決まる色は、解決した値とは別に、式と材料を残す。
    const formulas = entriesOf(m.formulas).filter(([k]) => m.usage[k]);
    assert(formulas.filter(([k]) => m.links[k].length).length > 10, theme);
    for (const [k, f] of formulas) {
      assert.equal(flat(m.usage[k].$value).colorSpace, "srgb", k);
      const refs = [f.mix[0], f.mix[2]].flatMap((x) =>
        x && typeof x === "object" && "ref" in x ? [x.ref] : [],
      );
      for (const x of refs) assert(m.links[k].includes(x), `${k} ${x}`);
    }
  }
});
