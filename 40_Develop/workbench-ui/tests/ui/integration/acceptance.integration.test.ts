/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：公開入力（appearance）が受ける値と拒否する値を、属性ごとに固定した表と照らす。期待値は実装から作らない。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の公開属性
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "../../../../design-system-builder/tests/support/official.ts";
const { contract } = await load("generator/appearance").then((m) =>
  m.generate(),
);
const { evaluator } = await load("contracts/evaluate");
const size = (value: unknown, unit: string) => ({ value, unit });
/** 指定した値が採用されたか。知らせと、採用した値を返す。 */
function give(at: string, value: unknown) {
  const [where, path] = at.split("/") as [string, string],
    [owner, variant] = where.split(".") as [string, string],
    names = path.split("."),
    told: string[] = [],
    { evaluate } = evaluator(
      contract,
      (m: string) => told.push(m),
      () => {},
    );
  const input = names.reduceRight<unknown>((v, k) => ({ [k]: v }), value),
    { chosen } = evaluate(owner, variant, input, "crdd/default");
  return { told, chosen, path };
}
const step = "L4",
  spacing = "Semantic.Base.Spacing.L4.Size",
  bad = [
    "50%",
    "30px",
    null,
    [],
    {},
    "",
    size(Number.NaN, "%"),
    size(Number.POSITIVE_INFINITY, "%"),
    size("50", "%"),
    size(50, "vw"),
    "Semantic.Base.Unknown.Size",
    "Semantic.Components.Nothing.Primary.Container.Gap",
  ];
/** 場所 → [許す値, 拒む値]。 */
const table: Record<string, readonly [unknown[], unknown[]]> = {
  // 根の固定寸法だけが px を受ける。
  "Frame.Primary/Container.Width": [
    [
      0,
      size(50, "%"),
      size(2, "lh"),
      size(3, "em"),
      size(20, "dvh"),
      size(30, "px"),
      spacing,
    ],
    ["None", "L2", size(-1, "px"), size(-1, "%"), 1, true],
  ],
  "Frame.Primary/Container.Height": [
    [0, size(30, "px"), size(50, "%")],
    ["None", "L2", size(-1, "px")],
  ],
  "Button.Primary/Border.Width": [
    [0, size(50, "%"), size(1, "lh"), spacing],
    [size(1, "px"), "None", "L2", size(-1, "%")],
  ],
  "ProgressBar.Primary/Track.Height": [
    [0, size(1, "lh")],
    [size(1, "px"), "None", "L2"],
  ],
  ...Object.fromEntries(
    ["MinWidth", "MinHeight", "MaxWidth", "MaxHeight"].map((k) => [
      `Frame.Primary/Container.${k}`,
      [
        [0, "None", size(50, "%"), size(20, "dvh"), spacing],
        [size(10, "px"), "L2", size(-1, "%")],
      ],
    ]),
  ),
  ...Object.fromEntries(
    [
      "Gap",
      "PaddingInline",
      "PaddingBlock",
      "PaddingInlineStart",
      "PaddingInlineEnd",
      "PaddingBlockStart",
      "PaddingBlockEnd",
    ].map((k) => [
      `Frame.Primary/Container.${k}`,
      [
        [0, "None", step, spacing],
        [size(1, "lh"), size(1, "px"), size(50, "%"), "L99"],
      ],
    ]),
  ),
  "Tabs.Primary/List.RowGap": [
    [0, "None", step],
    [size(1, "lh"), "L99"],
  ],
  "BarChart.Primary/Label.ColumnGap": [
    [0, "None", step],
    [size(1, "lh"), size(1, "px")],
  ],
  "Popover.Primary/Edge.MarginInline": [
    [0, "None", step],
    [size(-1, "em"), size(1, "px")],
  ],
  "MarkdownViewer.Primary/Heading.MarginBlock": [
    [0, "None", step],
    [size(-1, "em"), size(1, "px")],
  ],
  ...Object.fromEntries(
    [
      "Frame.Primary/Container.Radius",
      "Button.Primary/FocusRing.Offset",
      "Text.HeadingLarge/Text.FontSize",
      "Container.Panel/Plane.Blur",
    ].map((k) => [
      k,
      [
        [0, spacing],
        [
          "None",
          "L2",
          size(50, "%"),
          size(1, "lh"),
          size(4, "px"),
          size(-1, "em"),
        ],
      ],
    ]),
  ),
  "Container.Panel/Plane.Opacity": [
    [0, 0.5, 1],
    [-0.1, 1.1, "None", "0", size(1, "px")],
  ],
  "Frame.Primary/Container.Position": [
    ["Auto", "Absolute"],
    ["Fixed", "None", 0],
  ],
  "Frame.Primary/Container.Anchor": [
    ["TopLeft", "Center", "BottomRight"],
    ["Middle", "None", 0],
  ],
  ...Object.fromEntries(
    ["X", "Y"].map((k) => [
      `Frame.Primary/Container.${k}`,
      [
        [0, size(-8, "px"), size(-10, "%"), spacing],
        ["None", "L2", 8, "8px"],
      ],
    ]),
  ),
  ...Object.fromEntries(
    ["Left", "Right", "Top", "Bottom"].map((k) => [
      `Frame.Primary/Container.${k}`,
      [
        [0, "None", size(-8, "px"), size(50, "%"), spacing],
        ["Auto", "L2", 8],
      ],
    ]),
  ),
  "Frame.Primary/Container.ZIndex": [
    ["Auto", -1, 0, 2],
    [1.5, "None", "1", size(1, "px")],
  ],
  ...Object.fromEntries(
    ["TranslateX", "TranslateY"].map((k) => [
      `Frame.Primary/Container.${k}`,
      [
        [0, size(-8, "px"), spacing],
        ["None", size(10, "%"), 8],
      ],
    ]),
  ),
  ...Object.fromEntries(
    ["Rotate", "ScaleX", "ScaleY"].map((k) => [
      `Frame.Primary/Container.${k}`,
      [
        [0, -1.5, 45],
        ["None", "45deg", size(1, "px")],
      ],
    ]),
  ),
  "Frame.Primary/Container.TransformOrigin": [
    ["Center", "TopLeft"],
    ["50% 50%", 0],
  ],
  "Text.HeadingLarge/Text.LineHeight": [[0], [1.5, "None"]],
  "Container.Panel/Plane.Shadow": [
    ["None", "Semantic.Base.Structural.Surface.Shadow"],
    [[{ color: "red" }], "0 0 4px red", 0],
  ],
  "Text.HeadingLarge/Text.FontFamily": [
    ["Semantic.Components.Text.BodyLarge.Text.FontFamily"],
    ["Arial", ["Arial"], "None", 0],
  ],
  "Text.HeadingLarge/Text.FontWeight": [
    ["Semantic.Components.Text.BodyLarge.Text.FontWeight"],
    [700, "bold", "None", 0],
  ],
  // 塗りは、塗りの Token・色の Token の一色・塗りなしだけを受ける。
  ...Object.fromEntries(
    ["Frame.Primary/Background.Fill", "Frame.Primary/Border.Fill"].map((k) => [
      k,
      [
        [
          "None",
          "Semantic.Base.Structural.Canvas.Fill",
          { kind: "solid", color: "Semantic.Base.Structural.Canvas.Color" },
        ],
        [
          "Semantic.Base.Structural.Canvas.Color",
          "red",
          "linear-gradient(red,blue)",
          0,
          { kind: "solid", color: "red" },
          { kind: "solid", color: "Semantic.Base.Structural.Canvas.Fill" },
          { kind: "solid", color: "Semantic.Base.Unknown.Color" },
          {
            kind: "solid",
            color: "Semantic.Base.Structural.Canvas.Color",
            css: "x",
          },
          [{ kind: "solid", color: "Semantic.Base.Structural.Canvas.Color" }],
        ],
      ],
    ]),
  ),
  "Button.Primary/Border.Style": [
    ["solid", "dashed"],
    ["dotted", "None", 0],
  ],
  "Frame.Primary/Container.Wrap": [
    [true, false],
    ["true", 1, 0, "None"],
  ],
  "Frame.Primary/Container.Scroll": [
    ["None", "Vertical", "Horizontal", "Both"],
    [
      "Diagonal",
      true,
      "vertical",
      "Semantic.Components.Frame.Primary.Container.Justify",
    ],
  ],
  "Frame.Primary/Container.Direction": [
    ["Vertical", "Horizontal"],
    ["None", "row"],
  ],
};
for (const [at, [good, wrong]] of Object.entries(table))
  test(`公開入力 ${at} は、許した値だけを受ける`, () => {
    for (const value of good) {
      const { told, chosen, path } = give(at, value);
      assert.deepEqual([told, chosen[path]], [[], value], String(value));
    }
    for (const value of [...wrong, ...bad]) {
      const { told, chosen, path } = give(at, value);
      assert.equal(Object.hasOwn(chosen, path), false, JSON.stringify(value));
      assert.ok(
        told.some((m) => m.includes(path) && m.includes("対応しない値")),
        `${JSON.stringify(value)} ${told}`,
      );
    }
  });
test("省略と undefined は自身の Token のまま、誤った値があっても正しい値は残る", () => {
  const { evaluate } = evaluator(
      contract,
      () => {},
      () => {},
    ),
    at = (c: unknown) =>
      evaluate("Frame", "Primary", { Container: c }, "crdd/default");
  assert.deepEqual(at({ Gap: undefined }).chosen, {});
  assert.deepEqual(at({ Gap: "L4", Radius: "L2", Wrap: false }).chosen, {
    "Container.Gap": "L4",
    "Container.Wrap": false,
    // 行・列の間隔は、書いた間隔に追従する。
    "Container.RowGap": "L4",
    "Container.ColumnGap": "L4",
  });
});
test("値として正しいが今の方式では効かない寸法は、誤りと分けて知らせて保つ", () => {
  const wrong: string[] = [],
    idle: string[] = [],
    { evaluate } = evaluator(
      contract,
      (m: string) => wrong.push(m),
      (m: string) => idle.push(m),
    );
  const r = evaluate(
    "Frame",
    "Base",
    { Container: { WidthMode: "Fill", Width: size(30, "px") } },
    "crdd/default",
  );
  assert.deepEqual([wrong.length, idle.length], [0, 1]);
  assert.deepEqual(r.chosen["Container.Width"], size(30, "px"));
});
