# Tokenの移行の対応表

- 関連する変更: [CHG-000083](../change.md)
- 設計: [Tokenと構成定義の整理](token-and-composition.md)
- 状態: 設計候補。人のレビュー待ち。

`Tokens/Base/layout.tokens.json` の225件と、条件・テーマ・方針のファイルにあった値の移行先を残す。
値は変更前と同じである。

## 件数

| 処置 | 件数 |
|---|---:|
| 部品の定義へ移した | 129 |
| 共通の役割の値にした | 31 |
| 共通の役割を新設した | 25 |
| 不要として除いた | 22 |
| 各部品の定義へ分けた | 10 |
| CSSの直接参照を移した | 6 |
| 既存の共通の役割へ寄せた | 2 |
| 計 | 225 |

共通の役割は78件から105件になった。
増えた27件は、部品が直接読んでいた値のための25件と、複数の文字の役割が一緒に使っていた行高の2件（`Typography.Compact.LineHeight`・`Typography.Title.LineHeight`）である。
行高の2件は、表では「共通の役割の値にした」に数えている。

## 参照のなかった28件の確かめ方

部品の定義と共通の役割から参照のない28件は、変更前の一式の写しで値を実際に変え、作り直した全ページの計算後の見た目を比べた。
幅は1440と390、テーマはDefaultを使った。

| 区分 | 件数 | 結果 | 処置 |
|---|---:|---|---|
| 不要 | 22 | 部品・画面の描画は変わらなかった。`display`・`item`・`row-indent` は値の見本ページの表示だけが変わった | 除いた。値の見本ページは共通の役割を直接示す形に直した |
| 未接続 | 6 | CSSが変数を直接読んでおり、定義と利用関係に現れなかった | 読んでいた部品の属性か、共通の役割へ接続した |
| 意図的な予約 | 0 | 予約として残す記録は見つからなかった | なし |

## 伝播

一つの値を変えたときに一緒に変わる範囲は、次の規則で保った。

- 複数の部品が同じ意味で使っていた値は、共通の役割の値を変えると、変更前と同じ部品が一緒に変わる。
- 各部品へ分けた値は、部品ごとに変わる。
  変更前は一緒に変わっていたが、同時に変える決まりがなかったものである。
- 条件による値は、値の持ち主と一緒に移した。
  条件で変わる部品と値は変更前と同じである。

## layout.tokens.json の対応

「参照元」は、変更前に値を読んでいた役割と部品の定義である。
CSSからの参照は、移行先の判断に関わるものだけを書いた。

| 旧キー | 値 | 条件 | 参照元 | 移行先 | 所有者 | 理由 |
|---|---|---|---|---|---|---|
| `space.l1` | 2px | — | 役割 `Spacing.L1.Size` | `Base.Spacing.L1.Size` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `space.l2` | 4px | — | 役割 `Spacing.L2.Size` | `Base.Spacing.L2.Size` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `space.l3` | 6px | — | 役割 `Spacing.L3.Size` | `Base.Spacing.L3.Size` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `space.l4` | 8px | — | 役割 `Spacing.L4.Size` | `Base.Spacing.L4.Size` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `space.l5` | 10px | — | 役割 `Spacing.L5.Size` | `Base.Spacing.L5.Size` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `space.l6` | 12px | — | 役割 `Spacing.L6.Size` | `Base.Spacing.L6.Size` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `space.l7` | 14px | — | 役割 `Spacing.L7.Size` | `Base.Spacing.L7.Size` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `space.l8` | 16px | — | 役割 `Spacing.L8.Size` | `Base.Spacing.L8.Size` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `space.l9` | 20px | — | 役割 `Spacing.L9.Size` | `Base.Spacing.L9.Size` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `space.strip-y` | 5px | — | Container | 定義内の `Value.5px` | Container | 一つの部品だけが使う |
| `space.dependency-node-x` | 12px | — | DependencyNode | 定義内の `Value.12px` | DependencyNode | 一つの部品だけが使う |
| `space.dependency-node-y` | 7px | — | DependencyNode | 定義内の `Value.7px` | DependencyNode | 一つの部品だけが使う |
| `space.dependency-node-gap` | 3px | — | DependencyNode | 定義内の `Value.3px` | DependencyNode | 一つの部品だけが使う |
| `space.legend-gap` | 6px | — | LegendItem | 定義内の `Value.6px` | LegendItem | 一つの部品だけが使う |
| `space.state-y` | 16px | — | StateView | 定義内の `Value.16px` | StateView | 一つの部品だけが使う |
| `space.state-x` | 16px | — | StateView | 定義内の `Value.16px` | StateView | 一つの部品だけが使う |
| `space.dialog-x` | 20px | — | Dialog | 定義内の `Value.20px` | Dialog | 一つの部品だけが使う |
| `space.segment-x` | 10px | — | SegmentedControl | 定義内の `Value.10px` | SegmentedControl | 一つの部品だけが使う |
| `space.segment-compact-x` | 6px | — | SegmentedControl | 定義内の `Value.6px` | SegmentedControl | 一つの部品だけが使う |
| `space.segment-inset` | 2px | — | Breadcrumb、SegmentedControl | 定義内の `Value.2px` | Breadcrumb、SegmentedControl | 値が等しいだけで、一緒に変える決まりがない |
| `space.segment-gap` | 2px | — | SegmentedControl | 定義内の `Value.2px` | SegmentedControl | 一つの部品だけが使う |
| `space.frame-x` | 20px | narrow 12px | Application、TitleBar | `Base.Structural.Frame.PaddingInline` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.frame-y` | 20px | narrow 12px | Application | `Base.Structural.Frame.PaddingBlock` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.panel-gap-x` | 20px | — | MainContent | 定義内の `Value.20px` | MainContent | 一つの部品だけが使う |
| `space.panel-x` | 16px | narrow 12px | AccordionItem、Container、FormGroup、MarkdownViewer | `Base.Structural.Panel.PaddingInline` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.panel-y` | 20px | narrow 12px | Dialog、MarkdownViewer | `Base.Structural.Panel.PaddingBlock` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.section-y` | 14px | — | MainContent、MarkdownViewer | 定義内の `Value.14px` | MainContent、MarkdownViewer | 値が等しいだけで、一緒に変える決まりがない |
| `space.card-x` | 16px | narrow 12px | FormGroup | 定義内の `Value.16px` | FormGroup | 一つの部品だけが使う |
| `space.work-meta-gap` | 1px | — | WorkTreeItem | 定義内の `Value.1px` | WorkTreeItem | 一つの部品だけが使う |
| `space.card-compact-x` | 10px | — | BoardColumn | 定義内の `Value.10px` | BoardColumn | 一つの部品だけが使う |
| `space.card-y` | 10px | — | BoardColumn、FormGroup | 定義内の `Value.10px` | BoardColumn、FormGroup | 値が等しいだけで、一緒に変える決まりがない |
| `space.hint-edge` | 5px | — | Tooltip | 定義内の `Value.5px` | Tooltip | 一つの部品だけが使う |
| `space.popover-x` | 5px | — | Popover | 定義内の `Value.5px` | Popover | 一つの部品だけが使う |
| `space.popover-y` | 5px | — | Popover | 定義内の `Value.5px` | Popover | 一つの部品だけが使う |
| `space.field-x` | 8px | — | DateField、Select、TextArea、TextField | `Base.Interactive.Field.PaddingInline` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.compact-field-x` | 4px | — | Select | 定義内の `Value.4px` | Select | 一つの部品だけが使う |
| `space.tight-gap` | 4px | — | Breadcrumb、CheckboxGroup、DateField、ExpansionControl、FormField、FormGroup、Legend、LegendItem、List、Menu、RadioGroup、Select、TreeGrid、TreeItem、WorkCard、ZoomControl | `Base.Structural.Tight.Gap` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.band-gap` | 4px | — | Title BarとExecution MonitorのCSS | `TitleBar.Primary.Narrow.Gap`・`.Narrow.PaddingInline`、`ExecutionMonitor.Primary.Narrow.Gap`（`Base.Spacing.L2.Size`） | TitleBar・ExecutionMonitor | CSSだけが直接読んでいた。読んでいた所の持ち主へ移した |
| `space.monitor-x` | 4px | — | Execution MonitorのCSS | `ExecutionMonitor.Primary.Narrow.PaddingInline`（`Base.Spacing.L2.Size`） | ExecutionMonitor | CSSだけが直接読んでいた。読んでいた所の持ち主へ移した |
| `space.rail-y` | 8px | — | FunctionBar | 定義内の `Value.8px` | FunctionBar | 一つの部品だけが使う |
| `space.evidence-y` | 16px | — | 場面の見本のCSS | 見本のCSSの値 | UI-000021の見本 | CSSだけが直接読んでいた。読んでいた所の持ち主へ移した |
| `space.cell-x` | 8px | — | Checkbox、CheckboxGroup、CodeViewer、Dependency、DiffViewer、MarkdownViewer、RadioButton、RadioGroup、Select、Table、Tabs、Timeline、TreeGrid、TreeItem | `Base.Structural.Cell.PaddingInline` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.cell-y` | 4px | — | Board、ChangedFileItem、Checkbox、CodeViewer、Dependency、DiffViewer、MarkdownViewer、RadioButton、Select、Table、Tabs、TextArea、Timeline、TreeGrid、TreeItem | `Base.Structural.Cell.PaddingBlock` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.control-gap` | 8px | — | BarChart、Board、BoardColumn、Checkbox、Dependency、Link、ListItem、MarkdownViewer、MenuItem、PageHeader、RadioButton、StateView、Tabs、TextField、Timeline、ToolBar | `Base.Interactive.Control.Gap` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.row-indent` | 2px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `space.code-x` | 14px | — | CodeViewer、DiffViewer、MarkdownViewer | `Base.Structural.Code.PaddingInline` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.hunk-y` | 5px | — | DiffViewer、Tooltip | 定義内の `Value.5px` | DiffViewer、Tooltip | 値が等しいだけで、一緒に変える決まりがない |
| `space.button` | 8px | — | Button | 定義内の `Value.8px` | Button | 一つの部品だけが使う |
| `space.icon-button` | 8px | — | IconButton | 定義内の `Value.8px` | IconButton | 一つの部品だけが使う |
| `space.nav-button` | 12px | — | IconButton | 定義内の `Value.12px` | IconButton | 一つの部品だけが使う |
| `space.nav-marker-offset` | 6px | — | IconButton | 定義内の `Value.6px` | IconButton | 一つの部品だけが使う |
| `space.split-main` | 8px | — | SplitButton | 定義内の `Value.8px` | SplitButton | 一つの部品だけが使う |
| `space.button-x` | 10px | — | MenuItem、Tooltip | 定義内の `Value.10px` | MenuItem、Tooltip | 値が等しいだけで、一緒に変える決まりがない |
| `space.summary-x` | 12px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `space.summary-y` | 9px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `space.dense-action` | 7px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `space.badge-y` | 1px | — | Badge | 定義内の `Value.1px` | Badge | 一つの部品だけが使う |
| `space.badge-x` | 6px | — | Badge | 定義内の `Value.6px` | Badge | 一つの部品だけが使う |
| `space.badge-filled-y` | 2px | — | Badge | 定義内の `Value.2px` | Badge | 一つの部品だけが使う |
| `space.badge-filled-x` | 7px | — | Badge | 定義内の `Value.7px` | Badge | 一つの部品だけが使う |
| `space.badge-gap` | 6px | — | Badge | 定義内の `Value.6px` | Badge | 一つの部品だけが使う |
| `space.tab-icon-gap` | 6px | — | Tabs | 定義内の `Value.6px` | Tabs | 一つの部品だけが使う |
| `space.section-tab-gap` | 12px | — | Tabs | 定義内の `Value.12px` | Tabs | 一つの部品だけが使う |
| `space.tab-x` | 10px | — | Tabs | 定義内の `Value.10px` | Tabs | 一つの部品だけが使う |
| `space.tab-y` | 4px | — | Tabs | 定義内の `Value.4px` | Tabs | 一つの部品だけが使う |
| `space.tab-gap` | 6px | — | Tabs | 定義内の `Value.6px` | Tabs | 一つの部品だけが使う |
| `space.item-x` | 12px | — | List、ListItem | `Base.Interactive.Item.PaddingInline` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.item-y` | 8px | — | List、ListItem | `Base.Interactive.Item.PaddingBlock` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `space.item-detailed-x` | 6px | — | ListItem | 定義内の `Value.6px` | ListItem | 一つの部品だけが使う |
| `space.item-detailed-y` | 7px | — | ListItem | 定義内の `Value.7px` | ListItem | 一つの部品だけが使う |
| `space.item-detailed-gap` | 3px | — | ListItem | 定義内の `Value.3px` | ListItem | 一つの部品だけが使う |
| `space.section-indent` | 24px | — | List | 定義内の `Value.24px` | List | 一つの部品だけが使う |
| `space.file-x` | 10px | — | ChangedFileItem | 定義内の `Value.10px` | ChangedFileItem | 一つの部品だけが使う |
| `size.period-radius` | 3px | — | ProgressBar、TimelineBar | 定義内の `Value.3px` | ProgressBar、TimelineBar | 値が等しいだけで、一緒に変える決まりがない |
| `size.tree-indent` | 16px | — | TreeItem | 定義内の `Value.16px` | TreeItem | 一つの部品だけが使う |
| `size.tree-toggle` | 24px | — | TreeItem | 定義内の `Value.24px` | TreeItem | 一つの部品だけが使う |
| `size.tree-row` | 39px | — | TreeGrid、TreeItem | `Base.Structural.TreeRow.Height` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `size.work-meta-line` | 21px | — | WorkTreeItem | 定義内の `Value.21px` | WorkTreeItem | 一つの部品だけが使う |
| `size.work-progress` | 84px | — | WorkDependencyItem | 定義内の `Value.84px` | WorkDependencyItem | 一つの部品だけが使う |
| `size.work-status` | 80px | — | WorkDependencyItem | 定義内の `Value.80px` | WorkDependencyItem | 一つの部品だけが使う |
| `size.work-value` | 82px | — | WorkDependencyItem | 定義内の `Value.82px` | WorkDependencyItem | 一つの部品だけが使う |
| `size.work-attention` | 66px | — | WorkDependencyItem | 定義内の `Value.66px` | WorkDependencyItem | 一つの部品だけが使う |
| `size.work-name-min` | 160px | — | WorkDependencyItem | 定義内の `Value.160px` | WorkDependencyItem | 一つの部品だけが使う |
| `size.timeline-row` | 50px | — | TreeItem | 定義内の `Value.50px` | TreeItem | 一つの部品だけが使う |
| `size.timeline-axis` | 46px | — | Timeline | 定義内の `Value.46px` | Timeline | 一つの部品だけが使う |
| `size.timeline-mark` | 9px | — | TimelineMarker | 定義内の `Value.9px` | TimelineMarker | 一つの部品だけが使う |
| `size.timeline-bar-min` | 7px | — | TimelineBar | 定義内の `Value.7px` | TimelineBar | 一つの部品だけが使う |
| `size.timeline-tick-min` | 24px | — | Timeline | 定義内の `Value.24px` | Timeline | 一つの部品だけが使う |
| `size.timeline-week` | 18px | — | Timeline | 定義内の `Value.18px` | Timeline | 一つの部品だけが使う |
| `size.board-column` | 216px | — | Board | 定義内の `Value.216px` | Board | 一つの部品だけが使う |
| `size.dependency-node-width` | 212px | — | Dependency | 定義内の `Value.212px` | Dependency | 一つの部品だけが使う |
| `size.dependency-node-height` | 80px | — | Dependency | 定義内の `Value.80px` | Dependency | 一つの部品だけが使う |
| `size.dependency-edge` | 2px | — | Dependency | 定義内の `Value.2px` | Dependency | 一つの部品だけが使う |
| `size.dependency-edge-highlight` | 3px | — | Dependency | 定義内の `Value.3px` | Dependency | 一つの部品だけが使う |
| `size.legend-square` | 10px | — | LegendItem | 定義内の `Value.10px` | LegendItem | 一つの部品だけが使う |
| `size.legend-circle` | 8px | — | LegendItem | 定義内の `Value.8px` | LegendItem | 一つの部品だけが使う |
| `size.legend-line` | 16px | — | LegendItem | 定義内の `Value.16px` | LegendItem | 一つの部品だけが使う |
| `size.legend-radius` | 2px | — | LegendItem | 定義内の `Value.2px` | LegendItem | 一つの部品だけが使う |
| `size.chart-line` | 2px | — | LegendItem、LineChart | `Base.Data.Line.Width` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `size.chart-line-highlight` | 3px | — | LegendItem、LineChart | `Base.Data.LineHighlight.Width` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `size.chart-point` | 4px | — | LineChart | 定義内の `Value.4px` | LineChart | 一つの部品だけが使う |
| `size.bar-radius` | 2px | — | BarChart | 定義内の `Value.2px` | BarChart | 一つの部品だけが使う |
| `size.row-min` | 32px | coarse 44px | Breadcrumb、ListItem、TreeItem | `Base.Interactive.Row.MinHeight` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `size.commit-lane` | 14px | — | CommitHistoryItem | 定義内の `Value.14px` | CommitHistoryItem | 一つの部品だけが使う |
| `size.commit-node` | 8px | — | CommitHistoryItem | 定義内の `Value.8px` | CommitHistoryItem | 一つの部品だけが使う |
| `size.row-action` | 34px | coarse 44px | MenuItem、選択の行の共通CSS（`.choice`） | `Base.Interactive.RowAction.Height` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `size.control` | 36px | coarse 44px | 役割 `Interactive.Control.Height` | `Base.Interactive.Control.Height` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `size.segment-compact` | 30px | coarse 44px | SegmentedControl | 定義内の `Value.30px` | SegmentedControl | 一つの部品だけが使う |
| `size.segment-radius` | 4px | — | SegmentedControl | 定義内の `Value.4px` | SegmentedControl | 一つの部品だけが使う |
| `size.tab-indicator` | 2px | — | Tabs | 定義内の `Value.2px` | Tabs | 一つの部品だけが使う |
| `size.section-tab` | 38px | — | Tabs | 定義内の `Value.38px` | Tabs | 一つの部品だけが使う |
| `size.icon-xxsmall` | 12px | — | Icon | 定義内の `Value.12px` | Icon | 一つの部品だけが使う |
| `size.icon-xsmall` | 16px | — | Icon | 定義内の `Value.16px` | Icon | 一つの部品だけが使う |
| `size.icon-small` | 20px | — | Icon | 定義内の `Value.20px` | Icon | 一つの部品だけが使う |
| `size.icon-medium` | 24px | — | Icon | 定義内の `Value.24px` | Icon | 一つの部品だけが使う |
| `size.icon-large` | 32px | — | Icon | 定義内の `Value.32px` | Icon | 一つの部品だけが使う |
| `size.icon-xlarge` | 40px | — | Icon | 定義内の `Value.40px` | Icon | 一つの部品だけが使う |
| `size.icon-xxlarge` | 48px | — | Icon | 定義内の `Value.48px` | Icon | 一つの部品だけが使う |
| `size.marker` | 3px | — | List、ListItem、TreeItem | `Base.Interactive.Marker.Width` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `size.card-marker` | 4px | — | Container | 定義内の `Value.4px` | Container | 一つの部品だけが使う |
| `size.card-selected-line` | 2px | — | Container | 定義内の `Value.2px` | Container | 一つの部品だけが使う |
| `size.card-marker-offset` | 1px | — | Container | 定義内の `Value.1px` | Container | 一つの部品だけが使う |
| `size.rail-marker` | 3px | — | IconButton、MarkdownViewer | 定義内の `Value.3px` | IconButton、MarkdownViewer | 値が等しいだけで、一緒に変える決まりがない |
| `size.stroke` | 1px | — | 役割 `Structural.Divider.Width`、FunctionBar、Indicator、TitleBar | `Base.Structural.Divider.Width` | 共通の役割 | 同じ値の持ち主を役割と部品が共有していた |
| `size.focus-width` | 2px | — | 役割 `Interactive.Focus.Width` | `Base.Interactive.Focus.Width` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `size.region-min-width` | 276px | — | 役割 `Structural.Region.MinWidth` | `Base.Structural.Region.MinWidth` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `size.region-min-height` | 280px | — | 役割 `Structural.Region.MinHeight` | `Base.Structural.Region.MinHeight` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `size.header-height` | 60px | — | PageHeader | 定義内の `Value.60px` | PageHeader | 一つの部品だけが使う |
| `size.bar-height` | 48px | — | TitleBar | 定義内の `Value.48px` | TitleBar | 一つの部品だけが使う |
| `size.rail-width` | 56px | — | FunctionBar | 定義内の `Value.56px` | FunctionBar | 一つの部品だけが使う |
| `size.arrow-area` | 30px | — | SplitButton | 定義内の `Value.30px` | SplitButton | 一つの部品だけが使う |
| `size.indicator` | 13px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `size.long-input` | 64px | — | TextArea | 定義内の `Value.64px` | TextArea | 一つの部品だけが使う |
| `size.check` | 16px | — | Checkbox、RadioButton | `Base.Interactive.Check.Size` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `size.bar-thin` | 7px | — | BarChart | 定義内の `Value.7px` | BarChart | 一つの部品だけが使う |
| `size.bar` | 9px | — | BarChart | 定義内の `Value.9px` | BarChart | 一つの部品だけが使う |
| `size.progress` | 9px | — | ProgressBar | 定義内の `Value.9px` | ProgressBar | 一つの部品だけが使う |
| `size.grip` | 4px | — | Splitter | 定義内の `Value.4px` | Splitter | 一つの部品だけが使う |
| `size.badge-radius` | 3px | — | Badge | 定義内の `Value.3px` | Badge | 一つの部品だけが使う |
| `size.badge-mark` | 8px | — | Badge | 定義内の `Value.8px` | Badge | 一つの部品だけが使う |
| `size.badge-mark-radius` | 4px | — | Badge | 定義内の `Value.4px` | Badge | 一つの部品だけが使う |
| `size.indicator-mark` | 8px | — | Indicator | 定義内の `Value.8px` | Indicator | 一つの部品だけが使う |
| `size.indicator-mark-radius` | 4px | — | Indicator | 定義内の `Value.4px` | Indicator | 一つの部品だけが使う |
| `size.handle` | 48px | — | Splitter | 定義内の `Value.48px` | Splitter | 一つの部品だけが使う |
| `size.grip-radius` | 2px | — | Splitter | 定義内の `Value.2px` | Splitter | 一つの部品だけが使う |
| `size.split-hit` | 20px | — | Splitter | 定義内の `Value.20px` | Splitter | 一つの部品だけが使う |
| `size.split-band` | 10px | — | Splitter | 定義内の `Value.10px` | Splitter | 一つの部品だけが使う |
| `size.period` | 12px | — | TimelineBar | 定義内の `Value.12px` | TimelineBar | 一つの部品だけが使う |
| `size.avatar-small` | 24px | — | Avatar | 定義内の `Value.24px` | Avatar | 一つの部品だけが使う |
| `size.avatar-medium` | 32px | — | Avatar | 定義内の `Value.32px` | Avatar | 一つの部品だけが使う |
| `size.avatar-large` | 40px | — | Avatar | 定義内の `Value.40px` | Avatar | 一つの部品だけが使う |
| `size.avatar-xlarge` | 48px | — | Avatar | 定義内の `Value.48px` | Avatar | 一つの部品だけが使う |
| `size.avatar-border` | 2px | — | Avatar | 定義内の `Value.2px` | Avatar | 一つの部品だけが使う |
| `size.focus-offset` | 2px | — | 役割 `Interactive.Focus.Offset` | `Base.Interactive.Focus.Offset` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `size.focus-inset` | -2px | — | 役割 `Interactive.FocusInset.Offset` | `Base.Interactive.FocusInset.Offset` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `size.tree-focus-inset` | -3px | — | TreeItem | 定義内の `Value.-3px` | TreeItem | 一つの部品だけが使う |
| `size.progress-track` | 48px | — | ProgressBar | 定義内の `Value.48px` | ProgressBar | 一つの部品だけが使う |
| `size.dependency-dot` | 1px | — | Dependency | 定義内の `Value.1px` | Dependency | 一つの部品だけが使う |
| `size.dependency-grid` | 17px | — | Dependency | 定義内の `Value.17px` | Dependency | 一つの部品だけが使う |
| `size.timeline-notch` | 7px | — | TimelineBar | 定義内の `Value.7px` | TimelineBar | 一つの部品だけが使う |
| `size.tooltip-max` | 360px | — | Tooltip | 定義内の `Value.360px` | Tooltip | 一つの部品だけが使う |
| `size.bar-axis` | 40px | — | BarChart | 定義内の `Value.40px` | BarChart | 一つの部品だけが使う |
| `size.bar-tick` | 18px | — | BarChart | 定義内の `Value.18px` | BarChart | 一つの部品だけが使う |
| `size.bar-chart-height` | 160px | — | BarChart | 定義内の `Value.160px` | BarChart | 一つの部品だけが使う |
| `size.checker` | 16px | — | ImageViewer | 定義内の `Value.16px` | ImageViewer | 一つの部品だけが使う |
| `size.tree-toggle-hit` | 28px | — | TreeItem | 定義内の `Value.28px` | TreeItem | 一つの部品だけが使う |
| `size.popover-min` | 145px | — | Popover | 定義内の `Value.145px` | Popover | 一つの部品だけが使う |
| `size.popover-max` | 340px | — | Popover | 定義内の `Value.340px` | Popover | 一つの部品だけが使う |
| `size.legend-arrow` | 6px | — | LegendItem | 定義内の `Value.6px` | LegendItem | 一つの部品だけが使う |
| `size.legend-arrow-half` | 4px | — | LegendItem | 定義内の `Value.4px` | LegendItem | 一つの部品だけが使う |
| `size.legend-arrow-shift` | -1px | — | LegendItem | 定義内の `Value.-1px` | LegendItem | 一つの部品だけが使う |
| `size.signature` | 32px | — | FunctionBar | 定義内の `Value.32px` | FunctionBar | 一つの部品だけが使う |
| `text.control-label` | text.navの参照 | narrow text.metaの参照 | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.bar-meta` | text.metaの参照 | narrow text.microの参照 | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.page-title` | 20px | narrow 16px | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.overview-title` | 22px | narrow 18px | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.admin-title` | 19px | narrow 16px | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.detail-title` | 19px | narrow 17px | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.overlay-title` | 18px | narrow 16px | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.work-title` | 20px | narrow 17px | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.pane-title` | 17px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.metric` | 24px | narrow 19px | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.prose` | 14px | narrow 13px | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.micro` | 11px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.subheading` | 15px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.scale-xxsmall` | 12px | — | 役割 `Typography.XXSmall.FontSize` | `Base.Typography.XXSmall.FontSize` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.scale-xsmall` | 13px | — | 役割 `Typography.XSmall.FontSize` | `Base.Typography.XSmall.FontSize` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.scale-small` | 14px | — | 役割 `Typography.Small.FontSize` | `Base.Typography.Small.FontSize` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.scale-medium` | 16px | — | 役割 `Typography.Medium.FontSize` | `Base.Typography.Medium.FontSize` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.scale-large` | 18px | narrow 17px | 役割 `Typography.Large.FontSize` | `Base.Typography.Large.FontSize` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.scale-xlarge` | 20px | narrow 18px | 役割 `Typography.XLarge.FontSize` | `Base.Typography.XLarge.FontSize` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.scale-xxlarge` | 24px | narrow 20px | 役割 `Typography.XXLarge.FontSize` | `Base.Typography.XXLarge.FontSize` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.display-line` | 1.35 | — | 役割 `Typography.XXLarge.LineHeight` | `Base.Typography.XXLarge.LineHeight` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.compact-line` | 1.55 | — | 役割 `Typography.XXSmall.LineHeight`、役割 `Typography.XSmall.LineHeight`、役割 `Typography.Medium.LineHeight` | `Base.Typography.Compact.LineHeight` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.prose-line` | 1.85 | — | MarkdownViewer | 定義内の `Value.1.85` | MarkdownViewer | 一つの部品だけが使う |
| `text.brief-line` | 1.7 | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.title-line` | 1.4 | — | 役割 `Typography.Large.LineHeight`、役割 `Typography.XLarge.LineHeight` | `Base.Typography.Title.LineHeight` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.heavy` | 900 | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.meta` | 12px | — | `small`要素の標準の文字のCSS | `Base.Typography.XXSmall.FontSize` | 共通の役割 | CSSだけが直接読んでいた。読んでいた所の持ち主へ移した |
| `text.nav` | 13px | — | Breadcrumb、DiffViewer、MenuItem、Tabs、TitleBar、Tooltip | `Base.Typography.Control.FontSize` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `text.body` | 14px | — | Container、MenuItem | `Base.Typography.Body.FontSize` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `text.item` | 16px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.section` | 18px | — | Page Headerのタイトルと、場面の見本のCSS | `PageHeader.Primary.Title.FontSize`（18px）と、見本のCSSの値 | PageHeader、UI-000021の見本 | CSSだけが直接読んでいた。読んでいた所の持ち主へ移した |
| `text.page` | 24px | — | 場面の見本のCSS | 見本のCSSの値 | UI-000021の見本 | CSSだけが直接読んでいた。読んでいた所の持ち主へ移した |
| `text.display` | 30px | — | なし | なし | なし | 参照がない。値を変えても部品と画面の描画は変わらない |
| `text.leading` | 1.65 | — | 役割 `Typography.Small.LineHeight`、Badge、Dialog | `Base.Typography.Small.LineHeight` | 共通の役割 | 同じ値の持ち主を役割と部品が共有していた |
| `text.reading` | 1.65 | — | DiffViewer | 定義内の `Value.1.65` | DiffViewer | 一つの部品だけが使う |
| `text.list` | 1.45 | — | ListItem | 定義内の `Value.1.45` | ListItem | 一つの部品だけが使う |
| `text.medium` | 500 | — | 役割 `Typography.Medium.FontWeight` | `Base.Typography.Medium.FontWeight` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.strong` | 600 | — | 役割 `Typography.Semibold.FontWeight` | `Base.Typography.Semibold.FontWeight` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.leading-title` | 1.5 | — | AccordionItem、Container、Tooltip | `Base.Typography.Heading.LineHeight` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `text.heading` | 700 | — | 役割 `Typography.Bold.FontWeight` | `Base.Typography.Bold.FontWeight` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.code` | Consolas・monospace | — | 役割 `Typography.Mono.FontFamily` | `Base.Typography.Mono.FontFamily` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.code-size` | 13px | — | CodeViewer、DiffViewer | `Base.Typography.Code.FontSize` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `text.regular` | 400 | — | 役割 `Typography.Regular.FontWeight` | `Base.Typography.Regular.FontWeight` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `text.date-line` | 1.2 | — | Timeline | 定義内の `Value.1.2` | Timeline | 一つの部品だけが使う |
| `line.solid` | solid | — | Button、CheckboxGroup、DateField、Dialog、ExecutionMonitor、FormGroup、Frame、Popover、RadioGroup、SegmentedControl、Select、SplitButton、TextArea、TextField、Tooltip | 定義内の `Value.Solid` | Button、CheckboxGroup、DateField、Dialog、ExecutionMonitor、FormGroup、Frame、Popover、RadioGroup、SegmentedControl、Select、SplitButton、TextArea、TextField、Tooltip | 値の種類の別名で、共通に変える意味を持たない |
| `line.dashed` | dashed | — | Timeline | 定義内の `Value.Dashed` | Timeline | 一つの部品だけが使う |
| `effect.option-disabled` | 0.55 | — | SegmentedControl | 定義内の `Value.0.55` | SegmentedControl | 一つの部品だけが使う |
| `effect.none` | 0 | — | ExecutionMonitor、IconButton、Select | 定義内の `Value.0` | ExecutionMonitor、IconButton、Select | 値の種類の別名で、共通に変える意味を持たない |
| `effect.current-hover` | 0.1 | — | ExecutionMonitor、IconButton、Select | `Base.Interactive.CurrentHover.Opacity` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `effect.current-press` | 0.15 | — | ExecutionMonitor、IconButton、Select | `Base.Interactive.CurrentPress.Opacity` | 共通の役割（新設） | 同じ意味で使う値の持ち主を、役割として示した |
| `effect.disabled` | 0.52 | — | 役割 `Interactive.Disabled.Opacity` | `Base.Interactive.Disabled.Opacity` | 共通の役割 | 役割が値を直接持つため、中継を除いた |
| `effect.visible` | 1 | — | Button、Checkbox、Container、DateField、Frame、IconButton、MenuItem、RadioButton、SegmentedControl、Select、SplitButton、TextArea、TextField | 定義内の `Value.1` | Button、Checkbox、Container、DateField、Frame、IconButton、MenuItem、RadioButton、SegmentedControl、Select、SplitButton、TextArea、TextField | 値の種類の別名で、共通に変える意味を持たない |
| `effect.divider` | 0.55 | — | SplitButton | 定義内の `Value.0.55` | SplitButton | 一つの部品だけが使う |

## テーマとブランドのファイルにあった値

| 旧キー | 移行先 | 所有者 |
|---|---|---|
| `radius.panel` | `Base.Structural.Surface.Radius` | 各テーマ（必須） |
| `radius.control` | `Base.Interactive.Control.Radius` | 各テーマ（必須） |
| `radius.floating` | `Base.Structural.Floating.Radius` | 各テーマ（必須） |
| `blur.backdrop` | `Base.Structural.Backdrop.Blur` | 各テーマ（必須） |
| `shadow.surface` | `Base.Structural.Surface.Shadow` | 各テーマ（必須） |
| `shadow.floating` | `Base.Structural.Floating.Shadow` | 各テーマ（必須） |
| `brand.family` | `Base.Typography.Sans.FontFamily` | 各ブランド（必須） |
| `brand.mark` | 変更なし | 各ブランド |
| `radius.logo` | `FunctionBar.Primary.Logo.Radius` の `Value.6px` | FunctionBar（全テーマで同じ値だった） |
| `radius.thumb` | `ScrollBar` のつまみの角丸の `Value.6px` | ScrollBar（全テーマで同じ値だった） |
| `size.scroll-bar` | `ScrollBar` の太さの `Value.8px`。Cosmos 6px・Holographic 4pxは、部品のIDへのテーマの差 | ScrollBar、差は各テーマ |
| `shadow.card-hover` | `Container.Card.Plane.Shadow.Hover` の `Value.None`。Holographicだけ、部品のIDへのテーマの差 | Container、差はテーマ |

## 方針と条件のファイルにあった項目

| 旧項目 | 移行先 |
|---|---|
| `roles.ts` の78件 | `Tokens/semantic-base.tokens.json`。型、値か参照、用途、同時に変える理由、条件、分類を役割ごとに持つ |
| `policy.ts` の `sizes` | UIの `definition.ts` の `sizes` |
| `policy.ts` の `key` | 役割 `Data.Primary.Color` の `key` |
| `policy.ts` の `spacing` | 役割の群 `Spacing` の `steps` |
| `policy.ts` の `groups` | 役割の群または役割の `group`。名前と表示順は同じファイルの `groups`。分類を書いていない役割は「未分類」に出す |
| `policy.ts` の `contrasts` | 同じファイルの `contrasts` |
| `policy.ts` の `featured` | `Samples/stage.ts`。評価の組のどれかを選ぶ |
| `policy.ts` の `stage` | `Samples/stage.ts`。透過を合成する基準の面だけは、役割の `canvas` に分けた |
| `Conditions/conditions.json` | UIの `definition.ts` の `conditions` |
| `Conditions/narrow.tokens.json`・`coarse.tokens.json` | 値の持ち主の条件つきの値 |
| `Tokens/uses.ts` | `CMP-000034/uses.ts`。公開名は `@ui/Standard/Text/uses` |
