/**
 * @packageDocumentation
 * @responsibility 継承元も単独で置け、値を出す場所が、継承元かどうかの印ではなく、属性ごとの値の決まり方だけで決まることを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 継承した属性の出力と、継承元・派生先の描画の接続
 * @boundary N/A: 純粋な計算。架空の定義は専用の一時領域へ書く
 */
import { must } from "../../src/contracts/must.ts";
import { solid } from "../../src/contracts/token-types.ts";
import { assignedOf, bind, choose } from "../../src/contracts/composition.ts";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";
import type {
  Attribute,
  Definition,
  Inheritance,
  Use,
} from "../../src/contracts/attributes.ts";
import type { Roles } from "../../src/contracts/roles.ts";
import type { Connection } from "../../src/renderers/web/connect.ts";
import { compose } from "../../src/build/product.ts";
import { area, clean } from "../support/area.ts";
import { minimal, writeDefinitions } from "../support/minimal.ts";
const root = area("output");
writeDefinitions(root, minimal());
const { context } = await compose(
  join(root, "04_UI/Definitions"),
  "UI-000901",
  join(root, "work"),
);
const { attr, project, structure } = await import(
    "../../src/contracts/attributes.ts"
  ),
  { connect } = await import("../../src/renderers/web/connect.ts"),
  { bindings } = await import("../../src/renderers/web/stylesheet.ts"),
  { roles } = (await import(
    pathToFileURL(must(context.modules["@product/roles"])).href
  )) as { roles: Roles };
after(clean);
type Styles = Record<
  string,
  {
    from?: string;
    own?: [string, Attribute["source"]][];
    uses?: readonly Omit<Use, "variant">[];
  }
>;
/** Variant ごとに、継承元（同じ部品なら Variant の名前だけ）と、受け継いだ属性の初期値・自身の属性を書く。 */
const part = (owner: string, styles: Styles): Definition => ({
  kind: "Components",
  owner,
  composition: { value: "x" },
  variants: Object.keys(styles),
  attributes: Object.entries(styles).flatMap(([variant, s]) =>
    (s.own ?? []).map(([path, value]) => {
      const at = path.lastIndexOf("."),
        property = path.slice(at + 1) as Parameters<typeof attr>[1];
      return { ...attr(path.slice(0, at), property, value), variant };
    }),
  ),
  uses: Object.entries(styles).flatMap(([variant, s]) =>
    (s.uses ?? []).map((u) => ({ ...u, variant })),
  ),
  inherits: Object.entries(styles).flatMap(
    ([variant, { from }]): Inheritance[] => {
      if (!from) return [];
      const [a, b] = from.split(".") as [string, string?];
      return [
        {
          variant,
          from: b ? a : owner,
          fromVariant: b ?? a,
          reason: "試験",
        },
      ];
    },
  ),
});
const make = (list: readonly Definition[]) =>
  structure(list, new Map(list.map((d) => [d.owner, "Components"])), roles);
/** 通常の描画先。どの Variant も、自分の根を持つ。 */
const wired = (d: Definition): Connection => ({
  owner: d.owner,
  roots: Object.fromEntries(
    must(d.variants).map((v) => [v, `.${d.owner}-${v}`.toLowerCase()]),
  ),
  // 受け継いだ属性だけを変える部品は、継承元と同じ場所へ自身で描く。
  parts: Object.fromEntries(d.attributes.map((a) => [a.part, "@root"])),
});
const id = (path: string) => `Semantic.Components.${path}`;
const held = (list: readonly Definition[], changed: string[] = []) => {
  const p = project(make(list), new Set(changed.map(id)));
  return {
    keys: p.entries.map((e) => e.key.replace(id(""), "")).sort(),
    near: (path: string) => p.near(id(path)).replace(id(""), ""),
  };
};
const css = (list: readonly Definition[]) => {
  const s = make(list);
  return bindings(connect(s, list.map(wired)), project(s).near);
};
const radius = (value: string): [string, string] => ["Container.Radius", value],
  gap = (value: string): [string, string] => ["Container.Gap", value];
test("継承元の Variant は、派生が増えても、自身の描画の接続と値を保つ", () => {
  const before = part("NoteBox", {
      Primary: { own: [radius("Value.3px")] },
      Other: { from: "Primary" },
    }),
    more = part("NoteBox", {
      Primary: { own: [radius("Value.3px")] },
      Other: { from: "Primary" },
      Third: { from: "Primary", own: [radius("Value.9px")] },
    });
  const sheet = css([before]),
    rule = (text: string, name: string) =>
      text
        .split("\n")
        .filter((x) => x.includes(`:is(.notebox-${name}){`))
        .join("\n");
  // どちらの根も、Primary が持つ一つの値を読む。継承した側に同じ値の写しは作らない。
  for (const name of ["primary", "other"])
    assert.match(
      rule(sheet, name),
      /var\(--Semantic-Components-NoteBox-Primary-Container-Radius\)/,
    );
  assert.deepEqual(held([before]).keys, ["NoteBox.Primary.Container.Radius"]);
  assert.equal(rule(css([more]), "primary"), rule(sheet, "primary"));
  assert.deepEqual(held([more]).keys, [
    "NoteBox.Primary.Container.Radius",
    "NoteBox.Third.Container.Radius",
  ]);
});
test("描画先のない属性は、継承元に使う Variant でも省略せずに知らせる", () => {
  const d = part("NoteBox", {
      Primary: { own: [radius("Value.3px")] },
      Other: { from: "Primary" },
    }),
    s = make([d]),
    own = wired(d),
    { Primary: _, ...roots } = own.roots;
  assert.throws(
    () => connect(s, [{ owner: "NoteBox", roots: own.roots }]),
    /描画の接続がない NoteBox \/ Primary \/ Container\.Radius/,
  );
  assert.throws(
    () => connect(s, [{ ...own, roots }]),
    /根の接続がない NoteBox \/ Primary/,
  );
});
test("途中で一つの属性だけを変えても、ほかの属性を写さない", () => {
  const list = [
    part("Alpha", {
      Primary: { own: [radius("Value.3px"), gap("Value.4px")] },
    }),
    part("Beta", {
      Primary: {
        from: "Alpha.Primary",
        own: [radius("Value.5px")],
      },
    }),
    part("Gamma", { Primary: { from: "Beta.Primary" } }),
  ];
  const plain = held(list);
  assert.deepEqual(plain.keys, [
    "Alpha.Primary.Container.Gap",
    "Alpha.Primary.Container.Radius",
    "Beta.Primary.Container.Radius",
  ]);
  assert.equal(
    plain.near("Gamma.Primary.Container.Radius"),
    "Beta.Primary.Container.Radius",
  );
  assert.equal(
    plain.near("Gamma.Primary.Container.Gap"),
    "Alpha.Primary.Container.Gap",
  );
  // 一つのテーマだけが派生先の値を変えると、その属性だけが派生先の値を持つ。
  const themed = held(list, ["Gamma.Primary.Container.Gap"]);
  assert.deepEqual(themed.keys, [...plain.keys, "Gamma.Primary.Container.Gap"]);
  assert.equal(
    themed.near("Gamma.Primary.Container.Radius"),
    "Beta.Primary.Container.Radius",
  );
});
test("値が同じでも、独立に決めた値は一つにまとめない", () => {
  const list = [
    part("Alpha", { Primary: { own: [radius("Value.3px")] } }),
    part("Beta", { Primary: { own: [radius("Value.3px")] } }),
    part("Gamma", { Primary: { from: "Alpha.Primary" } }),
    part("Delta", {
      Primary: {
        from: "Beta.Primary",
        own: [radius("Value.3px")],
      },
    }),
  ];
  const { keys, near } = held(list, ["Alpha.Primary.Container.Radius"]);
  assert.deepEqual(keys, [
    "Alpha.Primary.Container.Radius",
    "Beta.Primary.Container.Radius",
    "Delta.Primary.Container.Radius",
  ]);
  assert.equal(
    near("Gamma.Primary.Container.Radius"),
    "Alpha.Primary.Container.Radius",
  );
});
test("継承元へ属性を足すだけで、派生先の公開属性にも加わる", () => {
  const build = (...own: [string, string][]) => [
      part("Alpha", { Primary: { own } }),
      part("Beta", { Primary: { from: "Alpha.Primary" } }),
    ],
    paths = (list: readonly Definition[]) => [
      ...must(make(list).nodes.get("Beta.Primary")).slots.keys(),
    ];
  assert.deepEqual(paths(build(radius("Value.3px"))), ["Container.Radius"]);
  const list = build(radius("Value.3px"), gap("Value.4px"));
  assert.deepEqual(paths(list), ["Container.Radius", "Container.Gap"]);
  assert.deepEqual(held(list, ["Beta.Primary.Container.Gap"]).keys, [
    "Alpha.Primary.Container.Gap",
    "Alpha.Primary.Container.Radius",
    "Beta.Primary.Container.Gap",
  ]);
});
/** 初期値の規則を確かめる、状態のある面を持つ部品と、それを置く部品。 */
const fill = (color: string) => solid(`Base.Ground.${color}.Color`),
  face = part("Face", {
    Primary: {
      own: [
        radius("Value.3px"),
        [
          "Background.Fill",
          { Default: fill("Page"), Hover: fill("Sheet"), Pressed: "@Hover" },
        ],
      ],
    },
  }),
  slotOf = (list: readonly Definition[], ref: string, path: string) =>
    must(must(make(list).nodes.get(ref)).slots.get(path)),
  refuses = (list: readonly Definition[], message: RegExp) =>
    assert.throws(() => make(list), message);
test("受け継いだ属性と同じ状態に書いた値は初期値になり、書いていない状態は継承元と追従を保つ", () => {
  const list = [
      face,
      part("Heir", {
        Primary: {
          from: "Face.Primary",
          own: [["Background.Fill", { Hover: fill("Ink") }]],
        },
      }),
    ],
    s = slotOf(list, "Heir.Primary", "Background.Fill");
  assert.equal(s.initial, true);
  assert.equal(must(s.cells.Hover).source, fill("Ink"));
  assert.equal(
    must(s.cells.Default).alias,
    id("Face.Primary.Background.Fill.Default"),
  );
  // 継承元の Pressed は Hover を追う。Hover だけを変えると、この場所の Hover を追う。
  assert.equal(
    must(s.cells.Pressed).alias,
    id("Heir.Primary.Background.Fill.Hover"),
  );
  assert.deepEqual(
    Object.keys(s.cells),
    Object.keys(slotOf(list, "Face.Primary", "Background.Fill").cells),
  );
});
test("受け継いだ属性にない状態を書くと定義し直しになり、受け継いだ状態の書き忘れを知らせる", () => {
  const heir = (source: Attribute["source"]) => [
    face,
    part("Heir", {
      Primary: { from: "Face.Primary", own: [["Background.Fill", source]] },
    }),
  ];
  const all = {
    Default: fill("Page"),
    Hover: fill("Page"),
    Pressed: fill("Page"),
    Selected: fill("Ink"),
  };
  const s = slotOf(heir(all), "Heir.Primary", "Background.Fill");
  assert.equal(s.initial, undefined);
  assert.equal(must(s.cells.Selected).source, fill("Ink"));
  refuses(
    heir({ Default: fill("Page"), Selected: fill("Ink") }),
    /受け継いだ状態が抜けている .*Background\.Fill：Hover・Pressed/,
  );
  refuses(heir(fill("Ink")), /状態のある属性は状態ごとに書く/);
});
test("置いた部品の初期値は、何段でも配置の名前の経路で書ける", () => {
  const list = [
      face,
      part("Row", {
        Primary: {
          own: [["Lead.Container.Radius", "Value.4px"]],
          uses: [
            { part: "Lead", of: "Face.Primary" },
            { part: "Tail", of: "Face.Primary" },
          ],
        },
      }),
      part("Table", {
        Primary: {
          own: [
            ["Head.Tail.Container.Radius", "Value.5px"],
            ["Head.Lead.Background.Fill", { Hover: fill("Ink") }],
          ],
          uses: [{ part: "Head", of: "Row.Primary" }],
        },
      }),
    ],
    value = (path: string) =>
      slotOf(list, "Table.Primary", `${path}.Container.Radius`).recipe[""];
  // 書いた場所だけが変わり、隣の配置・置いた部品そのものは変わらない。
  assert.equal(value("Head.Lead"), "Value.4px");
  assert.equal(value("Head.Tail"), "Value.5px");
  assert.equal(
    slotOf(list, "Row.Primary", "Tail.Container.Radius").recipe[""],
    "Value.3px",
  );
  assert.equal(
    slotOf(list, "Table.Primary", "Head.Lead.Background.Fill").recipe.Hover,
    fill("Ink"),
  );
  // 自身の属性には数えない。
  assert.deepEqual(
    make(list).definitions.map((d) => d.attributes.length),
    [2, 0, 0],
  );
});
test("名前のない根に置いた部品と、受け継いだ部位の中の初期値も、同じ書き方で変える", () => {
  const row = part("Row", {
      Primary: { uses: [{ part: "Lead", of: "Face.Primary" }] },
    }),
    list = [
      face,
      row,
      part("Whole", {
        Primary: {
          own: [radius("Value.6px")],
          uses: [{ part: "", of: "Face.Primary" }],
        },
      }),
      part("Heir", {
        Primary: {
          from: "Row.Primary",
          own: [["Lead.Container.Radius", "Value.7px"]],
        },
      }),
    ];
  assert.equal(
    slotOf(list, "Whole.Primary", "Container.Radius").recipe[""],
    "Value.6px",
  );
  assert.equal(
    slotOf(list, "Heir.Primary", "Lead.Container.Radius").recipe[""],
    "Value.7px",
  );
});
test("初期値の経路の誤りは、新しい部位を作らずに、配置と経路を示して知らせる", () => {
  const row = (
    path: string,
    source: Attribute["source"],
    more: Partial<Attribute> = {},
  ) => {
    const d = part("Row", {
      Primary: {
        own: [[path, source]],
        uses: [{ part: "Lead", of: "Face.Primary" }],
      },
    });
    return [
      face,
      { ...d, attributes: d.attributes.map((a) => ({ ...a, ...more })) },
    ];
  };
  refuses(
    row("Leed.Container.Radius", "Value.1px"),
    /Row\.Primary\.Leed\.Container\.Radius（Leed という配置がない）/,
  );
  refuses(
    row("Lead.Containr.Radius", "Value.1px"),
    /置いた部品の公開属性がない .*配置 Lead の Face\.Primary に Containr\.Radius がない/,
  );
  refuses(
    row("Lead.Background.Fill", { Selected: fill("Ink") }),
    /属性にない状態 .*Selected/,
  );
  refuses(
    row("Lead.Container.Radius", "Value.1px", { role: "Size" }),
    /用途は、属性を持つ部品が決める/,
  );
  const [a, d] = row("Lead.Container.Radius", "Value.1px");
  refuses(
    [
      must(a),
      {
        ...must(d),
        attributes: [...must(d).attributes, ...must(d).attributes],
      },
    ],
    /同じ初期値を二か所に書いている .*Row\.Primary\.Lead\.Container\.Radius/,
  );
});
test("複数の Variant にまとめて書いた初期値は、先頭の Variant の一つの値を共有する", () => {
  const d = part("Row", {
      Primary: {
        own: [["Lead.Container.Radius", "Value.4px"]],
        uses: [{ part: "Lead", of: "Face.Primary" }],
      },
      Other: { uses: [{ part: "Lead", of: "Face.Primary" }] },
    }),
    list = [
      face,
      {
        ...d,
        attributes: d.attributes.map((a) => ({
          ...a,
          variant: ["Primary", "Other"],
        })),
      },
    ];
  assert.equal(
    must(slotOf(list, "Row.Other", "Lead.Container.Radius").cells[""]).alias,
    id("Row.Primary.Lead.Container.Radius"),
  );
});
test("配置の appearance は、書いてある経路だけを、どの分岐も数えて読む", () => {
  assert.deepEqual(assignedOf(undefined), []);
  assert.deepEqual(
    assignedOf({
      Container: {
        Width: { value: 5, unit: "px" },
        Height: 0,
        Wrap: false,
        Gap: undefined,
        MinWidth: bind("size"),
        MaxWidth: choose(bind("on"), 0, undefined),
      },
      Background: { Fill: { Hover: { kind: "solid", color: "x" } } },
      Motion: { Target: ["Opacity"] },
    }),
    [
      "Container.Width",
      "Container.Height",
      "Container.Wrap",
      "Container.MinWidth",
      "Container.MaxWidth",
      "Background.Fill.Hover",
      "Motion.Target",
    ],
  );
  // 分岐ごとに違う経路を書いたときは、すべてを数える。
  assert.deepEqual(
    assignedOf(
      choose(
        bind("on"),
        { Container: { Width: 0 } },
        { Container: { Height: 0 } },
      ),
    ),
    ["Container.Width", "Container.Height"],
  );
  // 属性まで書いていない値は、手前の経路で返し、置いた部品と照らして知らせる。
  assert.deepEqual(assignedOf(bind("all")), [""]);
  assert.deepEqual(assignedOf({ Container: bind("box") }), ["Container"]);
});
test("配置で決めた経路は、その配置だけを、祖先・継承先・根に開いた先まで公開から外す", () => {
  const lead = (assigned: readonly string[]) => [
      { part: "Lead", of: "Face.Primary", assigned },
      { part: "Tail", of: "Face.Primary" },
    ],
    list = [
      face,
      part("Row", {
        Primary: {
          uses: lead(["Container.Radius", "Background.Fill.Hover"]),
        },
        Plain: { uses: lead([]) },
      }),
      part("Table", {
        Primary: { uses: [{ part: "Head", of: "Row.Primary" }] },
      }),
      part("Heir", { Primary: { from: "Row.Primary" } }),
      part("Whole", {
        Primary: { uses: [{ part: "", of: "Row.Primary" }] },
      }),
    ],
    nodes = make(list).nodes,
    states = (ref: string, path: string) => {
      const x = must(nodes.get(ref)).slots.get(path);
      return x && Object.keys(x.cells);
    };
  for (const [ref, at] of [
    ["Row.Primary", ""],
    ["Table.Primary", "Head."],
    ["Heir.Primary", ""],
    ["Whole.Primary", ""],
  ] as const) {
    assert.equal(states(ref, `${at}Lead.Container.Radius`), undefined, ref);
    // 状態ごとに決めたときは、ほかの状態を残す。
    assert.deepEqual(
      states(ref, `${at}Lead.Background.Fill`),
      ["Default", "Pressed"],
      ref,
    );
    assert.deepEqual(states(ref, `${at}Tail.Container.Radius`), [""], ref);
  }
  assert.deepEqual(states("Row.Plain", "Lead.Container.Radius"), [""]);
  assert.deepEqual(states("Face.Primary", "Container.Radius"), [""]);
  assert.deepEqual(must(nodes.get("Row.Primary")).assigned.get("Lead"), [
    "Container.Radius",
    "Background.Fill.Hover",
  ]);
});
test("初期値と配置の代入の重なり、描かない部位・ない属性・決まらない代入先を知らせる", () => {
  const row = (
    use: Partial<Omit<Use, "variant">>,
    own: [string, Attribute["source"]][] = [],
  ) => [
    face,
    part("Row", {
      Primary: { own, uses: [{ part: "Lead", of: "Face.Primary", ...use }] },
    }),
  ];
  refuses(
    row({ assigned: ["Container.Radius"] }, [
      ["Lead.Container.Radius", "Value.1px"],
    ]),
    /初期値と配置の代入が重なる .*Row\.Primary\.Lead\.Container\.Radius/,
  );
  refuses(
    row({ assigned: ["Background.Fill.Hover"] }, [
      ["Lead.Background.Fill", { Hover: fill("Ink") }],
    ]),
    /初期値と配置の代入が重なる .*Background\.Fill\.Hover/,
  );
  // 違う状態なら重ならない。
  make(
    row({ assigned: ["Background.Fill.Hover"] }, [
      ["Lead.Background.Fill", { Default: fill("Ink") }],
    ]),
  );
  refuses(
    row({
      assigned: ["Container.Radius"],
      omit: [{ parts: ["Container"], reason: "試験" }],
    }),
    /描かない部位へ代入している/,
  );
  refuses(row({ assigned: ["Container.Depth"] }), /公開属性がない/);
  refuses(row({ assigned: ["Background.Fill.Selected"] }), /公開属性がない/);
  refuses(row({ assigned: ["Container"] }), /代入する属性まで書く/);
  refuses(row({ assigned: [""] }), /代入する属性まで書く/);
});
