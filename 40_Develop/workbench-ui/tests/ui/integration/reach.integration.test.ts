/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：公開した入力が、すべて描画へ届くことを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */

import { movable } from "../../../../design-system-builder/src/contracts/token-types.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  load,
  loading,
  entriesOf,
  type Free,
} from "../../../../design-system-builder/tests/support/official.ts";

// 公開した寸法の属性が、実際に描く要素へ届くことを、全部品・全 Variant・入れ子の構成部位まで確かめる。型と ID があるのに描画へ届かない属性と、同じ要素を二つの経路から変えられる属性を見つける。
// 開いたとき・折り畳んだときだけ描く部分も調べるため、最初の状態だけを差し替えて読み込む。
const states = {
  "Popover.tsx": [
    "[opened,setOpened]=useKept<boolean>(()=>false,[])",
    "[opened,setOpened]=useKept<boolean>(()=>true,[])",
  ],
  // 出していない説明は作らないため、出す条件によらず、出したところを描く。
  "Tooltip.tsx": ["((!!show&&(!!opened||!!description))?", "(true?"],
  // 見える所へ近づくまで作らない本文も、作ったところを描く。
  "DiffViewer.tsx": ["reserve={entry.reserve}", "reserve={undefined}"],
  "ExecutionMonitor.tsx": [
    "useKept<boolean>(()=>false,[narrow])",
    "useKept<boolean>(()=>true,[narrow])",
  ],
  // 実寸は表示の後に測るため、測り終えた幅と倍率から始める。
  "Board.tsx": [
    "[width,setWidth]=useKept<number>(()=>0,[])",
    "[width,setWidth]=useKept<number>(()=>100,[])",
  ],
  "LineChart.tsx": [
    "[width,setWidth]=useKept<number>(()=>0,[])",
    "[width,setWidth]=useKept<number>(()=>600,[])",
  ],
  "Timeline.tsx": [
    "[width,setWidth]=useKept<number>(()=>0,[])",
    "[width,setWidth]=useKept<number>(()=>400,[])",
  ],
  "Dependency.tsx": [
    "[zoom,setZoom]=useKept<ZoomControl_ZoomState|undefined>(()=>undefined,[])",
    "[zoom,setZoom]=useKept<ZoomControl_ZoomState|undefined>(()=>({value:100,min:25,max:200}) as never,[])",
  ],
  "Breadcrumb.tsx": [
    "useKept<readonly CrumbWidth[]>(()=>[],[])",
    // 折り畳むときは、場所の幅を 0、上位の名前と現在地の幅を 9 と測ったものとする。
    "useKept<readonly CrumbWidth[]>(()=>globalThis.fold?[{key:'room',width:0},...['here '+current,'more',...parents.map((p,i)=>i+p.label)].map(key=>({key,width:9}))]:[],[])",
  ],
};
loading.source = (file, text) => {
  for (const [name, [from, to]] of entriesOf(states))
    if (file.endsWith(name)) {
      assert(text.includes(from), `${name} の最初の状態が変わった`);
      text = text.replace(from, to);
    }
  return text;
};
(globalThis as Free).document = {
  querySelector: () => ({ src: "http://x/system.js" }),
};
(globalThis as Free).window ??= globalThis;
const { renderToStaticMarkup: html } = await import("react-dom/server"),
  { createElement: h } = await import("react");
const D = await load("@crdd/design/host"),
  { structureCSS } = await load("renderers/web/built-in/structure"),
  { published, shared } = await load("@product/appearance");
const f = () => {},
  N = ["a", "b", "c"].map((id) => ({ id, label: id }));
const tree = [{ id: "r", label: "R", children: [{ id: "k", label: "K" }] }],
  S = "data:image/png;base64,AA";
const op = N.map((x) => ({ ...x, supplement: "s" }));
const F = {
  "Text.*": (v) => (p) => h(D.Text, { variant: v, children: "x", ...p }),
  "Link.Primary": () => (p) => [
    h(D.Link, { key: 1, href: "#a", icon: "search", ...p }, "x"),
    h(D.Link, { key: 2, href: "javascript:1", icon: "search", ...p }, "x"),
    h(D.Link, { key: 3, href: "#a", disabled: true, reason: "r", ...p }, "x"),
  ],
  "Badge.*": (v) => (p) => h(D.Badge, { variant: v, ...p }, "x"),
  "Identifier.*": (v) => (p) =>
    h(D.Identifier, { variant: v, value: "A-1", ...p }),
  "Icon.*": (v) => (p) => h(D.Icon, { variant: v, icon: "search", ...p }),
  "Image.*": (v) => (p) => [
    h(D.Image, { key: 1, variant: v, src: S, alt: "a", ...p }),
    h(D.Image, { key: 2, variant: v, src: "", alt: "a", ...p }),
  ],
  "Avatar.*": (v) => (p) => [
    h(D.Avatar, { key: 1, variant: v, src: S, ...p }),
    h(D.Avatar, { key: 2, variant: v, initials: "YK", ...p }),
    h(D.Avatar, { key: 3, variant: v, ...p }),
    h(D.Avatar, { key: 4, variant: v, src: S, initials: "A", ...p }),
  ],
  "Button.*": (v) => (p) =>
    h(
      D.Button,
      {
        ...(v === "Toggle"
          ? { behavior: "Toggle", pressed: true, onPressedChange: f }
          : { variant: v.toLowerCase() }),
        ...p,
      },
      "x",
    ),
  "IconButton.*": (v) => (p) =>
    h(
      D.IconButton,
      {
        ...(v === "Toggle"
          ? { behavior: "Toggle", pressed: true, onPressedChange: f }
          : v === "Navigation"
            ? { behavior: v }
            : {}),
        label: "x",
        ...p,
      },
      h("i"),
    ),
  "SplitButton.Primary": () => (p) =>
    h(D.SplitButton, {
      label: "l",
      menuLabel: "m",
      items: [{ label: "a", disabled: false, run: f }],
      pressed: true,
      onPressedChange: f,
      pinned: true,
      ...p,
    }),
  "FormGroup.*": (v) => (p) =>
    h(D.FormGroup, { variant: v, label: "l", description: "d", ...p }, "x"),
  "FormField.Primary": () => (p) =>
    h(D.FormField, {
      label: "l",
      description: "d",
      error: "e",
      required: true,
      children: () => "x",
      ...p,
    }),
  "TextField.*": (v) => (p) =>
    h(D.TextField, { variant: v, label: "l", value: "v", onChange: f, ...p }),
  "TextArea.Primary": () => (p) => [
    h(D.TextArea, { key: 1, label: "l", value: "v", onChange: f, ...p }),
    h(D.TextArea, {
      key: 2,
      code: true,
      label: "l",
      value: "v",
      onChange: f,
      ...p,
    }),
  ],
  "Select.*": (v) => (p) =>
    h(D.Select, {
      variant: v,
      label: "l",
      value: "a",
      options: op,
      onChange: f,
      manage: f,
      pinned: true,
      ...p,
    }),
  "Checkbox.Primary": () => (p) =>
    [false, true].map((mixed) =>
      h(D.Checkbox, {
        key: String(mixed),
        label: "l",
        checked: true,
        mixed,
        onChange: f,
        description: "d",
        error: "e",
        ...p,
      }),
    ),
  "CheckboxGroup.Primary": () => (p) =>
    h(D.CheckboxGroup, {
      label: "l",
      options: N,
      value: ["a"],
      onChange: f,
      description: "d",
      error: "e",
      ...p,
    }),
  "RadioButton.Primary": () => (p) =>
    h(D.RadioButton, {
      name: "n",
      id: "a",
      label: "l",
      description: "d",
      checked: true,
      onChange: f,
      ...p,
    }),
  "RadioGroup.Primary": () => (p) =>
    h(D.RadioGroup, {
      label: "l",
      options: N.map((x) => ({ ...x, description: "d" })),
      value: "a",
      onChange: f,
      description: "d",
      error: "e",
      ...p,
    }),
  "SegmentedControl.*": (v) => (p) =>
    // 文字だけの項目と、図柄を渡した項目。
    [{}, { icon: "split" }].map((glyph, key) =>
      h(D.SegmentedControl, {
        key,
        variant: v,
        label: "l",
        options: N.map((x) => ({ ...x, ...glyph })),
        value: "a",
        onChange: f,
        ...p,
      }),
    ),
  "SplitSwitcher.Primary": () => (p) =>
    h(D.SplitSwitcher, {
      first: "l",
      second: "r",
      value: "Both",
      onChange: f,
      ...p,
    }),
  "DateField.*": (v) => (p) =>
    [true, false].map((required) =>
      h(D.DateField, {
        key: String(required),
        variant: v,
        region: "JST",
        label: "l",
        value:
          v === "Time"
            ? "10:00"
            : "2026-04-15T10:00".slice(0, v === "Date" ? 10 : 16),
        min:
          v === "Time"
            ? "09:00"
            : v === "Date"
              ? "2026-04-01"
              : "2026-04-15T09:00",
        // 選んだ値が、今日・現在時刻と同じときと、違うとき。
        today: required ? "2026-04-15" : "2026-04-10",
        now: required ? "10:00" : "09:41",
        onChange: f,
        error: "e",
        required,
        pinned: true,
        ...p,
      }),
    ),
  "Calendar.Primary": () => (p) =>
    h(D.Calendar, {
      label: "l",
      value: "2026-04-15",
      today: "2026-04-10",
      onChange: f,
      ...p,
    }),
  "TimePicker.Primary": () => (p) =>
    ["09:41", "10:00"].map((value) =>
      h(D.TimePicker, {
        key: value,
        label: "l",
        value,
        now: "09:41",
        onChange: f,
        ...p,
      }),
    ),
  "Tabs.Primary": () => (p) =>
    h(D.Tabs, {
      label: "l",
      value: "a",
      options: N.map((x) => ({ ...x, icon: "search" })),
      onChange: f,
      ...p,
    }),
  "SectionNavigation.Primary": () => (p) =>
    h(D.SectionNavigation, {
      label: "l",
      sections: [
        { id: "a", title: "t", content: "c" },
        { id: "b", title: "t", content: "c" },
      ],
      ...p,
    }),
  "TabPanel.Primary": () => (p) =>
    h(D.TabPanel, { panel: { name: "n", value: "a" }, ...p }, "x"),
  "MultiSelectionControl.Primary": () => (p) =>
    h(D.MultiSelectionControl, {
      pressed: true,
      count: 3,
      selectedCount: 1,
      onPressedChange: f,
      apply: f,
      ...p,
    }),
  "Count.Primary": () => (p) => h(D.Count, { value: 1, total: 2, ...p }),
  "Menu.Primary": () => (p) => h(D.Menu, p, "x"),
  "MenuItem.*": (v) => (p) =>
    h(
      D.MenuItem,
      {
        next: v === "Next" || undefined,
        icon: "search",
        supplement: "s",
        ...p,
      },
      "x",
    ),
  "ExpansionControl.Primary": () => (p) =>
    h(D.ExpansionControl, { label: "l", onExpand: f, onCollapse: f, ...p }),
  "ExpansionControl.Item": () => (p) => [
    h(D.ExpansionControl, { key: 1, variant: "Item", expanded: true, ...p }),
    h(D.ExpansionControl, {
      key: 2,
      variant: "Item",
      expanded: true,
      label: "l",
      onToggle: f,
      ...p,
    }),
  ],
  "ZoomControl.Primary": () => (p) =>
    h(D.ZoomControl, { value: 100, onChange: f, fit: f, ...p }),
  "Breadcrumb.Primary": () => (p) =>
    h(D.Breadcrumb, {
      parents: [
        { label: "a", href: "#a" },
        { label: "b", onSelect: f },
        { label: "c", href: "#c" },
        { label: "d", href: "javascript:1" },
      ],
      current: "x",
      ...p,
    }),
  "List.Primary": () => (p) => h(D.List, { label: "l", ...p }, "x"),
  "List.Section": () => (p) =>
    h(D.List, {
      variant: "Section",
      label: "l",
      sections: [
        {
          id: "a",
          name: "a",
          count: { shown: 1, total: 2 },
          expanded: true,
          onToggle: f,
          children: "x",
        },
      ],
      ...p,
    }),
  "ListItem.*": (v) => (p) =>
    h(D.ListItem, {
      variant: v,
      ...(v === "Detailed" ? { overline: "o" } : {}),
      title: "t",
      ...(v === "Compact" ? {} : { supporting: "s" }),
      leading: "l",
      trailing: "r",
      chevron: true,
      selected: true,
      ...(v === "Base" ? { children: "c" } : {}),
      ...p,
    }),
  "Table.Primary": () => (p) =>
    h(D.Table, {
      label: "l",
      headers: ["a"],
      rows: [{ id: "a", cells: ["b"] }],
      ...p,
    }),
  "Tree.Primary": () => (p) => [
    h(D.Tree, {
      key: 1,
      label: "l",
      items: tree,
      onSelect: f,
      defaultExpanded: ["r"],
      ...p,
    }),
    h(D.Tree, {
      key: 2,
      label: "l",
      variant: "Base",
      below: () => "b",
      items: tree,
      onSelect: f,
      defaultExpanded: ["r"],
      ...p,
    }),
  ],
  "Tree.*": (v) => (p) =>
    h(D.Tree, {
      variant: v,
      label: "l",
      items: tree,
      onSelect: f,
      defaultExpanded: ["r"],
      ...(v === "Rows" ? { header: "h", line: () => "x" } : {}),
      ...p,
    }),
  "TreeItem.*": (v) => (p) =>
    h(
      D.TreeItem,
      {
        variant: v,
        row: { id: "r", depth: 1, expandable: true, expanded: true },
        cells: ["c"],
        schedule: "s",
        below: "b",
        ...p,
      },
      "x",
    ),
  "TreeGrid.Primary": () => (p) =>
    h(D.TreeGrid, {
      label: "l",
      items: tree,
      defaultExpanded: ["r"],
      columns: [
        { id: "a", label: "a", render: () => "x" },
        { id: "b", label: "b", render: () => "y" },
      ],
      onSelect: f,
      ...p,
    }),
  "Board.Primary": () => (p) =>
    h(D.Board, {
      label: "l",
      narrowBelow: 1,
      lanes: [
        { id: "a", title: "a", items: ["x"] },
        { id: "b", title: "b", items: ["x"] },
      ],
      ...p,
    }),
  "BoardColumn.Primary": () => (p) =>
    h(D.BoardColumn, { title: "t", count: 1, collapsible: true, ...p }, "x"),
  "Timeline.Primary": () => (p) =>
    ["day", "week", "all"].map((unit) =>
      h(D.Timeline, {
        key: unit,
        label: "l",
        initialUnit: unit,
        defaultExpanded: ["n", "d", "m", "s"],
        items: ["n", "d", "m", "s"].map((id) => ({
          id,
          label: id,
          children: [{ id: `${id}c`, label: "c" }],
          ...{
            n: {},
            d: { end: 5 },
            m: { end: 5, milestone: true },
            s: { start: 3, end: 8 },
          }[id],
        })),
        onSelect: f,
        render: () => "x",
        today: 4,
        ...p,
      }),
    ),
  "TimelineBar.Primary": () => (p) =>
    [0, 1, 2, 3].map((i) =>
      h(D.TimelineBar, {
        key: i,
        start: [0.4, 0, 0.8, 0.2][i],
        end: [0.6, 0.1, 0.9, 0.8][i],
        window: [0.3, 0.7],
        startText: "s",
        endText: "e",
        ...p,
      }),
    ),
  "TimelineMarker.*": (v) => (p) =>
    [0, 1, 2].map((i) =>
      h(D.TimelineMarker, {
        key: i,
        variant: v,
        at: [0.5, 0, 1][i],
        window: [0.3, 0.7],
        dateText: "d",
        ...p,
      }),
    ),
  "StateView.Primary": () => (p) =>
    h(D.StateView, {
      kind: "Empty",
      message: "m",
      description: "d",
      icon: "i",
      action: "a",
      ...p,
    }),
  "ProgressBar.Primary": () => (p) => [
    h(D.ProgressBar, { key: 1, title: "t", total: 2, done: 1, ...p }),
    h(D.ProgressBar, { key: 2, title: "t", total: 0, done: null, ...p }),
  ],
  "BarChart.*": (v) => (p) =>
    [
      {},
      { thin: true },
      { orientation: "vertical" },
      { orientation: "vertical", thin: true },
      // 系列の間の区切りは、値のある系列が隣り合うときだけ描く。
      {
        series: [
          { id: "a", label: "a", color: "red" },
          { id: "b", label: "b", color: "blue" },
        ],
        data: [{ id: "x", label: "x", values: { a: 1, b: 1 } }],
      },
    ].map((x, i) =>
      h(D.BarChart, {
        key: i,
        variant: v,
        label: "l",
        series: [{ id: "a", label: "a", color: "red" }],
        data: [{ id: "x", label: "x", values: { a: 1 } }],
        axis: true,
        values: true,
        ...x,
        ...p,
      }),
    ),
  "LineChart.Primary": () => (p) =>
    h(D.LineChart, {
      label: "l",
      series: [{ id: "a", label: "a", color: "red" }],
      points: [
        { x: "1", values: { a: 1 } },
        { x: "2", values: { a: 2 } },
      ],
      ...p,
    }),
  "Dependency.Primary": () => (p) =>
    h(D.Dependency, {
      zoomTools: true,
      label: "l",
      items: N.map((x) => ({ ...x, meta: "m" })),
      edges: [["a", "b"]],
      selected: "a",
      onSelect: f,
      external: [{ id: "z", direction: "in", text: "t", go: f }],
      ...p,
    }),
  "DependencyNode.Primary": () => (p) =>
    h(D.DependencyNode, { label: "l", meta: "m", ...p }),
  "Legend.*": (v) => (p) => h(D.Legend, { variant: v, label: "l", ...p }, "x"),
  "LegendItem.*": (v) => (p) =>
    [false, true].map((active) =>
      h(D.LegendItem, {
        key: String(active),
        variant: v,
        label: "l",
        value: 1,
        active,
        ...p,
      }),
    ),
  "Indicator.Primary": () => (p) =>
    h(D.Indicator, { description: "d", ...p }, h("b")),
  "Frame.*": (v) => (p) => h(D.Frame, { variant: v, ...p }, "x"),
  "Container.*": (v) => (p) =>
    h(D.Container, { variant: v, header: "h", footer: "f", ...p }, "x"),
  "Divider.*": (v) => (p) => h(D.Divider, { variant: v, ...p }),
  "Splitter.*": (v) => (p) =>
    h(D.Splitter, {
      orientation: v,
      value: 50,
      onChange: f,
      label: "l",
      length: () => 1,
      ...p,
    }),
  "SplitView.Primary": () => (p) =>
    ["Horizontal", "Vertical"].flatMap((direction) =>
      [undefined, "Tabs", "DrillDown", "Stack"].map((method) =>
        h(
          D.SplitView,
          {
            key: `${direction} ${method}`,
            direction,
            regions: [{ name: "a" }, { name: "b", keep: true }, { name: "c" }],
            narrow: method && { method, active: 1, onChange: f },
            ...p,
          },
          "a",
          "b",
          "c",
        ),
      ),
    ),
  "Accordion.Primary": () => (p) =>
    ["Header", "Icon"].map((t) =>
      h(D.Accordion, {
        key: t,
        trigger: t,
        items: [
          {
            id: "a",
            title: "t",
            supplement: "s",
            count: 1,
            actions: "a",
            body: "b",
          },
        ],
        defaultExpanded: ["a"],
        ...p,
      }),
    ),
  "AccordionItem.Primary": () => (p) =>
    ["Header", "Icon"].map((t) =>
      h(
        D.AccordionItem,
        {
          key: t,
          trigger: t,
          title: "t",
          supplement: "s",
          count: 1,
          actions: "a",
          footer: "f",
          defaultExpanded: true,
          ...p,
        },
        "b",
      ),
    ),
  "TitleBar.Primary": () => (p) =>
    [true, false].map((narrow) =>
      h(D.TitleBar, {
        key: String(narrow),
        narrow,
        functions: { items: N, onSelect: f },
        leading: "l",
        trailing: "t",
        ...p,
      }),
    ),
  "FunctionBar.Primary": () => (p) =>
    h(D.FunctionBar, {
      logo: "l",
      items: [{ id: "a", label: "a", icon: "search" }],
      profile: "p",
      onSelect: f,
      ...p,
    }),
  "PageHeader.Primary": () => (p) =>
    [
      {},
      { narrow: true },
      { heading: true },
      { heading: true, narrow: true },
    ].map((x, i) =>
      h(D.PageHeader, {
        key: i,
        title: "t",
        views: "v",
        actions: "a",
        ...x,
        ...p,
      }),
    ),
  "FilterBar.Primary": () => (p) =>
    h(D.FilterBar, {
      value: "v",
      onChange: f,
      shown: 1,
      total: 2,
      label: "l",
      reset: f,
      actions: "a",
      ...p,
    }),
  "ToolBar.Primary": () => (p) =>
    h(D.ToolBar, { label: "l", groups: ["a", "b"], end: "e", ...p }),
  "CodeViewer.Primary": () => (p) =>
    [null, "", "a"].map((code, i) => h(D.CodeViewer, { key: i, code, ...p })),
  "CodeViewer.Line": () => (p) =>
    h(D.CodeViewer, {
      variant: "Line",
      code: "const a = 1 // b",
      language: "ts",
      ...p,
    }),
  "DiffViewer.*": (v) => (p) => [
    h(D.DiffViewer, {
      key: 1,
      variant: v,
      files: [
        {
          path: "a/b.ts",
          lines: [
            ["a", "b"],
            ["c", null],
          ],
        },
      ],
      reveal: f,
      header: "h",
      footer: "f",
      ...p,
    }),
    h(D.DiffViewer, { key: 2, variant: v, files: [], ...p }),
  ],
  "MarkdownViewer.Primary": () => (p) =>
    [
      null,
      "",
      "# a\n## b\n### c\n#### d\n##### e\n###### f\n\npara `code` [l](#a) [bad](javascript:x) ![i](x.png)\n\n![i]()\n\n- a\n\n|a|\n|-|\n|b|\n\n---\n\n<div>x</div>\n\n```ts\nx\n```\n\n```mermaid\ngraph LR\na --> b\n```\n\n```ts\n```\n\n```mermaid\nzz\n```\n",
    ].map((source, i) => h(D.MarkdownViewer, { key: i, source, ...p })),
  "ImageViewer.Primary": () => (p) =>
    ["Error", undefined].map((status, i) =>
      h(D.ImageViewer, {
        key: i,
        src: S,
        alt: "a",
        status,
        checker: true,
        ...p,
      }),
    ),
  "ExecutionMonitor.Primary": () => (p) => {
    const run = (key, state) => ({
      key,
      workspace: "w",
      task: { key: "t", display: "T" },
      attempt: { key: "a", display: "A" },
      title: "t",
      state,
      ai: "a",
      phase: "p",
      elapsed: "e",
    });
    // 幅の二つの構成のそれぞれで、取得の状態と、実行のない作業領域まで描く。
    return [false, true].flatMap((narrow) =>
      [
        { status: "Ready", runs: [run("1", "Running"), run("2", "Waiting")] },
        { status: "Ready", runs: [{ ...run("3", "Running"), workspace: "x" }] },
        { status: "Ready", runs: [] },
        { status: "Loading" },
        { status: "Failure" },
        { status: "Denied" },
      ].map((source, i) =>
        h(D.ExecutionMonitor, {
          key: `${narrow}${i}`,
          repository: "r",
          workspaces: ["w", "x"].map((key) => ({ key, name: key })),
          current: "w",
          narrow,
          note: "n",
          onOpen: f,
          source,
          ...p,
        }),
      ),
    );
  },
  "ChangedFileItem.*": (v) => (p) =>
    h(D.ChangedFileItem, {
      variant: v,
      kind: "Added",
      path: "a/b",
      lines: { added: 1, removed: 1 },
      selected: true,
      onSelect: f,
      trailing: "t",
      ...p,
    }),
  "CommitHistoryItem.*": (v) => (p) =>
    h(D.CommitHistoryItem, {
      variant: v,
      title: "t",
      author: "a",
      when: "w",
      id: "i",
      selected: true,
      onSelect: f,
      ...p,
    }),
  "AttentionItem.Primary": () => (p) =>
    ["Overdue", "Later"].map((due) =>
      h(D.AttentionItem, {
        key: due,
        due,
        deadline: "d",
        references: ["a", "b"],
        title: "t",
        supporting: "s",
        requester: "r",
        chevron: true,
        ...p,
      }),
    ),
  "WorkTreeItem.*": (v) => (p) =>
    ["Task", "Objective"].map((level) =>
      h(D.WorkTreeItem, {
        key: level,
        variant: v,
        level,
        name: "n",
        identifier: "i",
        prefix: "p",
        status: { label: "s", tone: "Success" },
        supplement: "s",
        ...p,
      }),
    ),
  "WorkCard.Primary": () => (p) =>
    h(D.WorkCard, {
      identifier: "i",
      name: "n",
      meta: "m",
      attention: "a",
      selected: true,
      onSelect: f,
      ...p,
    }),
  "WorkDependencyItem.Primary": () => (p) =>
    [1, null].map((done) =>
      h(D.WorkDependencyItem, {
        key: String(done),
        identifier: "i",
        name: "n",
        status: { label: "s", tone: "Success" },
        count: "c",
        attention: "a",
        progress: { title: "t", done, total: 2 },
        ...p,
      }),
    ),
  "Application.Base": () => (p) =>
    h(
      D.Application,
      { variant: "Base", titleBar: "t", functionBar: "f", ...p },
      "x",
    ),
  "Application.Workbench": () => (p) =>
    [true, false].map((narrow) =>
      h(
        D.Application,
        {
          key: String(narrow),
          narrow,
          variant: "Workbench",
          titleBarContent: { leading: "l", trailing: "t" },
          functionBarContent: {
            items: [{ id: "a", label: "a", icon: "search" }],
            secondary: [{ id: "b", label: "b", icon: "search" }],
            profile: { id: "p", label: "p", content: h("i") },
            onSelect: f,
          },
          ...p,
        },
        "x",
      ),
    ),
  "MainContent.Base": () => (p) =>
    [
      {},
      { narrow: true },
      { heading: true },
      { heading: true, narrow: true },
    ].map((x, i) =>
      h(
        D.MainContent,
        {
          key: i,
          title: "h",
          views: "v",
          actions: "a",
          filter: "f",
          ...x,
          ...p,
        },
        "x",
      ),
    ),
  "Dialog.Primary": () => (p) =>
    h(D.Dialog, { title: "t", cancel: f, ...p }, "x"),
  "Popover.Primary": () => (p) =>
    h(D.Popover, {
      label: "l",
      trigger: () => "t",
      children: () => "x",
      pinned: true,
      ...p,
    }),
  "MessageArea.Primary": () => (p) =>
    h(D.MessageArea, {
      requests: [{ id: "a", kind: "k" }],
      kinds: [{ kind: "k", priority: "Low", level: 0, modal: false }],
      children: () => "x",
      onElapsed: f,
      ...p,
    }),
  "Toast.Primary": () => (p) =>
    h(D.Toast, { onClose: f, icon: "check", action: () => "b", ...p }, "x"),
  "Tooltip.Primary": () => (p) =>
    h(D.Tooltip, { label: "l", children: () => "x", ...p }),
};
// この描画では現れない部分。表示の後の処理・条件で描くもので、別の試験か実描画で確かめる。
// 画像の読込後、狭い幅の Board、表示範囲の外・範囲をまたぐ帯・日付のない Timeline は、見本と実画面の比較で描画を確かめる。
const later = {
  "ImageViewer.Primary": ["Picture"],
  "Board.Primary": ["Column.Disclosure"],
  // 狭い幅の対話の中だけで使う。
  "DateField.Date": ["Dialog", "Cancel"],
  "DateField.Time": ["Dialog", "ShortClock"],
  "DateField.DateTime": ["Dialog", "ShortClock"],
  "Timeline.Primary": [
    "Unset",
    "Bar.Outside",
    "Bar.Notch",
    "Marker.Outside",
    "MilestoneMarker.Outside",
  ],
};
/** 公開しているが、どう使っても描かない場所。部位が別の Variant か使う側にない入力でだけ描かれるものと、大きさの方式を構成が決めているため効かない固定の幅。定義を直して減ったときも、ここへ足りないときも試験が知らせる。 */
const idle: readonly string[] = [
  "Select.Primary Value.Container.Width",
  "Select.Compact Value.Container.Width",
  "Select.Plain Label",
  "Select.Plain Value.Container.Width",
  "ListItem.Base Overline",
  "ListItem.Primary Overline",
  "ListItem.Compact Overline",
  "ListItem.Compact SupportingText",
  "BarChart.Grouped ThinBar.Height",
  "CheckboxGroup.Primary Item.Description",
  "CheckboxGroup.Primary Item.Message",
  "DateField.Date Calendar.Container.Width",
  "DateField.Date Calendar.Year.Value.Container.Width",
  "DateField.Date Calendar.Month.Value.Container.Width",
  "DateField.DateTime Calendar.Container.Width",
  "DateField.DateTime Calendar.Year.Value.Container.Width",
  "DateField.DateTime Calendar.Month.Value.Container.Width",
  "Calendar.Primary Year.Value.Container.Width",
  "Calendar.Primary Month.Value.Container.Width",
  "Board.Primary Column.Title.Container.Width",
  "BoardColumn.Primary Title.Container.Width",
  "Timeline.Primary NameWidth.Container.Width",
  "Dependency.Primary Direction.Value.Container.Width",
  "Dependency.Primary Direction.ManageItem",
  "Dependency.Primary Zoom.Scale.Value.Container.Width",
  "Dependency.Primary Zoom.Scale.ManageItem",
  "ZoomControl.Primary Scale.Value.Container.Width",
  "ZoomControl.Primary Scale.ManageItem",
  "SplitView.Primary BackButton.Container.Width",
  "ExecutionMonitor.Primary Row.Overline",
  "ExecutionMonitor.Primary NarrowRow.Overline",
  "ChangedFileItem.Primary Overline",
  "CommitHistoryItem.Primary Row.Overline",
  // 一段の表示は、二段のための件名・補足の欄を使わない。
  "ChangedFileItem.Compact Title",
  "ChangedFileItem.Compact SupportingText",
  "ChangedFileItem.Compact Overline",
  "ChangedFileItem.Compact FileName.Container.Width",
  "ChangedFileItem.Compact Folder.Container.Width",
  "CommitHistoryItem.Compact Row.Title",
  "CommitHistoryItem.Compact Row.SupportingText",
  "CommitHistoryItem.Compact Row.Overline",
  // 表示切替は図柄だけ、時間軸の切替は文字だけで示す。
  "SplitSwitcher.Primary Choices.Label",
  "SplitSwitcher.Primary Choices.CurrentLabel",
  "Timeline.Primary Unit.Glyph",
  "Timeline.Primary NameWidth.Glyph",
];
// 描画の計算だけを持つ Variant（スクロールバーは送る領域の根へ値を渡す）。
const none = new Set(["ScrollBar.Vertical", "ScrollBar.Horizontal"]);
const draw = (make) => {
  let out = "";
  for (const fold of [0, 2]) {
    globalThis.fold = fold;
    out += html(h("div", null, make));
  }
  return out;
};
const quiet = (run) => {
  const old = console.error,
    said = [];
  console.error = (...a) => said.push(a.join(" "));
  try {
    return [run(), said];
  } finally {
    console.error = old;
  }
};
const covered = (list, path) =>
  list.some((k) => path === k || path.startsWith(`${k}.`));
const each = entriesOf(published)
  .flatMap(([o, vs]) =>
    Object.keys(vs).map((v) => [
      `${o}.${v}`,
      (F[`${o}.${v}`] ?? F[`${o}.*`])?.(v),
    ]),
  )
  .filter(([ref]) => !none.has(ref));
test("すべての部品・Variant に確かめる描画がある", () =>
  assert.deepEqual(
    each.filter(([, m]) => !m).map(([ref]) => ref),
    [],
  ));
/** 同時には効かない置き方の指定。並びから外さない指定、片側ずつの辺、基準点からのずれを分けて渡す。 */
const ways = [[], ["Left", "Top"], ["Right", "Bottom"], ["X", "Y"]],
  loose = new Set(ways.flat());
test("公開した寸法・変形・重なり順・透明度・動きの属性がすべて描画へ届く", () => {
  const missing = [];
  let total = 0;
  for (const way of ways)
    for (const [ref, make] of each) {
      const input = {},
        ids = [];
      let n = 1000;
      const plant = (path, v) => {
        let o = input;
        for (const k of path.slice(0, -1)) o = o[k] ??= {};
        o[path.at(-1)] = v;
      };
      const walk = (of, pre, hidden) => {
        const [o, v] = of.split("."),
          t = published[o][v];
        for (const [path, p] of entriesOf(t.a)) {
          if (covered(hidden, path)) continue;
          const full = [...pre, ...path.split(".")];
          if (/^Container\.(Width|Height)Mode$/.test(path))
            plant(full, "Fixed");
          const name = path.slice(path.lastIndexOf(".") + 1);
          if (path === "Container.Position" && way.length)
            plant(full, "Absolute");
          if (path === "Motion.Target") plant(full, movable);
          if (
            !(
              p.t === "dimension" ||
              p.t === "order" ||
              p.t === "duration" ||
              /^(Opacity|Rotate|Scale[XY])$/.test(name)
            ) ||
            p.g ||
            (path.startsWith("Container.") && loose.has(name)
              ? !way.includes(name)
              : way.length)
          )
            continue;
          for (const s of p.s ?? [""]) {
            const value = ++n;
            ids.push([value, [...full, ...(s ? [s] : [])].join(".")]);
            if (p.t !== "dimension") {
              plant(
                s ? [...full, s] : full,
                p.t === "order"
                  ? value
                  : p.t === "duration"
                    ? { value, unit: "ms" }
                    : Number(`0.${value}1`),
              );
              continue;
            }
            // 直接の寸法を受けない属性もあるため、どの寸法も受ける Token の ID で見分ける。
            const token = `Semantic.Base.Probe.N${value}`;
            if (!shared.dimension.includes(token)) shared.dimension.push(token);
            plant(s ? [...full, s] : full, token);
          }
        }
        for (const [part, [to]] of entriesOf(t.u ?? {}))
          if (!hidden.includes(part))
            walk(
              to,
              [...pre, part],
              [
                ...(t.x?.[part] ?? []),
                ...hidden
                  .filter((k) => k.startsWith(`${part}.`))
                  .map((k) => k.slice(part.length + 1)),
              ],
            );
      };
      walk(ref, [], []);
      const [plain] = quiet(() => draw(make({}))),
        /** 計算が読む属性は、値そのものを描かない。大きさの違う共通の値で、描画が変わることを確かめる。 */
        counted = (path: string) =>
          !/(?:^|\.)(?:Text|Container|Plane|Motion|Presence)\./.test(path) &&
          ["L2", "L9"].some((step) => {
            const one = path
              .split(".")
              .reduceRight(
                (v, k) => ({ [k]: v }),
                `Semantic.Base.Spacing.${step}.Size` as Free,
              );
            return quiet(() => draw(make({ appearance: one })))[0] !== plain;
          });
      const [out] = quiet(() => draw(make({ appearance: input }))),
        seen = new Set(
          [
            ...out.matchAll(
              /\(--Semantic-Base-Probe-N(\d{4,})|z-index:(\d{4,})|0\.(\d{4,})1(?=[;" d])|:(\d{4,})ms/g,
            ),
          ].map((m) => +(m[1] ?? m[2] ?? m[3] ?? m[4])),
        );
      total += ids.length;
      missing.push(
        ...ids
          .filter(
            ([value, path]) =>
              !seen.has(value) &&
              !covered(later[ref] ?? [], path) &&
              !counted(path),
          )
          .map(([, path]) => `${ref} ${path}`),
      );
    }
  // 部位の全体が描かれないときは、部位の名前だけにまとめる。
  assert.deepEqual(
    [
      ...new Set(
        missing.map((x) =>
          x.endsWith(" Container.Width") || x.endsWith(".Container.Width")
            ? missing.includes(x.replace(/Width$/, "Height"))
              ? x.replace(/\.Container\.Width$/, "")
              : x
            : x,
        ),
      ),
    ]
      .filter((x, _, all) => !all.some((k) => k !== x && x.startsWith(`${k}.`)))
      .sort(),
    idle.toSorted(),
  );
  assert(total > 5000, String(total));
});
/** 部品の根が描く属性。大きさ・重なり・透明度のうち、置き方や動きの指定がなくても描くもので代表する。 */
const rooted = ["Plane.Opacity", "Container.ScaleY", "Container.ZIndex"];
/** 枝ごとに描いて、根に共通の属性が一度ずつ届かないところを挙げる。枝は、確かめる描画が並びで返す一つずつ。 */
const uneven = (ref, make) => {
  const found = [];
  const [o, v] = ref.split(".");
  for (const path of rooted)
    for (const state of published[o][v].a[path]
      ? (published[o][v].a[path].s ?? [""])
      : []) {
      const full = [...path.split("."), ...(state ? [state] : [])],
        value = path.endsWith("ZIndex") ? 7351 : 0.7351,
        appearance = full.reduceRight((v, k) => ({ [k]: v }), value as Free),
        branches = [make({ appearance })].flat(3);
      branches.forEach((el, i) => {
        const [out] = quiet(() => html(h("div", null, el))),
          // 状態どうしの追従は同じ要素の中で起きるため、値の数ではなく要素の数で数える。
          n = (out.match(/<[^>]*>/g) ?? []).filter((x) =>
            x.includes(String(value)),
          ).length;
        if (n !== 1) found.push(`${ref} ${full.join(".")} 枝${i} ${n}か所`);
      });
    }
  return found;
};
test("根に共通の属性は、描画のどの枝でも一度だけ届く", () => {
  const found = each.flatMap(([ref, make]) => uneven(ref, make));
  assert.deepEqual(found, []);
  // 構成で描く部品の状態ごとの透明度も、根に置いた部品の根へ届く。
  assert.deepEqual(published.WorkCard.Primary.a["Plane.Opacity"].s, [
    "Default",
    "Disabled",
  ]);
  // 枝を一つ切るか、二重に渡すと、どの枝かを示して見つける。ほかの枝が届いていても通さない。
  const make = F["TimelineBar.Primary"](),
    cut = (p) => [make(p)[0], make({})[1], make(p)[2]],
    twice = (p) =>
      make(p).map((x, i) => (i === 2 ? h("div", null, x, make(p)[i]) : x));
  assert.deepEqual(
    [cut, twice].map((m) =>
      uneven("TimelineBar.Primary", m).filter((x) => x.includes("Opacity")),
    ),
    [
      ["TimelineBar.Primary Plane.Opacity 枝1 0か所"],
      ["TimelineBar.Primary Plane.Opacity 枝2 2か所"],
    ],
  );
});
test("積み上げの溝は、系列の合計の位置から残りだけに描く", () => {
  // 縦は上端から描くため、溝の長さから引く割合が、系列の合計の位置にあたる。
  for (const [orientation, edge] of [
    ["horizontal", /[;"]left:([^;"]+)/],
    ["vertical", /[;"]block-size:calc\(100% - 0px - ([^;")]+)\)/],
  ] as const) {
    const [out] = quiet(() =>
        html(
          h(D.BarChart, {
            variant: "Stacked",
            orientation,
            label: "l",
            track: true,
            series: [
              { id: "a", label: "a", color: "red" },
              { id: "b", label: "b", color: "blue" },
            ],
            data: [
              { id: "x", label: "x", values: { a: 1, b: 1 } },
              { id: "y", label: "y", values: { a: 3, b: 1 } },
            ],
          }),
        ),
      ),
      rest = [...out.matchAll(/<[^>]*bar-chart-rest[^>]*>/g)].map(
        ([x]) => x.match(edge)?.[1],
      );
    // 合計は2と4、目盛りの上限は切り上げた5。
    assert.deepEqual(rest, ["40%", "80%"]);
  }
});
test("棒の凡例は、0件・絞り込み・並べ替えでも、同じ系列の棒と同じ色・同じ順になる", () => {
  const all = ["a", "b", "c", "d"],
    draw = (ids: readonly string[], values: Record<string, number>) => {
      const [out] = quiet(() =>
        html(
          h(D.BarChart, {
            variant: "PercentStacked",
            orientation: "horizontal",
            label: "l",
            domain: all,
            series: ids.map((id) => ({ id, label: id })),
            data: [{ id: "x", label: "x", values }],
            legend: ({ colors }) =>
              colors.map((c) =>
                h(D.LegendItem, {
                  variant: "Square",
                  key: c.id,
                  label: c.label,
                  value: values[c.id],
                  color: c.color,
                  onSelect: () => {},
                }),
              ),
          }),
        ),
      );
      return {
        bars: [...out.matchAll(/<[^>]*bar-chart-paint[^>]*>/g)].map(
          ([x]) => /[;"]background:([^;"]+)/.exec(x)?.[1],
        ),
        marks: [...out.matchAll(/<[^>]*legend-item-marker[^>]*>/g)].map(
          ([x]) => /[;"]color:([^;"]+)/.exec(x)?.[1],
        ),
      };
    },
    values = { a: 3, b: 0, c: 2, d: 1 },
    first = draw(all, values);
  assert.equal(new Set(first.marks).size, 4);
  assert.deepEqual(first.bars, first.marks);
  const color = (id: string) => first.marks[all.indexOf(id)];
  for (const [ids, next] of [
    // 0件が入れ替わる。
    [all, { a: 0, b: 4, c: 2, d: 1 }],
    // 並べ替える。
    [["d", "b", "a", "c"], values],
    // 絞り込む。
    [["c", "a"], values],
  ] as const) {
    const { bars, marks } = draw(ids, next);
    assert.deepEqual(marks, ids.map(color));
    assert.deepEqual(bars, marks);
  }
});
test("範囲外の期間・期限・節目では、親と子の透明度がそれぞれの要素に一度ずつ当たる", () => {
  const appearance = {
    Plane: { Opacity: 0.51 },
    Outside: { Plane: { Opacity: 0.52 } },
  };
  for (const ref of [
    "TimelineBar.Primary",
    "TimelineMarker.Primary",
    "TimelineMarker.Milestone",
  ]) {
    const [, v] = ref.split("."),
      [inside, ...rest] = (F[ref] ?? F["TimelineMarker.*"])(v)({
        appearance,
      }).map((x) => quiet(() => html(x))[0]);
    assert(inside.includes("0.51") && !inside.includes("0.52"), inside);
    const outside = rest.slice(0, 2);
    assert.equal(outside.length, 2);
    for (const x of outside)
      assert.match(x, /^<div [^>]*0\.51[^>]*><span [^>]*0\.52[^>]*>/, ref);
  }
});
test("根に置いた部品が描く属性は、その部品へ渡り、別の要素へ出ない", async () => {
  const { logical } = await load("registry/logical"),
    { must } = await load("contracts/must"),
    { apply } = await load("renderers/web/appearance"),
    { connected: web } = await load("renderers/web/compiler");
  const wrong = [];
  let total = 0;
  for (const node of logical.nodes.values()) {
    if (!node.root) continue;
    const base = logical.nodes.get(must(node.uses.get(node.root)));
    for (const x of node.slots.values()) {
      const y = base.slots.get(x.path);
      if (!y || x.property !== "Opacity" || x.path !== "Plane.Opacity")
        continue;
      total++;
      const own = web.at(node, x),
        to = web.at(base, y);
      assert(own.common || own.handed);
      assert.equal(own.local, to.local);
      const states = Object.keys(x.cells),
        value = states[0]
          ? Object.fromEntries(states.map((k) => [k, 0.25]))
          : 0.25,
        got = apply(
          node.owner,
          node.variant,
          { Plane: { Opacity: value } },
          "crdd/default",
        );
      if (
        JSON.stringify(got.part(node.root, "along")?.Plane?.Opacity) !==
          JSON.stringify(value) ||
        got.style
      )
        wrong.push(`${node.owner}.${node.variant}`);
    }
  }
  assert.deepEqual(wrong, []);
  assert(total > 0);
});
test("部品の根の大きさの方式が、すべての Variant で届く", () => {
  const missing = [];
  for (const [ref, make] of each) {
    const [o, v] = ref.split(".");
    for (const side of ["Width", "Height"])
      if (published[o][v].a[`Container.${side}Mode`])
        for (const mode of ["Hug", "Fill"]) {
          const [out] = quiet(() =>
              draw(
                make({ appearance: { Container: { [`${side}Mode`]: mode } } }),
              ),
            ),
            [plain] = quiet(() => draw(make({})));
          const mark = `data-${side.toLowerCase()}="${mode}"`,
            count = (x) => x.split(mark).length,
            // 描画の根。確かめる描画は、一つの枠の中に置く。
            heads = [
              make({ appearance: { Container: { [`${side}Mode`]: mode } } }),
            ]
              .flat(3)
              .map(
                (x) =>
                  /<(?!link)[^>]*>/.exec(quiet(() => html(x))[0])?.[0] ?? "",
              );
          // 標準が同じ方式の部品は、指定しても変わらない。
          if (
            count(out) <= count(plain) &&
            !heads.every((x) => x.includes(mark))
          )
            missing.push(`${ref} ${side} ${mode}`);
        }
  }
  assert.deepEqual(missing, []);
});
test("公開していない部位への指定は知らせ、描画へ渡さない", () => {
  const make = F["WorkCard.Primary"](),
    [out, said] = quiet(() =>
      draw(
        make({
          appearance: { Card: { Header: { Container: { Gap: "L9" } } } },
        }),
      ),
    ),
    [plain] = quiet(() => draw(make({})));
  assert(
    said.some((x) =>
      x.includes("WorkCard / Primary の appearance.Card.Header"),
    ),
    said.join(),
  );
  assert.equal(out, plain);
});
test("Work Dependency Item が決めた Progress Bar の初期値は、不正な外部値では消えず、0・指定の解除とも区別する", () => {
  const make = F["WorkDependencyItem.Primary"](),
    at = (appearance?: Free) => quiet(() => draw(make({ appearance }))),
    of = (part: string, name: string, value: unknown) =>
      at({ Progress: { [part]: { [name]: value } } }),
    [plain, silent] = at();
  assert.deepEqual(silent, []);
  for (const part of ["Value", "Track"]) {
    assert.equal(of(part, "MinWidth", undefined)[0], plain, part);
    const [zero, calm] = of(part, "MinWidth", 0);
    assert.notEqual(zero, plain, part);
    assert.deepEqual(calm, [], part);
    const [moved] = of(part, "MinWidth", { value: 40, unit: "%" });
    assert.notEqual(moved, plain, part);
    assert.notEqual(moved, zero, part);
    for (const wrong of ["broken", { value: 40, unit: "pt" }, null]) {
      const [out, said] = of(part, "MinWidth", wrong);
      assert.equal(out, plain, `${part} ${JSON.stringify(wrong)}`);
      assert(
        said.some((x) => x.includes(`Progress.${part}.MinWidth：対応しない値`)),
        said.join(),
      );
    }
    // 隣の正しい指定は、不正な値と一緒に捨てない。
    const [both] = at({
      Progress: {
        Value: { MinWidth: part === "Value" ? "broken" : 0 },
        Track: { MinWidth: part === "Track" ? "broken" : 0 },
      },
    });
    assert.equal(
      both,
      of(part === "Value" ? "Track" : "Value", "MinWidth", 0)[0],
    );
  }
  // 描かない見出しは、受け取らない。
  const [out, said] = of("Title", "FontSize", 0);
  assert.equal(out, plain);
  assert(said.length > 0);
});
test("中身のない領域は描かない（0 は描く）", () => {
  for (const empty of ["", [], true, false, null, undefined]) {
    assert(
      !html(h(D.Container, { header: empty, footer: empty }, "x")).includes(
        "container-header",
      ),
      String(empty),
    );
    assert(
      !html(
        h(D.PageHeader, { title: "t", views: empty, actions: empty }),
      ).match(/page-header-(?:views|actions)/),
      String(empty),
    );
    assert(
      !/accordion-item-(supplement|count|actions)/.test(
        html(
          h(
            D.AccordionItem,
            { title: "t", supplement: empty, count: empty, actions: empty },
            "x",
          ),
        ),
      ),
      String(empty),
    );
  }
  for (const empty of ["", [], false, null])
    assert(
      !html(
        h(D.FilterBar, {
          value: "",
          onChange: f,
          shown: 1,
          total: 2,
          label: "l",
          actions: empty,
        }),
      ).includes("divider"),
      String(empty),
    );
  const chart = (label) =>
    h(D.BarChart, {
      variant: "Primary",
      label: "l",
      series: [{ id: "a", label: "a", color: "red" }],
      data: [{ id: "x", label, values: { a: 1 } }],
    });
  for (const empty of ["", null])
    for (const [name, node, mark] of [
      [
        "ChangedFileItem",
        h(D.ChangedFileItem, {
          kind: "Added",
          path: "a/b",
          selected: true,
          onSelect: f,
          trailing: empty,
        }),
        "list-item-trailing",
      ],
      [
        "FunctionBar",
        h(D.FunctionBar, { items: [], profile: empty, onSelect: f }),
        '"grow"',
      ],
      ["BarChart", chart(empty), "bar-chart-label"],
      [
        "LegendItem",
        h(D.LegendItem, { variant: "Square", label: "l", value: empty }),
        "legend-item-value-spot",
      ],
      [
        "WorkDependencyItem",
        h(D.WorkDependencyItem, {
          identifier: "i",
          name: "n",
          status: { label: "s", tone: "Success" },
          count: empty,
        }),
        "work-dependency-item-count",
      ],
    ] as [string, Free, string][])
      assert(!html(node).includes(mark), `${name} ${empty}`);
  assert(html(h(D.Container, { header: 0 }, "x")).includes("container-header"));
  assert(
    html(h(D.AccordionItem, { title: "t", count: 0 }, "x")).includes(
      "accordion-item-count",
    ),
  );
});
test("太さの入力より appearance が優先し、閉じた項目の正しい指定を誤りにしない", () => {
  const bold = html(h(D.Text, { weight: "Bold" }, "x")),
    both = html(
      h(
        D.Text,
        {
          weight: "Bold",
          appearance: {
            Text: { FontWeight: "Semantic.Base.Typography.Regular.FontWeight" },
          },
        },
        "x",
      ),
    );
  assert(
    bold.includes('data-kind-weight="bold"') &&
      !both.includes("data-kind-weight") &&
      both.includes("Typography-Regular-FontWeight"),
    both,
  );
  const [, said] = quiet(() =>
    html(
      h(
        D.AccordionItem,
        {
          title: "t",
          appearance: {
            Region: {
              Content: {
                Container: { Scroll: "Vertical", Scrollbar: "Always" },
              },
            },
          },
        },
        "x",
      ),
    ),
  );
  assert.deepEqual(said, []);
});
test("Form Field の中の入力欄と Text Area は、部品自身の寸法だけで大きさを決める", () => {
  const field = (appearance) =>
    quiet(() =>
      html(
        h(D.FormField, {
          label: "l",
          children: () =>
            h(D.DateField, { label: "l", value: "", onChange: f, appearance }),
        }),
      ),
    )[0];
  const fixed = {
    Input: {
      Container: { WidthMode: "Fixed", Width: { value: 40, unit: "%" } },
    },
  };
  assert.equal(field(fixed), field(undefined));
  for (const mode of ["Fill", "Hug"])
    assert.equal(
      field({ ...fixed, Container: { WidthMode: mode } }),
      field({ Container: { WidthMode: mode } }),
    );
  // 文字の部品（Text）の大きさがテーマで変わっても、入力欄へは届かない。
  const words = published.Text.BodyLarge.a["Container.WidthMode"],
    area = (appearance) =>
      quiet(() =>
        html(
          h(D.TextArea, { label: "l", value: "v", onChange: f, appearance }),
        ),
      )[0];
  const kept = { ...words },
    before = [undefined, { Container: { WidthMode: "Fill" } }].map(area);
  try {
    delete words.n;
    words.k = "Hug";
    assert(
      html(h(D.Text, { variant: "BodyLarge", appearance: {} }, "x")).includes(
        'data-width="Hug"',
      ),
    );
    assert.deepEqual(
      [undefined, { Container: { WidthMode: "Fill" } }].map(area),
      before,
    );
  } finally {
    for (const k of Object.keys(words)) delete words[k];
    Object.assign(words, kept);
  }
});
test("閉じた項目の本文は、指定した高さ・余白を持たない", () => {
  const [out, said] = quiet(() =>
    html(
      h(
        D.AccordionItem,
        {
          title: "t",
          appearance: {
            Region: {
              Content: {
                Container: {
                  HeightMode: "Fixed",
                  Height: { value: 9, unit: "px" },
                  MinHeight: { value: 5, unit: "%" },
                  PaddingBlock: "L9",
                },
              },
            },
          },
        },
        "x",
      ),
    ),
  );
  // 閉じた本文は、指定を持っていても並びから外れる。
  const body = /<[^>]*data-visibility="Collapsed"[^>]*>/.exec(out)?.[0] ?? "";
  assert.match(body, /block-size:9px/);
  assert.equal(out.split("L9").length, body.split("L9").length, out);
  assert.match(
    structureCSS,
    /\[data-visibility=Collapsed\]\{display:none!important\}/,
  );
  assert.deepEqual(said, []);
});
test("計算が使えない値を指定したときは、理由を知らせ、標準の値で計算する", async () => {
  const { apply } = await load("renderers/web/appearance"),
    at = (appearance?: Free) =>
      apply("Board", "Primary", appearance, "crdd/default").styles([
        "Column.MinWidth",
      ]);
  const token = "Semantic.Base.Probe.Unmeasured";
  shared.dimension.push(token);
  try {
    const [got, said] = quiet(() => at({ Column: { MinWidth: token } }));
    assert.deepEqual(got, at());
    assert.equal(typeof got.Column.MinWidth, "number");
    assert(
      said.some((x) => x.includes("標準の値で描く")),
      said.join(),
    );
  } finally {
    shared.dimension.pop();
  }
});
test("大きさの方式だけを指定した根は、寸法の標準の値で描き、ほかの値を足さない", () => {
  const drawn = (Container: Free) =>
      html(
        h(D.Divider, { variant: "Vertical", appearance: { Container } }),
      ).match(/style="([^"]*)"/)[1],
    size =
      "block-size:var(--Semantic-Components-Divider-Vertical-Container-Height)";
  assert(drawn({ HeightMode: "Fixed" }).includes(size));
  assert(!/block-size|height:/.test(drawn({ ZIndex: 3 })));
});
