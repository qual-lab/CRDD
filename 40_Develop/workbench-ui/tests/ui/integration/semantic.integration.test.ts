/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：共通の役割と部品の属性の割り当てを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import {
  registered,
  patch,
  theme,
  color,
  read,
  write,
  px,
  rolesWith,
} from "../../../../design-system-builder/tests/support/theme.ts";
import {
  copy,
  load,
  madeFiles,
  structure,
  output,
  text as body,
  valuesOf,
  entriesOf,
} from "../../../../design-system-builder/tests/support/official.ts";

const { input } = await load("@product/runtime");
const { compile, logical, resolveTokens } = await load(
  "renderers/web/compiler",
);
const { definitions } = await load("@product/definitions");
const { catalog } = await load("@product/catalog");
/** 複数選択の操作が、渡された件数だけから求める無効。 */
const availability = (count, pressed, selectedCount = 0) => {
  const { computed } = definitions.find(
      (d) => d.owner === "MultiSelectionControl",
    ),
    given = { count, pressed, selectedCount };
  return Object.fromEntries(
    Object.entries(computed as Record<string, (at: object) => unknown>).map(
      ([k, get]) => [k, get(given)],
    ),
  );
};
test("複数選択の操作は、件数だけから使える操作を決める", () => {
  for (const [count, on, chosen, locked, empty, full] of [
    [0, false, 0, true, true, true],
    [0, true, 0, false, true, true],
    [1, false, 0, false, false, false],
    [8, true, 3, false, false, false],
    [8, true, 8, false, false, true],
  ] as const)
    assert.deepEqual(availability(count, on, chosen), { locked, empty, full });
});
const tsx = (owner) =>
  madeFiles(owner === "ScrollBar" ? "Container" : owner)
    .filter((f) => f.endsWith(".tsx"))
    .map(body)
    .join("\n");
test("全モードの所有者・部位・状態・解決値を往復する", () => {
  for (const group of valuesOf(input.semantic))
    for (const m of valuesOf(group)) {
      const resolved = m.usage;
      for (const e of input.entries) {
        assert.equal(resolved[e.key].$type, e.type);
        assert.equal(
          e.key,
          [
            "Semantic",
            "Components",
            e.owner,
            e.variant,
            e.part,
            e.property,
            e.state,
          ]
            .filter(Boolean)
            .join("."),
        );
        // 各 Variant は自身の Token で描く（共通の値は別名で受け継ぐが、描画の参照は自身の Token）。
        // 構成部位の属性（input）は描画の規則を作らず、所有者の TSX が part()・text() で利用先の appearance へ渡す（boundary.test.mjs が部位ごとに照合する）。
        // 根の寸法（size）は、標準から変えたときだけ root() が根へ付ける。
        // data 属性で描く属性（mark）は、所有者の部品が data() か value() で描画面へ付ける。
        if (
          e.input ||
          e.mark ||
          e.common ||
          (e.recipe &&
            /^Container\.(?:(?:Min|Max)?(?:Width|Height)|(?:Width|Height)Mode)$/.test(
              `${e.part}.${e.property}`,
            ))
        )
          assert.match(
            tsx(e.owner),
            e.input
              ? /\.(?:part|text)\(/
              : e.mark
                ? /\.(?:data|value)\(/
                : /\.root\(|\.part\(/,
            e.key,
          );
        // 構成と計算が読む属性は、読んだ側が値を渡す。
        else if (e.target === "")
          assert.match(tsx(e.owner), /look\.(?:pick|styles)\(/, e.key);
        else
          assert(
            input.css.includes(
              "var(--" +
                e.key.replaceAll(".", "-") +
                (e.property === "Blur" ? "-filter" : "") +
                ")",
            ),
            e.key,
          );
        // 別名は Base、同じ属性の状態、同じ所有者の別の Variant の同じ属性、または継承（inherits）で受け継いだ元の部品の属性だけを指す。
        const head = (k) => k.slice(0, k.lastIndexOf(".")),
          target = input.entries.find((x) => x.key === e.alias);
        const sameOwner =
          target &&
          target.owner === e.owner &&
          target.part === e.part &&
          target.property === e.property &&
          target.state === e.state;
        // 同じ所有者の別の Variant を通して、別の部品から受け継いだ属性。元は、受け継ぎの記録（by）と一致する。
        const through =
          target &&
          e.origin === "variant" &&
          e.by.owner === target.owner &&
          e.by.variant === target.variant;
        assert(
          !e.alias ||
            e.alias.startsWith("Semantic.Base.") ||
            head(e.alias) === head(e.key) ||
            sameOwner ||
            (e.inherited &&
              target &&
              target.owner !== e.owner &&
              e.inherited === e.alias) ||
            through,
          e.key,
        );
        if (!e.inherited && !through && target)
          assert.equal(
            target.owner,
            e.owner,
            `継承の宣言のない別の部品の参照: ${e.key}`,
          );
        assert(e.variant, e.key);
      }
    }
});
test("不正な所有者・重複・状態不足と型不一致を拒否", () => {
  const registered = new Map(catalog.map((x) => [x.key, "Components"]));
  for (const mutate of [
    (d) => (d.owner = "Unknown"),
    (d) => d.attributes.push(d.attributes[0]),
    (d) => (d.attributes[0].source = { Hover: "color.ink" }),
    (d) => (d.attributes[0].property = "HeaderBackgroundColor"),
  ]) {
    const list = copy(definitions);
    mutate(list.find((d) => d.owner === "Button"));
    assert.throws(() => structure(list, registered));
  }
  for (const target of ["missing", "A", "B"])
    assert.throws(() =>
      resolveTokens({
        A: { $type: "number", $value: `{${target}}` },
        B: { $type: "fontWeight", $value: 600 },
      }),
    );
});
test("別ブランドの同名、専用テーマ、文字と寸法の上書き。未提供の組は生成しない", () => {
  const result = registered(
    (s) => {
      const base = s.brands.crdd,
        at = (name) => [{ name, namespace: "Standard" }],
        // 製品の部品がテーマに求める値は、製品のテーマのファイルが持つ。
        own = (name) => ({
          name: `Workbench/Brands/crdd/Themes/${name}.tokens.json`,
          namespace: "Workbench",
        });
      s.brands.demo = {
        ...base,
        name: "demo",
        files: at("Standard/Brands/demo/identity.tokens.json"),
        themes: {
          default: { name: "Default", source: "snow" },
          ink: { name: "Ink", source: "ink" },
        },
        themeFiles: {
          default: [...at(theme("snow")), own("snow")],
          ink: [
            ...at("Standard/Brands/demo/Themes/ink.tokens.json"),
            own("default"),
          ],
        },
      };
    },
    () =>
      compile((file) => {
        // 差は Semantic の ID だけに書く。
        const given = (tree, id, value) => {
          write(tree, `Semantic.${id}`, {
            $type: "dimension",
            $value: px(value),
          });
          return tree;
        };
        if (file === "Standard/Brands/demo/identity.tokens.json")
          return given(
            read("Standard/Brands/crdd/identity.tokens.json"),
            "Base.Interactive.Control.Height",
            38,
          );
        if (file === "Standard/Brands/demo/Themes/ink.tokens.json")
          return given(
            read("Standard/Brands/crdd/Themes/default.tokens.json"),
            "Components.Tabs.Primary.Label.Text.FontSize",
            16,
          );
        return read(file);
      }),
  );
  const { demo, crdd } = result.semantic;
  assert.deepEqual(Object.keys(demo), ["default", "ink"]);
  assert(!crdd.ink);
  assert.notDeepEqual(
    demo.default.tokens["Semantic.Base.Structural.Canvas.Color"],
    crdd.default.tokens["Semantic.Base.Structural.Canvas.Color"],
  );
  assert.equal(
    demo.default.tokens["Semantic.Base.Interactive.Control.Height"].$value
      .value,
    38,
  );
  assert.equal(
    demo.ink.usage["Semantic.Components.Tabs.Primary.Label.Text.FontSize"]
      .$value.value,
    16,
  );
  assert(result.css.includes('[data-brand="demo"][data-mode="ink"]'));
});
test("選択を持つ種類は、選択中の状態と焦点の枠を定義に持つ", () => {
  const of = (owner) => input.entries.filter((e) => e.owner === owner);
  for (const [owner, variant] of [
    ["IconButton", "Navigation"],
    ["MenuItem", undefined],
  ]) {
    const rows = of(owner).filter((e) => !variant || e.variant === variant);
    assert(
      rows.some((e) => e.state === "Selected"),
      owner,
    );
    assert(
      rows.some((e) => e.part === "FocusRing"),
      owner,
    );
  }
});
test("二値操作の選択中無効と、補助領域の境界を維持する", () => {
  for (const owner of ["Button", "IconButton"])
    assert(
      input.entries.some(
        (e) =>
          e.owner === owner &&
          e.variant === "Toggle" &&
          e.state === "SelectedDisabled",
      ),
    );
  assert(
    input.entries.some(
      (e) => e.owner === "SplitButton" && e.part === "Divider",
    ),
  );
});
const published = [
  "Semantic.Base.Structural.PanelSurface.Color",
  "Semantic.Base.Structural.SubtleSurface.Color",
  "Semantic.Base.Structural.BandDivider.Color",
  "Semantic.Base.Accent.Vivid.Color",
  "Semantic.Base.Accent.OnAccent.Color",
  "Semantic.Base.Interactive.Link.Color",
  "Semantic.Base.Change.Added.Color",
  "Semantic.Base.Change.Removed.Color",
  "Semantic.Base.Structural.Canvas.Color",
  "Semantic.Base.Structural.Canvas.Fill",
  "Semantic.Base.Structural.Surface.Color",
  "Semantic.Base.Structural.Raised.Color",
  "Semantic.Base.Structural.Scrim.Color",
  "Semantic.Base.Structural.Region.MinWidth",
  "Semantic.Base.Structural.Region.MinHeight",
  "Semantic.Base.Structural.Floating.Color",
  "Semantic.Base.Structural.Floating.Radius",
  "Semantic.Base.Structural.OnBand.Color",
  "Semantic.Base.Structural.Foreground.Color",
  "Semantic.Base.Structural.Strong.Color",
  "Semantic.Base.Structural.Secondary.Color",
  "Semantic.Base.Structural.Muted.Color",
  "Semantic.Base.Structural.Subtle.Color",
  "Semantic.Base.Structural.Divider.Color",
  "Semantic.Base.Structural.Outline.Color",
  "Semantic.Base.Accent.Default.Color",
  "Semantic.Base.Interactive.Disabled.Color",
  "Semantic.Base.Interactive.Focus.Color",
  "Semantic.Base.Interactive.FocusOnBand.Color",
  "Semantic.Base.Interactive.ActionHover.Color",
  "Semantic.Base.Interactive.ItemHover.Color",
  "Semantic.Base.Interactive.Selected.Color",
  "Semantic.Base.Interactive.OnSelected.Color",
  "Semantic.Base.Interactive.Indicator.Color",
  "Semantic.Base.Interactive.SelectedHover.Color",
  "Semantic.Base.Functional.Success.Color",
  "Semantic.Base.Functional.Warning.Color",
  "Semantic.Base.Functional.Error.Color",
  "Semantic.Base.Functional.SuccessMark.Color",
  "Semantic.Base.Functional.WarningMark.Color",
  "Semantic.Base.Functional.ErrorMark.Color",
  "Semantic.Base.Functional.Invalid.Color",
  "Semantic.Base.Functional.Danger.Color",
  "Semantic.Base.Data.Primary.Color",
  "Semantic.Base.Data.Progress.Color",
  "Semantic.Base.Data.ProgressTrack.Color",
  "Semantic.Base.Change.AddedSurface.Color",
  "Semantic.Base.Change.RemovedSurface.Color",
  "Semantic.Base.Spacing.L1.Size",
  "Semantic.Base.Spacing.L2.Size",
  "Semantic.Base.Spacing.L3.Size",
  "Semantic.Base.Spacing.L4.Size",
  "Semantic.Base.Spacing.L5.Size",
  "Semantic.Base.Spacing.L6.Size",
  "Semantic.Base.Spacing.L7.Size",
  "Semantic.Base.Spacing.L8.Size",
  "Semantic.Base.Spacing.L9.Size",
  "Semantic.Base.Interactive.Control.Height",
  "Semantic.Base.Structural.Surface.Radius",
  "Semantic.Base.Interactive.Control.Radius",
  "Semantic.Base.Structural.Divider.Width",
  "Semantic.Base.Interactive.Focus.Width",
  "Semantic.Base.Interactive.Focus.Offset",
  "Semantic.Base.Interactive.FocusInset.Offset",
  "Semantic.Base.Interactive.Disabled.Opacity",
  "Semantic.Base.Structural.Backdrop.Blur",
  "Semantic.Base.Structural.Surface.Shadow",
  "Semantic.Base.Structural.Floating.Shadow",
  "Semantic.Base.Typography.Sans.FontFamily",
  "Semantic.Base.Typography.Mono.FontFamily",
  "Semantic.Base.Typography.XXSmall.FontSize",
  "Semantic.Base.Typography.XXSmall.LineHeight",
  "Semantic.Base.Typography.XSmall.FontSize",
  "Semantic.Base.Typography.XSmall.LineHeight",
  "Semantic.Base.Typography.Small.FontSize",
  "Semantic.Base.Typography.Small.LineHeight",
  "Semantic.Base.Typography.Medium.FontSize",
  "Semantic.Base.Typography.Medium.LineHeight",
  "Semantic.Base.Typography.Large.FontSize",
  "Semantic.Base.Typography.Large.LineHeight",
  "Semantic.Base.Typography.XLarge.FontSize",
  "Semantic.Base.Typography.XLarge.LineHeight",
  "Semantic.Base.Typography.XXLarge.FontSize",
  "Semantic.Base.Typography.XXLarge.LineHeight",
  "Semantic.Base.Typography.Regular.FontWeight",
  "Semantic.Base.Typography.Medium.FontWeight",
  "Semantic.Base.Typography.Semibold.FontWeight",
  "Semantic.Base.Typography.Bold.FontWeight",
  "Semantic.Base.Structural.Frame.PaddingInline",
  "Semantic.Base.Structural.Frame.PaddingBlock",
  "Semantic.Base.Structural.Panel.PaddingInline",
  "Semantic.Base.Structural.Panel.PaddingBlock",
  "Semantic.Base.Structural.Cell.PaddingInline",
  "Semantic.Base.Structural.Cell.PaddingBlock",
  "Semantic.Base.Structural.Tight.Gap",
  "Semantic.Base.Structural.Code.PaddingInline",
  "Semantic.Base.Structural.TreeRow.Height",
  "Semantic.Base.Interactive.Control.Gap",
  "Semantic.Base.Interactive.Field.PaddingInline",
  "Semantic.Base.Interactive.Item.PaddingInline",
  "Semantic.Base.Interactive.Item.PaddingBlock",
  "Semantic.Base.Interactive.Row.MinHeight",
  "Semantic.Base.Interactive.RowAction.Height",
  "Semantic.Base.Interactive.Marker.Width",
  "Semantic.Base.Interactive.Check.Size",
  "Semantic.Base.Interactive.CurrentHover.Opacity",
  "Semantic.Base.Interactive.CurrentPress.Opacity",
  "Semantic.Base.Data.Line.Width",
  "Semantic.Base.Data.LineHighlight.Width",
  "Semantic.Base.Syntax.Primary.Color",
  "Semantic.Base.Typography.Control.FontSize",
  "Semantic.Base.Typography.Body.FontSize",
  "Semantic.Base.Typography.Heading.LineHeight",
  "Semantic.Base.Typography.Code.FontSize",
  "Semantic.Base.Typography.Compact.LineHeight",
  "Semantic.Base.Typography.Title.LineHeight",
  "Semantic.Base.Interactive.Control.Material",
  "Semantic.Base.Interactive.Emphasis.Material",
  "Semantic.Base.Interactive.Field.Fill",
  "Semantic.Base.Structural.Floating.Blur",
  "Semantic.Base.Structural.Floating.Material",
  "Semantic.Base.Structural.PanelSurface.Material",
];
test("公開役割の集合・効果と全用途の経路を確認", () => {
  const themes = input.semantic.crdd;
  assert.equal(Object.keys(themes).length, 7);
  for (const [theme, m] of entriesOf(themes)) {
    assert.deepEqual(Object.keys(m.tokens).sort(), published.slice().sort());
    assert.equal(
      m.tokens["Semantic.Base.Structural.Backdrop.Blur"].$value.value,
      ({ cosmos: 20, holographic: 16, onyx: 4.575 } as Record<string, number>)[
        theme
      ] ?? 0,
    );
    assert.equal(
      m.tokens["Semantic.Base.Structural.Surface.Shadow"].$value.length,
      theme === "holographic" ? 2 : 0,
    );
    for (const [key, links] of entriesOf(m.links)) {
      for (const dest of links)
        assert(
          dest in m.declarations || dest === "brand.mark",
          `${key} → ${dest}`,
        );
      // 対比で割合が決まる式は、解決した色だけを渡す。
      if (links.length > 1)
        assert(m.expressions[key] ?? m.formulas[key]?.against, key);
    }
  }
});
test("一つの役割を変えても偶然同色の別の役割を変更しない", () => {
  const before = input.semantic.crdd.lagoon;
  for (const name of [
    "Interactive.Focus.Color",
    "Functional.Error.Color",
    "Structural.Canvas.Color",
    "Structural.Divider.Width",
  ]) {
    const key = `Semantic.Base.${name}`;
    const after = (
      name.endsWith(".Color")
        ? compile(patch({ [theme("lagoon")]: { [key]: color(0.9, 0.1, 0.8) } }))
        : compile(undefined, undefined, rolesWith({ [name]: px(7) }))
    ).semantic.crdd.lagoon;
    assert.notDeepEqual(before.tokens[key], after.tokens[key]);
    for (const k in before.usage) {
      const inherits = (k) =>
        before.links[k].some(
          (x) => x === key || (!!before.links[x] && inherits(x)),
        );
      if (inherits(k)) assert.notDeepEqual(after.usage[k], before.usage[k], k);
      else assert.deepEqual(after.usage[k], before.usage[k], k);
    }
  }
});
test("間隔の段階を変えると、その段階を参照する利用側だけが変わる", () => {
  const before = input.semantic.crdd.lagoon,
    key = "Semantic.Base.Spacing.L4.Size";
  const after = compile(
    undefined,
    undefined,
    rolesWith({ "Spacing.L4.Size": px(7) }),
  ).semantic.crdd.lagoon;
  const changed = Object.keys(before.usage).filter(
    (k) => JSON.stringify(before.usage[k]) !== JSON.stringify(after.usage[k]),
  );
  assert(
    changed.some((k) => k.startsWith("Semantic.Components.Container.")),
    "Container に届く",
  );
  const inherits = (k) =>
    before.links[k].some(
      (x) => x === key || (!!before.links[x] && inherits(x)),
    );
  for (const k of changed) assert(inherits(k), k);
});
test("横・縦余白と選択線・期間角を別々に変えられる", () => {
  const inline = (owner) =>
      `Semantic.Components.${owner}.Primary.Container.PaddingInline`,
    size = (value) => ({ $type: "dimension", $value: px(value) }),
    differences = {
      [inline("Dialog")]: size(32),
      [inline("StateView")]: size(24),
    };
  const after = compile(
    patch(
      Object.fromEntries(
        Object.keys(input.semantic.crdd).map((t) => [theme(t), differences]),
      ),
    ),
    undefined,
    rolesWith({ "Interactive.Marker.Width": px(6) }),
  );
  for (const mode of Object.keys(after.semantic.crdd)) {
    const a = input.semantic.crdd[mode].usage,
      b = after.semantic.crdd[mode].usage;
    for (const k of ["Components.StateView", "Components.Dialog"]) {
      const key = `Semantic.${k}.Primary.Container.Padding`;
      assert.notDeepEqual(a[`${key}Inline`], b[`${key}Inline`]);
      assert.deepEqual(a[`${key}Block`], b[`${key}Block`]);
    }
    assert.equal(
      b[after.near("Semantic.Components.ListItem.Primary.Indicator.Width")]
        .$value.value,
      6,
    );
    assert.equal(
      b["Semantic.Components.TimelineBar.Primary.Bar.Radius"].$value.value,
      3,
    );
  }
});
test("配置の間隔・入力・浮遊面・分布の余白はそれぞれ自身の利用側だけ変える", () => {
  // 余白を受け取る所有者。所有者だけの項目は Primary の Container（Table は Cell）の、余白の種類に応じた属性。別の属性で受け取る所有者は完全な名前で示す。
  const expectedUses = {
    "Structural.Cell.PaddingBlock":
      "Dependency.Primary.Tools.PaddingBlock Checkbox RadioButton ChangedFileItem CommitHistoryItem.Compact.Row.Container.PaddingBlock ListItem.Compact Table Select.Plain TextArea SectionNavigation TreeItem TreeItem.Grid TreeItem.Base TreeItem.Grid.Content.PaddingBlock Timeline.Primary.Tools.PaddingBlock TreeGrid.Primary.Header.PaddingBlock Board.Primary.Tools.PaddingBlock DiffViewer.Primary.File.Region.Header.Container.PaddingBlock DiffViewer.Split.File.Region.Header.Container.PaddingBlock CodeViewer.Primary.Lines.PaddingBlock MarkdownViewer.Primary.FlowNode.PaddingBlock MarkdownViewer.Primary.Notice.PaddingBlock",
    "Structural.Cell.PaddingInline":
      "Dependency.Primary.Tools.PaddingInline Checkbox RadioButton Table Select.Plain SectionNavigation RadioGroup CheckboxGroup ExecutionMonitor.Primary.Trigger.PaddingInline TreeItem TreeItem.Grid TreeItem.Base TreeItem.Timeline.NameArea.PaddingInline TreeGrid.Primary.Header.PaddingInline CodeViewer.Primary.LineNumber.PaddingInline DiffViewer.Primary.LineNumber.PaddingInline DiffViewer.Primary.Mark.PaddingInline DiffViewer.Split.LineNumber.PaddingInline DiffViewer.Split.Mark.PaddingInline MarkdownViewer.Primary.FlowNode.PaddingInline Timeline.Primary.Corner.PaddingInline Timeline.Primary.All.PaddingInline",
    "Interactive.Field.PaddingInline":
      "TextField TextField.Search TextArea Select DateField.Date DateField.DateTime",
    "Structural.Tight.Gap":
      "Select.Plain FormField FormGroup.Vertical FormGroup.Horizontal CheckboxGroup RadioGroup Calendar TimePicker DateField.Date DateField.DateTime Menu Breadcrumb.Primary.Separator.PaddingInline List.Section.Header.Gap Legend Legend.Vertical Legend.Spread LegendItem.Square.Container.PaddingInline LegendItem.Square.Container.PaddingBlock LegendItem.Circle.Container.PaddingInline LegendItem.Circle.Container.PaddingBlock LegendItem.Line.Container.PaddingInline LegendItem.Line.Container.PaddingBlock LegendItem.Arrow.Container.PaddingInline LegendItem.Arrow.Container.PaddingBlock TreeGrid.Primary.Header.ColumnGap TreeItem.Grid.Container.ColumnGap WorkCard.Primary.Card.Content.Container.RowGap ExpansionControl ZoomControl",
    "Interactive.Control.Gap":
      "PageHeader.Primary.Header.Gap PageHeader.Primary.Header.RowGap Tabs.Primary.List.RowGap Dependency.Primary.Tools.Gap ListItem ListItem.Compact ListItem.Detailed ListItem.Base Board BoardColumn.Primary.Stack.Gap TitleBar FunctionBar PageHeader.Primary.Title.MarginInline PageHeader.Primary.Actions.Gap FilterBar.Primary.Bar.Gap ToolBar.Primary.Group.Gap ExecutionMonitor.Primary.Trigger.Gap ExecutionMonitor.Primary.Header.Gap ExecutionMonitor.Primary.Summary.RowGap StateView ToolBar MarkdownViewer.Primary.Flow.Gap Link Checkbox RadioButton TextField TextField.Search MenuItem MenuItem.Next Timeline.Primary.Tools.Gap BarChart BarChart.Grouped BarChart.Stacked BarChart.PercentStacked",
    // 一覧の行の余白。List Item の Variant ごとの値、List の見出し・子の字下げ、Changed File Item の差だけを持つ。
    "Interactive.Item.PaddingInline":
      "ListItem ListItem.Compact ListItem.Base List.Section.Header.PaddingInline",
    "Interactive.Item.PaddingBlock":
      "ListItem ListItem.Base List.Section.Header.PaddingBlock",
  };
  for (const [part, owners] of entriesOf(expectedUses)) {
    const next = compile(undefined, undefined, rolesWith({ [part]: px(23) })),
      prop = part.split(".").at(-1);
    const expected = owners
      .split(" ")
      .map(
        (owner) =>
          "Semantic.Components." +
          (owner.split(".").length > 3
            ? owner
            : owner +
              (owner.includes(".") ? "" : ".Primary") +
              (owner === "Table" ? ".Cell." : ".Container.") +
              prop),
      )
      // 継承したまま変えていない場所は、値を持つ継承元で数える。
      .map(input.near);
    for (const [mode, { usage }] of entriesOf(next.semantic.crdd)) {
      const before = input.semantic.crdd[mode].usage;
      // 辺・行・列の値は軸の値を参照して一緒に変わるため、軸の値だけを数える。
      const axis = (k) =>
        /\.(?:Padding(?:Inline|Block)(?:Start|End)|RowGap|ColumnGap)$/.test(
          k,
        ) && !!input.entries.find((e) => e.key === k)?.recipe.startsWith("~");
      assert.deepEqual(
        Object.keys(usage)
          .filter(
            (k) =>
              JSON.stringify(usage[k]) !== JSON.stringify(before[k]) &&
              !axis(k),
          )
          .sort(),
        // テーマが自身の値を持つ場所へは、共通の値は届かない。
        [...new Set<string>(expected)]
          .filter((k) => !input.differences.crdd[mode][k])
          .sort(),
      );
    }
  }
});
test("文字は9つの視覚階層の標準書式36件と、weight・tone が選ぶ値を持ち、件数は持たない", () => {
  const all = input.entries.filter((e) => e.owner === "Text"),
    text = all.filter((e) => e.part === "Text");
  const source = (variant, property) =>
    text.find((e) => e.variant === variant && e.property === property)?.recipe;
  const scale = {
    DisplayLarge: "XXLarge",
    HeadingLarge: "XLarge",
    HeadingMedium: "Large",
    HeadingSmall: "Medium",
    BodyLarge: "Small",
    BodyMedium: "XSmall",
    BodySmall: "XXSmall",
    MonoMedium: "XSmall",
    MonoSmall: "XXSmall",
  };
  const standard = {
    DisplayLarge: "Semibold",
    HeadingLarge: "Bold",
    HeadingMedium: "Semibold",
    HeadingSmall: "Semibold",
    BodyLarge: "Regular",
    BodyMedium: "Regular",
    BodySmall: "Regular",
    MonoMedium: "Regular",
    MonoSmall: "Medium",
  };
  // weight・tone が選ぶ値は、部位 Weight・Tone だけが持つ。どの Variant でも同じ共通の値を参照する。
  assert.deepEqual([...new Set(all.map((e) => e.part))].sort(), [
    "Text",
    "Tone",
    "Weight",
  ]);
  const chosen = {
    "Weight.FontWeight.Regular": "Typography.Regular.FontWeight",
    "Weight.FontWeight.Medium": "Typography.Medium.FontWeight",
    "Weight.FontWeight.Semibold": "Typography.Semibold.FontWeight",
    "Weight.FontWeight.Bold": "Typography.Bold.FontWeight",
    "Tone.Fill.Strong": "Structural.Strong.Color",
    "Tone.Fill.Secondary": "Structural.Secondary.Color",
    "Tone.Fill.Muted": "Structural.Muted.Color",
    "Tone.Fill.Increase": "Change.Added.Color",
    "Tone.Fill.Decrease": "Change.Removed.Color",
  };
  for (const e of all.filter((e) => e.part !== "Text"))
    assert(
      e.recipe.includes(`Base.${chosen[`${e.part}.${e.property}.${e.state}`]}`),
      e.key,
    );
  // 9 Variant × 4属性。Variant と太さを組み合わせた値、件数の値はない。
  assert.equal(text.length, 36);
  assert.deepEqual(
    [...new Set(text.map((e) => e.variant))].sort(),
    Object.keys(scale).sort(),
  );
  assert(
    text.every(
      (e) => e.part === "Text" && e.state === "" && e.target === ".text",
    ),
  );
  for (const [v, step] of entriesOf(scale)) {
    assert.equal(source(v, "FontSize"), `Base.Typography.${step}.FontSize`, v);
    assert.equal(
      source(v, "LineHeight"),
      `Base.Typography.${step}.LineHeight`,
      v,
    );
    assert.equal(
      source(v, "FontFamily"),
      "Base.Typography." +
        (v.startsWith("Mono") ? "Mono" : "Sans") +
        ".FontFamily",
      v,
    );
    assert.equal(
      source(v, "FontWeight"),
      `Base.Typography.${standard[v]}.FontWeight`,
      v,
    );
  }
  // 文字の収め方は、組み込みの文字に共通の規則を使う。
  assert.match(
    body(join(output, "Products/Workbench/themes.css")),
    /\[data-lines=OneEnd\]\{[^}]*direction:rtl/,
  );
  // 意味の色・件数は表示を所有する親が持つ。
  const owner = (target) =>
    input.entries
      .filter((e) => e.target === target)
      .map((e) => `${e.owner}.${e.variant}.${e.part}`);
  // Badge の丸印は Mark 部位、意味は状態で表し、部位名に意味を入れない。
  assert.deepEqual(
    [...new Set(owner(".badge-mark[data-variant=Dot]"))],
    ["Badge.Dot.Mark"],
  );
  // Neutral は Token を持たず、置いた場所の文字色を受け継ぐ。
  assert.deepEqual(
    input.entries
      .filter(
        (e) =>
          e.owner === "Badge" && e.part === "Mark" && e.property === "Fill",
      )
      .map((e) => e.state),
    ["Accent", "Success", "Warning", "Error", "Quiet"],
  );
  assert(
    !input.entries.some((e) => e.owner === "Badge" && e.state === "Neutral"),
  );
  assert(
    !input.entries.some((e) =>
      /(Good|Warn|Bad|Focus|Muted|Secondary|Accent)(Mark|Segment|Legend)$/.test(
        e.part,
      ),
    ),
  );
  // 件数の色は、件数の部品だけが持つ。
  assert.deepEqual(
    input.entries
      .filter((e) => e.part === "Text" && e.owner === "Count")
      .map((e) => e.property),
    ["Fill"],
  );
  assert(
    !input.entries.some(
      (e) =>
        /^(?:FilterBar|Container)$/.test(e.owner) &&
        /^(?:Count|SelectionCount)$/.test(e.part),
    ),
  );
  assert.deepEqual(
    owner(":is(.accordion-item-count,.accordion-item-plain-count)").filter(
      (_, i, a) => a.indexOf(_) === i,
    ),
    ["AccordionItem.Primary.Count"],
  );
  assert(!input.entries.some((e) => /data-tone/.test(e.target)));
  // 親の行高は親の部位に置き、文字の部品（Text）の要素を外から指さない。
  assert.deepEqual(
    input.entries
      .filter((e) => e.owner !== "Text" && /\.text(?![\w-])/.test(e.target))
      .map((e) => e.key),
    [],
  );
  assert(
    input.entries.some(
      (e) =>
        e.key === "Semantic.Components.AccordionItem.Primary.Count.LineHeight",
    ),
  );
  // Dialog・List Item の文字は構成部位の Text として持ち、行の高さも部位の属性で変える。
  for (const id of ["Dialog.Primary", "ListItem.Primary"])
    assert(
      [...logical.nodes.get(id).slots.keys()].some((k) =>
        k.endsWith("Text.LineHeight"),
      ),
      id,
    );
  const { narrow } = input.conditions;
  assert.equal(
    narrow["Semantic.Base.Typography.Large.FontSize"].$value.value,
    17,
  );
  assert.equal(
    narrow["Semantic.Base.Typography.XLarge.FontSize"].$value.value,
    18,
  );
  assert.equal(
    narrow["Semantic.Base.Typography.XXLarge.FontSize"].$value.value,
    20,
  );
});
test("同じ部位・属性で状態なしの値と状態別の値を混ぜない（状態別の値が出力から消えるため）", () => {
  const keys = new Set<string>(input.entries.map((e) => e.key));
  const hidden = [...keys].filter((k) =>
    [...keys].some((x) => x !== k && x.startsWith(`${k}.`)),
  );
  assert.deepEqual(hidden, []);
});
test("Scroll Bar の標準の指定・角・強制配色を生成物へ出す（構築後の生成物を読む）", () => {
  const css = ["system.css", "themes.css"]
    .map((f) => body(join(output, "Products/Workbench", f)))
    .join("\n");
  assert(
    /@supports not selector\(::-webkit-scrollbar\)\{[^}]*\.system \*\{scrollbar-width:thin;scrollbar-color:/.test(
      css,
    ),
    "標準の指定",
  );
  assert(
    /\.system ::-webkit-scrollbar-corner\{background:(transparent|0 0)\}/.test(
      css,
    ),
    "角",
  );
  assert(
    /@media ?\(forced-colors:active\)\{\.system\.system\.system\.system \*?::-webkit-scrollbar-thumb:is\(:vertical,:horizontal\)\{background:canvastext\}/i.test(
      css,
    ),
    "強制配色（生成した Token の指定に負けない詳細度）",
  );
});
