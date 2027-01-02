/**
 * @packageDocumentation
 * @responsibility 共通の Token を一つずつ仮の値に変え、意味を共有する属性だけが一緒に変わり、独立させた属性が変わらないことを、全テーマの解決した値で両方向から確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 正式な定義の参照の範囲
 * @boundary 仮の値は試験の中だけで使い、定義のファイルは変えない
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { must } from "../../../../design-system-builder/src/contracts/must.ts";
import {
  type Free,
  load,
} from "../../../../design-system-builder/tests/support/official.ts";
import {
  color,
  patch,
  px,
  rolesWith,
  theme,
} from "../../../../design-system-builder/tests/support/theme.ts";
const root = join(import.meta.dirname, "../../../../..");
const { compile } = await load("renderers/web/compiler");
const base = compile(),
  themes = Object.keys(base.semantic.crdd),
  probe = color(0.91, 0.13, 0.77);
/** 値の変わった Token。先頭の Semantic を省いた名前ごとに、変わったテーマ。 */
function moved(next: Free): ReadonlyMap<string, readonly string[]> {
  const found = new Map<string, string[]>();
  for (const t of themes)
    for (const kind of ["tokens", "usage"]) {
      const a = base.semantic.crdd[t][kind],
        b = next.semantic.crdd[t][kind];
      for (const k of Object.keys(a))
        if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) {
          const name = k.replace(/^Semantic\.(?:Components\.)?/, ""),
            list = found.get(name) ?? [];
          if (!list.includes(t)) found.set(name, [...list, t]);
        }
    }
  return found;
}
/** 共通の Token を、全テーマで仮の値にする。 */
const all = (id: string) =>
  moved(
    compile(
      patch(
        Object.fromEntries(
          themes.map((t) => [theme(t), { [`Semantic.Base.${id}`]: probe }]),
        ),
      ),
    ),
  );
const wide = (values: Record<string, unknown>) =>
  moved(compile(undefined, undefined, rolesWith(values)));
/** together は全テーマで変わる名前、apart は一つのテーマでも変わってはいけない名前。先頭からの一致で見る。 */
function check(
  found: ReadonlyMap<string, readonly string[]>,
  together: readonly string[],
  apart: readonly string[],
): void {
  const under = (p: string) =>
    [...found].filter(([k]) => k === p || k.startsWith(`${p}.`));
  const known = new Set(
    themes.flatMap((t) =>
      ["tokens", "usage"].flatMap((kind) =>
        Object.keys(base.semantic.crdd[t][kind]).map((k) =>
          k.replace(/^Semantic\.(?:Components\.)?/, ""),
        ),
      ),
    ),
  );
  for (const p of together)
    assert.ok(
      under(p).some(([, t]) => t.length === themes.length),
      `一緒に変わる ${p}`,
    );
  for (const p of apart) {
    // 名前が変わって、何も確かめないまま通ることを防ぐ。
    assert.ok(
      [...known].some((k) => k === p || k.startsWith(`${p}.`)),
      `登録のない名前 ${p}`,
    );
    assert.deepEqual(under(p), [], `変わらない ${p}`);
  }
}
const syntax = ["CodeViewer.Primary.Syntax", "CodeViewer.Line.Syntax"],
  series = [
    "BarChart.Primary.Series",
    "LineChart.Primary.Series",
    "LegendItem.Square.Marker",
  ];
const cases: readonly [string, readonly string[], readonly string[]][] = [
  [
    "Functional.Error.Color",
    [
      "Base.Functional.Invalid.Color",
      "TextField.Primary.Border.Fill",
      "FormField.Primary.Message.Fill",
    ],
    ["Base.Functional.Danger.Color", "Button.Danger"],
  ],
  [
    "Structural.Secondary.Color",
    [
      "Text.BodyMedium.Tone.Fill.Secondary",
      "FormField.Primary.Description.Fill",
      "Base.Interactive.Disabled.Color",
    ],
    [
      "Base.Structural.Foreground.Color",
      "Base.Structural.Muted.Color",
      "Button.Secondary.Text",
    ],
  ],
  [
    "Structural.Muted.Color",
    ["Text.BodyMedium.Tone.Fill.Muted", "Identifier.Primary.Text.Fill"],
    [
      "Base.Structural.Secondary.Color",
      "Base.Structural.Subtle.Color",
      "Base.Interactive.Disabled.Color",
    ],
  ],
  [
    "Structural.Subtle.Color",
    ["ListItem.Base.Chevron.Fill"],
    ["Base.Structural.Muted.Color", "Base.Interactive.Disabled.Color"],
  ],
  [
    "Accent.Default.Color",
    [
      "Base.Interactive.Link.Color",
      "Base.Interactive.Focus.Color",
      "Base.Interactive.Indicator.Color",
      "Link.Primary.Text.Fill",
    ],
    [
      "Base.Data.Primary.Color",
      "Base.Syntax.Primary.Color",
      ...series,
      ...syntax,
    ],
  ],
  [
    "Functional.Success.Color",
    ["Badge.Dot.Text.Fill.Success", "ExecutionMonitor.Primary.RunState.Fill"],
    ["Base.Change.Added.Color"],
  ],
  [
    "Functional.Warning.Color",
    [
      "Badge.Dot.Text.Fill.Warning",
      "ChangedFileItem.Primary.Status.Fill.Conflicted",
      "ExecutionMonitor.Primary.WaitState.Fill",
    ],
    [
      "ChangedFileItem.Primary.Status.Fill.Modified",
      "Timeline.Primary.TodayLine",
    ],
  ],
  [
    "Structural.Divider.Color",
    ["Table.Primary.RowDivider.Fill"],
    [
      "Dependency.Primary.Dot",
      "BarChart.Primary.Track",
      "Base.Structural.Canvas.Fill",
    ],
  ],
  [
    "Interactive.Selected.Color",
    ["ListItem.Base.Background.Fill.Selected"],
    [
      "MarkdownViewer.Primary.InlineCode",
      "MarkdownViewer.Primary.Match",
      "DiffViewer.Primary.Range",
    ],
  ],
  [
    "Data.Primary.Color",
    series,
    [...syntax, "Base.Accent", "Base.Interactive"],
  ],
  ["Syntax.Primary.Color", syntax, [...series, "Base.Data"]],
];
for (const [id, together, apart] of cases)
  test(`${id} を変えると、意味を共有する属性だけが変わる`, () =>
    check(all(id), [`Base.${id}`, ...together], apart));
// 付随の色は、読み取りと操作に必要な所には使わない。使う部位が増えたら、ここで気付けるようにする。
test("付随の情報と飾りの色は、決めた部位だけが使う", () => {
  const used = (id: string) =>
    [
      ...new Set(
        [...all(id).keys()]
          .filter((k) => !k.startsWith("Base."))
          .map((k) => k.split(".Fill")[0]),
      ),
    ].sort();
  // Text の Tone は、置く側が選んだときだけ使う。選んだ所は下で確かめる。
  assert.deepEqual(
    used("Structural.Muted.Color").filter((x) => !/^Text\.\w+\.Tone$/.test(x)),
    ["Identifier.Primary.Text"],
  );
  assert.deepEqual(used("Structural.Subtle.Color"), [
    "Breadcrumb.Primary.Separator",
    "ListItem.Base.Chevron",
  ]);
  // 画面が選ぶのは、名前に添えた参照用の ID だけ。
  const folder = join(root, "04_UI/Definitions"),
    placed = readdirSync(folder)
      .filter((d) => existsSync(join(folder, d, "definition.ts")))
      .flatMap((d) =>
        [
          ...readFileSync(join(folder, d, "definition.ts"), "utf8").matchAll(
            /([^,(){}]*\([^()]*\)),\{[^{}]*tone:'Muted'/g,
          ),
        ].map((m) => [d, m[1]] as const),
      );
  assert.ok(placed.length > 0);
  // 別の書き方で選ぶと上では読めないため、値の出てくる数とも合わせる。型を宣言する Text 自身は除く。
  const written = readdirSync(folder)
    .filter(
      (d) => d !== "CMP-000034" && existsSync(join(folder, d, "definition.ts")),
    )
    .flatMap(
      (d) =>
        readFileSync(join(folder, d, "definition.ts"), "utf8").match(
          /["']Muted["']/g,
        ) ?? [],
    );
  assert.equal(placed.length, written.length);
  // コミットのハッシュは照合に使うため、付随の色にしない。
  assert.ok(!placed.some(([d]) => d === "SCR-000039"));
  assert.match(
    readFileSync(join(folder, "UDC-000003", "definition.ts"), "utf8"),
    /Identifier\.Primary',props:\{value:bind\('id'\),essential:true\}/,
  );
  for (const [d, value] of placed)
    assert.match(String(value), /^bind\('\w+\.id'\)$/, d);
  // 付随の番号として置くのは、名前に添える所だけ。検索と照合に使う番号は essential で示す。
  const aside = readdirSync(folder).filter(
    (d) =>
      existsSync(join(folder, d, "definition.ts")) &&
      /of:'Identifier\.Primary',props:\{(?![^{}]*essential:true)/.test(
        readFileSync(join(folder, d, "definition.ts"), "utf8"),
      ),
  );
  assert.deepEqual(aside.sort(), ["SCR-000024", "UDC-000001", "UDC-000004"]);
});
test("寸法の Token を変えても、別の意味の余白と太さは変わらない", () => {
  check(
    wide({ "Interactive.Focus.Width": px(37) }),
    ["Button.Primary.FocusRing.Width"],
    ["MarkdownViewer.Primary.CurrentHit.Width"],
  );
  check(
    wide({ "Structural.Cell.PaddingInline": px(37) }),
    ["Table.Primary.Cell.PaddingInline"],
    [
      "RadioGroup.Primary.Container.PaddingBlock",
      "CheckboxGroup.Primary.Container.PaddingBlock",
    ],
  );
  check(
    wide({ "Structural.Panel.PaddingInline": px(37) }),
    ["Container.Panel.Content.Container.PaddingInline"],
    ["FormGroup.Vertical.Items.Gap"],
  );
  check(
    wide({ "Interactive.Control.Gap": px(37) }),
    ["ToolBar.Primary.Container.Gap", "BoardColumn.Primary.Stack.Gap"],
    [
      "BoardColumn.Primary.Stack.PaddingInline",
      "BoardColumn.Primary.Stack.PaddingBlock",
    ],
  );
});
test("一つのテーマのリンクだけを独立させると、そのテーマのリンクと経路だけが変わる", () => {
  const found = moved(
    compile(
      patch({
        [theme("snow")]: { "Semantic.Base.Interactive.Link.Color": probe },
      }),
    ),
  );
  assert.ok(found.size);
  for (const [k, t] of found) assert.deepEqual(t, ["snow"], k);
  for (const p of [
    "Base.Interactive.Link.Color",
    "Link.Primary.Text.Fill",
    "Breadcrumb.Primary.Text.Fill",
  ])
    assert.ok(
      [...found.keys()].some((k) => k === p || k.startsWith(`${p}.`)),
      p,
    );
  assert.ok(![...found.keys()].some((k) => k.startsWith("Base.Accent")));
});
test("テーマを足すとき、必要な色がなければ、テーマと名前を示して止める", () => {
  const name = must(themes.find((t) => t === "sky"));
  for (const id of [
    "Syntax.Primary.Color",
    "Data.Primary.Color",
    "Structural.Secondary.Color",
    "Functional.Danger.Color",
  ])
    assert.throws(
      () =>
        compile(
          patch({ [theme(name)]: { [`Semantic.Base.${id}`]: undefined } }),
        ),
      (e: Error) => e.message.includes(id) && e.message.includes(name),
      id,
    );
});
