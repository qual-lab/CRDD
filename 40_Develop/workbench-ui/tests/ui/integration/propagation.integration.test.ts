/**
 * @packageDocumentation
 * @responsibility 共通の Token を一つずつ仮の値に変え、意味を共有する属性だけが一緒に変わり、独立させた属性が変わらないことを、全テーマの解決した値で両方向から確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 正式な定義の参照の範囲
 * @boundary 仮の値は試験の中だけで使い、定義のファイルは変えない
 */
import assert from "node:assert/strict";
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
  ],
  running = [
    "ExecutionMonitor.Primary.Running",
    "ExecutionMonitor.Primary.RunState",
  ],
  waiting = [
    "ExecutionMonitor.Primary.Waiting",
    "ExecutionMonitor.Primary.WaitState",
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
    "Structural.Muted.Color",
    ["Text.BodyMedium.Tone.Fill.Muted", "FormField.Primary.Description.Fill"],
    [
      "Base.Interactive.Disabled.Color",
      "Base.Data.Secondary.Color",
      "Button.Primary.Text",
    ],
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
    ["Badge.Dot.Mark.Fill.Success"],
    [...running, "Base.Change.Added.Color"],
  ],
  [
    "Functional.Warning.Color",
    [
      "Badge.Dot.Mark.Fill.Warning",
      "ChangedFileItem.Primary.Status.Fill.Conflicted",
    ],
    [
      ...waiting,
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
    "Interactive.Disabled.Color",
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
