# 利用関係と採用版の移行の対応表

- 関連する変更: [CHG-000083](../change.md)
- 設計: [Tokenと構成定義の整理](token-and-composition.md)
- 状態: 移行当時の記録。`adopted.json` と `adopt` は2026-12-28に廃止した。
  この表から復元できない旧記録は[検証記録](../Evidence/261228_adopted-relations.md)に残した。

変更前は、部品の定義書の「構成部品」と、UI・SCRの `usage.json` に利用先と版を手で書いていた。
今は、利用関係を定義から求め、採用した版だけを `adopted.json` に残す。

## 件数

| 対象 | 変更前 | 今 | 説明 |
|---|---:|---:|---|
| 部品どうしの組 | 164 | 169 | 164件はすべて引き継いだ。5件は、一覧に載っていなかった既存の利用が見えるようになった |
| 共通枠（UI-000021） | 12 | 12 | 同じ |
| 画面の直接利用（SCR-000021） | 24 | 24 | 同じ |
| 共通枠と画面の和集合 | 32 | 32 | 重複はIcon、IconButton、Select、Frame |

164件の内訳は、構成154、共有4、継承3、構成と共有2、継承と構成1である。
種類ごとに数えると、今の169件は構成157、継承7、共有8になる。

## 新しく見えた5件

| 利用側 | 利用先 | 種類 | 変更前の実装 |
|---|---|---|---|
| Image | Frame | 継承 | 枠の寸法と角丸を受け継いでいた |
| Divider | Frame | 継承 | 線の長さを受け継いでいた |
| SplitView | Frame | 継承 | 領域の寸法を受け継いでいた |
| MenuItem | Button | 共有 | 押す操作の見た目のCSSを共有していた |
| DiffViewer | CodeViewer | 共有 | 行の描き方を共有していた |

2026-12-27に、利用者の承認を受けて、5件を既存実装の記録としてUI-000024の `adopted.json` に加えた。
版と種類は、現在の定義から求めた値である。
この記録は実際に使っている事実を示すもので、共有という関係の設計上の妥当性を認めたものではない。
共有の妥当性は別途検討する。

`adopt` は利用側ごとに書くため、同じ利用側の既存の7件にも種類を書き足す。
承認の範囲は5件なので、今回は `adopt` を使わず、同じ書式の処理で5件だけを加えた。
既存の記録は変えていない。
加えた後の `relations` は差がなく、終了値0を返す。

## 種類の分け方

| 種類 | 意味 | 例 |
|---|---|---|
| 継承 | 利用先の属性と描画を土台にする | ChangedFileItem → ListItem |
| 構成 | 部位として利用先を置く | WorkCard → Container |
| 共有 | 描画せず、内部の計算やCSSだけを使う | TreeGrid → Tree |
| 共通枠 | 画面が、UIの共通枠の中へ本文を差し込む | SCR-000021 → UI-000021 |

指示書が挙げた8件は次のとおり分けた。

| 旧記録 | 今 |
|---|---|
| Identifier・Badge → Text | 継承 |
| ChangedFileItem → ListItem | 継承。描画でもListItemそのものを土台に使うため、別の部位としては数えない |
| Link → Text | 共有（`textProps`） |
| List → SplitButton | 構成。`ListMultiSelection` を使う側にだけ現れる |
| TimelineBar → TimelineMarker | 共有 |
| TreeGrid・Timeline → Tree | 共有（`useTree`、Timelineは `branchIds` も） |

## 部品どうしの164件

版は、変更前の一覧に書かれていた採用版で、`adopted.json` の値と全件一致した。
括弧の中は、利用先を置く部位の名前である。

| 利用側 | 利用先・採用版・今の種類 |
|---|---|
| CMP-000005 Button | Text 第2版：構成（Label） |
| CMP-000006 IconButton | Tooltip 第1版：構成（Tooltip） |
| CMP-000008 SplitButton | Button 第3版：構成（MainButton）<br>Icon 第2版：構成（Arrow）<br>Menu 第1版：構成（Menu）<br>MenuItem 第1版：構成（MenuItem）<br>Popover 第1版：構成（Popover）<br>Tooltip 第1版：構成（Tooltip） |
| CMP-000009 TextField | Icon 第2版：構成（Icon）<br>Text 第2版：構成（Label・Input） |
| CMP-000010 Select | Icon 第2版：構成（Arrow）<br>Text 第2版：構成（Label・Value）<br>Menu 第1版：構成（Menu）<br>MenuItem 第1版：構成（MenuItem・ManageItem）<br>Popover 第1版：構成（Popover） |
| CMP-000011 Tabs | Icon 第2版：構成（Icon）<br>Text 第2版：構成（Label・CurrentLabel） |
| CMP-000012 AccordionItem | Container 第1版：構成（Region）<br>ExpansionControl 第1版：構成（Disclosure） |
| CMP-000014 ListItem | Icon 第2版：構成（Chevron）<br>Text 第2版：構成（Title・SupportingText・Overline） |
| CMP-000015 Identifier | IconButton 第3版：構成（Copy）<br>Icon 第2版：構成（CopyIcon）<br>Text 第2版：継承 |
| CMP-000017 ProgressBar | Text 第2版：構成（Title・Value・Unavailable） |
| CMP-000022 TextArea | Text 第2版：構成（Input・Code） |
| CMP-000023 BarChart | Text 第2版：構成（TickLabel・Label・DataLabel） |
| CMP-000024 SegmentedControl | Text 第2版：構成（Label・CurrentLabel） |
| CMP-000025 Checkbox | Text 第2版：構成（Label） |
| CMP-000026 RadioGroup | Text 第2版：構成（Label）<br>RadioButton 第1版：構成（Item） |
| CMP-000027 DateField | Text 第2版：構成（Label・Input） |
| CMP-000029 Avatar | Icon 第2版：構成（Figure）<br>Text 第2版：構成（Initials）<br>Image 第1版：構成（Picture） |
| CMP-000032 TimelineBar | Text 第2版：構成（Outside）<br>TimelineMarker 第1版：共有（span） |
| CMP-000035 Link | Icon 第2版：構成（Icon・FaultIcon）<br>Text 第2版：共有（textProps）<br>Tooltip 第1版：構成（Tooltip） |
| CMP-000036 Badge | Text 第2版：継承 |
| CMP-000037 Image | Icon 第2版：構成（MissingIcon） |
| CMP-000038 FormGroup | Text 第2版：構成（Label） |
| CMP-000039 FormField | Text 第2版：構成（Label） |
| CMP-000040 CheckboxGroup | Checkbox 第3版：構成（Item）<br>Text 第2版：構成（Label） |
| CMP-000041 RadioButton | Text 第2版：構成（Label） |
| CMP-000044 MenuItem | Icon 第2版：構成（Icon） |
| CMP-000045 Breadcrumb | Text 第2版：構成（Step・Current）<br>Link 第1版：構成（Link）<br>Menu 第1版：構成（Menu）<br>MenuItem 第1版：構成（MenuItem）<br>Popover 第1版：構成（Popover）<br>Tooltip 第1版：構成（Tooltip） |
| CMP-000046 List | SplitButton 第4版：構成（Selection）<br>Text 第2版：構成（Heading・Count）<br>ExpansionControl 第1版：構成（Disclosure） |
| CMP-000048 Tree | TreeItem 第1版：構成（Row・BaseRow） |
| CMP-000049 TreeItem | ExpansionControl 第1版：構成（Disclosure） |
| CMP-000050 TreeGrid | Text 第2版：構成（ColumnLabel）<br>Tree 第1版：共有（useTree）<br>TreeItem 第1版：構成（Row） |
| CMP-000051 Board | IconButton 第3版：構成（StepButton）<br>Icon 第2版：構成（StepIcon）<br>BoardColumn 第1版：構成（Column） |
| CMP-000052 BoardColumn | Text 第2版：構成（Title・Count）<br>ExpansionControl 第1版：構成（Disclosure） |
| CMP-000053 Timeline | Button 第3版：構成（TodayButton・WholeButton）<br>IconButton 第3版：構成（PeriodButton）<br>Icon 第2版：構成（PeriodIcon）<br>SegmentedControl 第2版：構成（Unit・NameWidth）<br>TimelineBar 第3版：構成（Bar）<br>Text 第2版：構成（Period・Month・TodayLabel・Unset・WholeLabel・DateLabel・DayLabel）<br>Tree 第1版：共有（branchIds・useTree）<br>TreeItem 第1版：構成（Row）<br>TimelineMarker 第1版：構成（Marker・MilestoneMarker）<br>ExpansionControl 第1版：構成（Disclosure） |
| CMP-000054 TimelineMarker | Text 第2版：構成（Outside） |
| CMP-000055 Dependency | Button 第3版：構成（FocusButton・ExternalButton）<br>Select 第3版：構成（Direction）<br>Text 第2版：構成（ExternalLabel）<br>DependencyNode 第1版：構成（Node）<br>Legend 第1版：構成（Legend）<br>LegendItem 第1版：構成（LegendItem）<br>ZoomControl 第1版：構成（Zoom） |
| CMP-000056 DependencyNode | Text 第2版：構成（Meta・Label）<br>Container 第1版：構成（Card） |
| CMP-000060 StateView | Text 第2版：構成（Message・Description） |
| CMP-000061 Container | Divider 第1版：構成（HeaderDivider・FooterDivider）<br>ScrollBar 第1版：構成（VerticalBar・HorizontalBar）<br>Frame 第1版：継承、構成（Header・Content・Footer） |
| CMP-000066 Accordion | AccordionItem 第2版：構成（Item） |
| CMP-000067 TitleBar | IconButton 第3版：構成（MenuButton）<br>Icon 第2版：構成（MenuIcon）<br>Menu 第1版：構成（Menu）<br>MenuItem 第1版：構成（MenuItem）<br>Popover 第1版：構成（Popover） |
| CMP-000068 FunctionBar | IconButton 第3版：構成（Item）<br>Icon 第2版：構成（Icon） |
| CMP-000070 FilterBar | Button 第3版：構成（Reset）<br>TextField 第3版：構成（Search）<br>Text 第2版：構成（Count）<br>Divider 第1版：構成（Separator） |
| CMP-000071 ToolBar | Divider 第1版：構成（Separator） |
| CMP-000072 CodeViewer | StateView 第1版：構成（State） |
| CMP-000073 DiffViewer | AccordionItem 第2版：構成（File）<br>Text 第2版：構成（FilePath・Increase・Decrease・Range）<br>StateView 第1版：構成（State）<br>Container 第1版：構成（Panel・Files） |
| CMP-000074 MarkdownViewer | Text 第2版：構成（Heading1・Heading2・Heading3・Heading4・Heading5・Heading6・Body・Paragraph・InlineCode・Html・Notice・FlowNode）<br>Link 第1版：構成（Link）<br>Image 第1版：構成（Picture）<br>Table 第1版：構成（Table）<br>StateView 第1版：構成（State）<br>Divider 第1版：構成（Rule）<br>CodeViewer 第1版：構成（Code） |
| CMP-000075 ImageViewer | Image 第1版：構成（Picture）<br>StateView 第1版：構成（State） |
| CMP-000080 LegendItem | Text 第2版：構成（Label・Value） |
| CMP-000085 ExpansionControl | IconButton 第3版：構成（Button）<br>Icon 第2版：構成（Icon） |
| CMP-000087 ZoomControl | IconButton 第3版：構成（StepButton・FitButton）<br>Select 第3版：構成（Scale）<br>Icon 第2版：構成（Icon） |
| CMP-000088 Dialog | Text 第2版：構成（Title） |
| CMP-000092 SplitView | Splitter 第1版：構成（Splitter）、共有（dividedLength） |
| CMP-000093 Application | IconButton 第3版：構成（ProfileButton）<br>Icon 第2版：構成（Logo）<br>TitleBar 第1版：構成（TitleBar）<br>FunctionBar 第1版：構成（FunctionBar） |
| CMP-000094 MainContent | Button 第3版：構成（BackButton）<br>Tabs 第3版：構成（Tabs）<br>Splitter 第1版：構成（Splitter）、共有（dividedLength） |
| UDC-000001 ExecutionMonitor | Button 第3版：構成（BackButton）<br>IconButton 第3版：構成（CloseButton）<br>ListItem 第3版：構成（Row）<br>Identifier 第2版：構成（Identifier）<br>Icon 第2版：構成（Icon・Arrow・ElapsedIcon）<br>Text 第2版：構成（Status・Running・Waiting・Title・Repository・TotalLabel・TotalValue・Note・RunState）<br>Badge 第1版：構成（CurrentMark）<br>List 第1版：構成（List）<br>StateView 第1版：構成（State）<br>Divider 第1版：構成（Separator）<br>Dialog 第1版：構成（Dialog）<br>Popover 第1版：構成（Popover）<br>Tooltip 第1版：構成（Tooltip） |
| UDC-000002 ChangedFileItem | ListItem 第3版：継承<br>Text 第2版：構成（Status・Increase・Decrease）<br>Tooltip 第1版：構成（Tooltip） |
| UDC-000003 CommitHistoryItem | ListItem 第3版：構成（Row）<br>Identifier 第2版：構成（Identifier） |
| UDC-000004 AttentionItem | ListItem 第3版：構成（Row）<br>Identifier 第2版：構成（Reference）<br>Text 第2版：構成（Due・OverdueLabel） |
| UDC-000005 WorkTreeItem | Identifier 第2版：構成（Identifier）<br>Text 第2版：構成（Name・TaskName・Supplement）<br>Badge 第1版：構成（Status） |
| UDC-000006 WorkCard | Identifier 第2版：構成（Identifier）<br>Text 第2版：構成（Name・Meta・Attention）<br>Container 第1版：構成（Card） |
| UDC-000007 WorkDependencyItem | Identifier 第2版：構成（Identifier）<br>ProgressBar 第2版：構成（Progress）<br>Text 第2版：構成（Name・Count・Attention）<br>Badge 第1版：構成（Status） |

共通枠の12件と画面の24件も、`usage.json` の版と `adopted.json` の値が全件一致した。

移した記録は版だけを持ち、関係の種類を持たない。
そのため、種類だけが変わっても差に出ない。
人が `adopt` を行うと、その利用側から種類も記録する。

## 画面が借りる機能

SCR-000021は、部品を置く利用とは別に、次の機能だけを借りる。
以前は全部品をまとめた入口から取り込み、記録に出ていなかった。
利用先はどちらも、構成として既に記録がある。

| 利用先 | 借りる機能 |
|---|---|
| CMP-000046 List | `bulk`・`choose`・`rangeSelection`・`scope` |
| CMP-000094 MainContent | `useSplitPane` |
