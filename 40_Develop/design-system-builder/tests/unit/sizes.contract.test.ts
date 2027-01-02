/**
 * @packageDocumentation
 * @responsibility 共通の属性を、extends に書いた相手からだけ受け継ぎ、部品・属性の名前で判断しないことを確かめる。
 * @trace ERB-UT-047
 * @level UT
 * @scope 共通の属性の継承の経路
 * @boundary N/A: 純粋な計算。架空の定義は専用の一時領域へ書く
 */
import { evaluator } from "../../src/contracts/evaluate.ts";
import { must } from "../../src/contracts/must.ts";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { solid } from "../../src/contracts/token-types.ts";
import type {
  Definition,
  Inheritance,
  Slot,
} from "../../src/contracts/attributes.ts";
import type { Roles } from "../../src/contracts/roles.ts";
import { compose } from "../../src/build/product.ts";
import { area, clean } from "../support/area.ts";
import { minimal, writeDefinitions } from "../support/minimal.ts";
const root = area("sizes");
writeDefinitions(root, minimal());
const { context } = await compose(
  join(root, "04_UI/Definitions"),
  "UI-000901",
  join(root, "work"),
);
const { attr, structure } = await import("../../src/contracts/attributes.ts"),
  { roles } = (await import(
    pathToFileURL(must(context.modules["@product/roles"])).href
  )) as { roles: Roles };
after(clean);
type Extra = Partial<Omit<Definition, "owner">>;
const part = (owner: string, extra: Extra = {}): Definition => ({
  kind: "Components",
  owner,
  composition: { value: "x" },
  variants: ["Primary"],
  attributes: [],
  ...extra,
});
/** 変換した後の形。Variant は、属性ごとに持つ。 */
const on = (
    variant: string | readonly string[],
    ...given: Parameters<typeof attr>
  ) => ({ ...attr(...given), variant }),
  width = (value: string, variant = "Primary") =>
    on(variant, "Container", "Width", value);
/** 共通の属性の持ち主。Core は、そのままでも置け、ほかの部品も受け継ぐ。 */
const slab = part("Slab", {
  variants: ["Bare", "Core"],
  attributes: [
    width("Value.100%", "Core"),
    on("Core", "Container", "Height", "Value.100%"),
    on("Bare", "Background", "Fill", solid("Base.Ground.Sheet.Color")),
    on("Bare", "Container", "PaddingInline", "Value.9px"),
  ],
  inherits: [
    { variant: "Bare", from: "Slab", fromVariant: "Core", reason: "試験" },
  ],
});
const from = (
  owner: string,
  fromVariant: string,
  more: Partial<Inheritance> = {},
): Inheritance => ({
  variant: "Primary",
  from: owner,
  fromVariant,
  reason: "試験",
  ...more,
});
const make = (list: readonly Definition[]) =>
  structure(list, new Map(list.map((d) => [d.owner, "Components"])), roles);
const slot = (
  s: ReturnType<typeof make>,
  ref: string,
  path: string,
): Slot | undefined => must(s.nodes.get(ref)).slots.get(path);
const keys = (s: ReturnType<typeof make>, ref: string) =>
  [...must(s.nodes.get(ref)).slots.keys()].sort();
test("extends を書いた相手の属性だけを受け継ぎ、置いて使う Variant の面や余白は届かない", () => {
  const s = make([slab, part("Chip", { inherits: [from("Slab", "Core")] })]);
  assert.deepEqual(keys(s, "Chip.Primary"), [
    "Container.Height",
    "Container.Width",
  ]);
  assert.equal(
    slot(s, "Chip.Primary", "Container.Width")?.from,
    "Semantic.Components.Slab.Core.Container.Width",
  );
  assert.equal(slot(s, "Slab.Core", "Container.Width")?.origin, "own");
});
test("extends を書かない部品には、共通の属性を配らない", () => {
  assert.deepEqual(keys(make([slab, part("Chip")]), "Chip.Primary"), []);
});
test("自身の値は受け継いだ値より優先し、部分継承は書いた属性だけを受け継ぐ", () => {
  const s = make([
      slab,
      part("Chip", {
        attributes: [width("Value.50%")],
        inherits: [from("Slab", "Core")],
      }),
      part("Cut", {
        inherits: [from("Slab", "Core", { parts: ["Container.Height"] })],
      }),
    ]),
    one = must(slot(s, "Chip.Primary", "Container.Width"));
  assert.equal(one.recipe[""], "Value.50%");
  assert.equal(one.cells[""]?.source, "Value.50%");
  assert.deepEqual(keys(s, "Cut.Primary"), ["Container.Height"]);
});
test("持ち主に足した属性は、名前の一覧を直さなくても、直接・間接の派生先へ届く", () => {
  const list = (more: Definition["attributes"]) => [
      { ...slab, attributes: [...slab.attributes, ...more] },
      part("Chip", { inherits: [from("Slab", "Core")] }),
      part("Token", { inherits: [from("Chip", "Primary")] }),
      part("Cut", {
        inherits: [from("Slab", "Core", { parts: ["Container.Height"] })],
      }),
    ],
    added = on("Core", "Plane", "Opacity", "Value.0.5"),
    s = make(list([added]));
  assert.equal(keys(make(list([])), "Token.Primary").length, 2);
  for (const ref of ["Chip.Primary", "Token.Primary"])
    assert.equal(slot(s, ref, "Plane.Opacity")?.recipe[""], "Value.0.5", ref);
  assert.equal(slot(s, "Cut.Primary", "Plane.Opacity"), undefined);
});
test("受け継いだ値を上書きした部品から、さらに受け継いだ先は、上書きした相手を自分の継承元と取り違えない", () => {
  const s = make([
    slab,
    part("Chip", {
      attributes: [width("Value.50%")],
      inherits: [from("Slab", "Core")],
    }),
    part("Token", { inherits: [from("Chip", "Primary")] }),
  ]);
  assert.match(
    slot(s, "Chip.Primary", "Container.Width")?.over ?? "",
    /Slab\.Core/,
  );
  assert.equal(slot(s, "Token.Primary", "Container.Width")?.over, undefined);
});
test("中間の継承元を飛ばして、持ち主へ直結しない", () => {
  const s = make([
    slab,
    part("Chip", {
      attributes: [width("Value.50%")],
      inherits: [from("Slab", "Core")],
    }),
    part("Token", { inherits: [from("Chip", "Primary")] }),
  ]);
  for (const p of ["Container.Width", "Container.Height"])
    assert.match(
      must(slot(s, "Token.Primary", p)).from,
      /^Semantic\.Components\.Chip\.Primary\./,
    );
});
test("根を共有する部位と同じ属性を、別の相手からも受け継ぐと止まる", () => {
  const card = (inherits: readonly Inheritance[]) =>
    make([
      slab,
      part("Chip", { inherits: [from("Slab", "Core")] }),
      part("Card", {
        uses: [{ part: "Body", of: "Chip.Primary", root: true }],
        inherits,
      }),
    ]);
  assert.throws(
    () => card([from("Slab", "Core")]),
    /別の相手から受け継いでいる/,
  );
  // 置いた部品から受け継げば、公開する経路は一つだけになる。
  assert.deepEqual(keys(card([from("Chip", "Primary")]), "Card.Primary"), [
    "Container.Height",
    "Container.Width",
  ]);
});
test("文字の部位が複数あっても、書いた利用先だけに結ぶ", () => {
  const letter = part("Script", {
    variants: ["Note", "Loud"],
    attributes: [
      on(
        ["Note", "Loud"],
        "Glyphs",
        "FontSize",
        "Base.Lettering.Note.FontSize",
      ),
    ],
  });
  const s = make([
      slab,
      letter,
      part("Card", {
        uses: [
          { part: "Title", of: "Script.Loud" },
          { part: "Aside", of: "Script.Note" },
        ],
        attributes: [attr("Bare", "Fill", solid("Base.Ground.Ink.Color"))],
      }),
    ]),
    keys = [...must(s.nodes.get("Card.Primary")).slots.keys()];
  assert.match(
    must(slot(s, "Card.Primary", "Title.Glyphs.FontSize")).from,
    /Script\.Loud/,
  );
  assert.match(
    must(slot(s, "Card.Primary", "Aside.Glyphs.FontSize")).from,
    /Script\.Note/,
  );
  assert.deepEqual(
    keys.filter((k) => k.startsWith("Bare.")),
    ["Bare.Fill"],
  );
});
test("部位の一部だけを受け継ぐと、残りの属性は公開しない", () => {
  const list = [
      slab,
      part("Chip", {
        attributes: [on("Primary", "Label", "Gap", "Value.1px")],
        inherits: [from("Slab", "Core")],
      }),
      part("Box", { uses: [{ part: "Head", of: "Chip.Primary" }] }),
      part("Half", {
        inherits: [from("Box", "Primary", { parts: ["Head.Label"] })],
      }),
    ],
    node = must(make(list).nodes.get("Half.Primary"));
  assert.deepEqual([...node.slots.keys()], ["Head.Label.Gap"]);
  assert.deepEqual([...must(node.omits.get("Head"))].sort(), [
    "Container.Height",
    "Container.Width",
  ]);
});
test("範囲を相手の Variant で書くと、相手へ後から足した属性も含み、相手が持たない属性は含まない", () => {
  const list = (more: Definition["attributes"]) => [
      { ...slab, attributes: [...slab.attributes, ...more] },
      part("Chip", {
        attributes: [on("Primary", "Label", "Gap", "Value.1px")],
        inherits: [from("Slab", "Core")],
      }),
      part("Cut", {
        inherits: [from("Chip", "Primary", { parts: ["@Slab.Core"] })],
      }),
    ],
    cut = (more: Definition["attributes"] = []) =>
      keys(make(list(more)), "Cut.Primary");
  assert.deepEqual(cut(), ["Container.Height", "Container.Width"]);
  assert.deepEqual(cut([on("Core", "Plane", "Opacity", "Value.0.5")]), [
    "Container.Height",
    "Container.Width",
    "Plane.Opacity",
  ]);
  assert.throws(
    () =>
      make([
        slab,
        part("Cut", {
          inherits: [from("Slab", "Core", { parts: ["@Slab.Nowhere"] })],
        }),
      ]),
    /Slab\.Nowhere/,
  );
});
test("値の持ち主と、部位の利用先の持ち主が別の Variant でも、値を持つ所で止まり、互いをたどり続けない", () => {
  const near = "Semantic.Components.Box.Inner.Mark.Width",
    { carrier, keyword } = evaluator({
      shared: {},
      steps: {},
      published: {
        Leaf: { Primary: { a: { Width: { t: "dimension", k: "leaf" } } } },
        Box: {
          // 部位の利用先は Outer が決め、値は Inner が持つ。
          Outer: {
            a: {},
            u: { Mark: ["Leaf.Primary"] },
            m: { "Mark.Width": { n: near } },
          },
          Inner: {
            a: {},
            u: { Mark: ["Leaf.Primary", "Box.Outer"] },
            m: { "Mark.Width": { k: "held" } },
          },
        },
      },
    });
  for (const variant of ["Outer", "Inner"]) {
    const id = `Semantic.Components.Box.${variant}.Mark.Width`;
    assert.equal(carrier(id), near, variant);
    assert.equal(keyword(id), "held", variant);
  }
});
