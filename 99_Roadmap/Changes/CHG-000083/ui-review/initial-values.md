# スタイル初期値の一本化と、配置で決めた属性の公開

- 関連する変更: [CHG-000083](../change.md)
- 前の変更: [部品の公開入口の統一と、標準の配置の再編](layout-entries.md)
- 後の変更: [組み込みの描画5種と、設計定義の一本化](built-in-parts.md)
- 状態: 設計候補。
  人のレビュー待ちで、工程規則の正式承認とは別に扱う。

## 目的

継承した属性の初期値は `extends.override`、置いた部品の属性の初期値は配置の `set`、自身の属性は `styles.tokens` と、書く場所が三つに分かれていた。
初期値を書く場所を `styles.tokens` の一つにする。
配置の `appearance` で値を決めた属性は、利用側から変えても効かないため、親の公開から外す。

## 決まり

| 書き方 | 意味 |
|---|---|
| 継承した属性と同じ経路の `attr` | 初期値の変更。書いた状態だけを変える |
| `attr('配置名.部位','属性',…)` | 置いた部品の属性の初期値。利用側から変えられる |
| 配置の `appearance` | その配置が決める値。同じ属性・状態は、親からも先祖からも公開しない |
| 条件で `undefined` になる値 | 置いた部品の初期値に戻す。0 と `false` は値として使う |

書き間違い、重複、初期値と代入の両方がある属性は、所有者と経路を示して止める。

## 1. 初期値の構文の移行

着手時に定義を読み直した数は、次のとおり。

| 旧指定 | 部品 | 書いた箇所 | 書いた属性 | Variant ごとに展開 |
|---|---:|---:|---:|---:|
| `extends.override` | 5 | 11 | 32 | 32 |
| 配置の `set` | 33 | 79 | 114 | 134 |
| 合計 | 37 | 90 | 146 | 166 |

先行調査の合計は、部品35・箇所86・属性137・展開158だった。
着手時の数が多いのは、公開入口の統一で加えた部品の指定を含むためである。
展開した166件は、すべて新しい経路の属性として残り、対応のないものは0件だった。

この段階だけの前後の差は、次のとおり。

| 対象 | 差 |
|---|---|
| 論理Token | 34,286で同じ |
| 解決した値 | 同じ。Image の Cover の幅の決め方だけ、値の直書きから Contain への参照になった（値は同じ） |
| 描画に出るCSS | 変数が製品ごとに1減り、宣言が製品ごとに6減った。どちらも上の Image による |
| 公開契約 | 属性の数は同じ。出所の表示が30件変わった（25件は Frame の Base と示すようになり、残りは並び順など） |

## 2. 配置で決めた属性の公開

配置の `appearance` で決めた属性を、状態の単位で親の公開から外す仕組みを加えた。
条件付きの代入は、宣言に書いた対象から判定する。
対象を特定できない代入は、書き直しを求めて止める。

| 確かめたこと | 結果 |
|---|---|
| 現行の定義で公開から外れた経路 | 0件。現行の定義に、配置の `appearance` を使う箇所がないため |
| 前段との論理Token・値・公開契約・描画の差 | 0件 |
| 架空の定義での反例（固定値・計算・条件・0・`undefined`・不正な値・状態だけの代入・先祖への伝わり） | 成功 |

公開経路が変わる利用元は、逆引きで0件だった。

指示が例に挙げた Progress Bar は、この段階では移していない。
同じ形の最小の例（架空の Meter と Gauge）で、進捗率から棒の幅を決め、全体の幅と最小の幅を変えられることを確かめた。

## 検証

| 確かめたこと | 結果 |
|---|---|
| 型検査・整形・静的検査 | 指摘なし |
| 単体・結合 | 517件成功 |
| システム・実ブラウザー | 218件成功、失敗0件 |
| 画面本体の前後（6テーマ×4幅×5表示） | 120組が一致 |
| 部品のページの前後（幅1440・390） | 352ページが一致。1ページは、同じ出力どうしの比較でも差が出る計測の揺れ |
| 何もない状態からの2回の生成と、正式な出力 | 一致 |

## 残る限界

- 描画の中で置いた部品へ直接渡す値は、検査が見つけられない（Accordion Item・Diff Viewer・Image Viewer・Split View と、共通設計の銘板）。
- コントラストの評価は、配置で直接書いた値を見ない。
- Safari・Firefox、実機のタッチ、読み上げソフトは確かめていない。

## 旧指定と新しい経路

| 部品 | Variant | 旧指定 | 旧の経路 | `styles.tokens` の経路 |
|---|---|---|---|---|
| CMP-000005 Button | Primary | 配置 `Label` の `set` | `Text.FontWeight` | `Label.Text.FontWeight` |
| CMP-000008 SplitButton | Primary | 配置 `MainButton` の `set` | `Container.Height` | `MainButton.Container.Height` |
| CMP-000008 SplitButton | Primary | 配置 `MainButton` の `set` | `Container.PaddingInline` | `MainButton.Container.PaddingInline` |
| CMP-000008 SplitButton | Primary | 配置 `MainButton` の `set` | `Container.Radius` | `MainButton.Container.Radius` |
| CMP-000008 SplitButton | Primary | 配置 `MainButton` の `set` | `Border.Width` | `MainButton.Border.Width` |
| CMP-000008 SplitButton | Primary | 配置 `MainButton` の `set` | `Background.Fill`（Selected・SelectedHover・SelectedPressed・SelectedDisabled・Hover） | `MainButton.Background.Fill` |
| CMP-000008 SplitButton | Primary | 配置 `Popover` の `set` | `Anchor.Offset` | `Popover.Anchor.Offset` |
| CMP-000010 Select | Plain | 配置 `Value` の `set` | `Text.FontWeight` | `Value.Text.FontWeight` |
| CMP-000011 Tabs | Primary | 配置 `Label` の `set` | `Text.FontWeight` | `Label.Text.FontWeight` |
| CMP-000011 Tabs | Primary | 配置 `Label` の `set` | `Text.FontSize` | `Label.Text.FontSize` |
| CMP-000011 Tabs | Primary | 配置 `CurrentLabel` の `set` | `Text.FontWeight` | `CurrentLabel.Text.FontWeight` |
| CMP-000011 Tabs | Primary | 配置 `CurrentLabel` の `set` | `Text.FontSize` | `CurrentLabel.Text.FontSize` |
| CMP-000012 AccordionItem | Primary | 配置 `Region` の `set` | `Header.Background.Fill` | `Region.Header.Background.Fill` |
| CMP-000012 AccordionItem | Primary | 配置 `Region` の `set` | `Header.Container.Gap` | `Region.Header.Container.Gap` |
| CMP-000012 AccordionItem | Primary | 配置 `Region` の `set` | `Header.Container.PaddingInline` | `Region.Header.Container.PaddingInline` |
| CMP-000012 AccordionItem | Primary | 配置 `Region` の `set` | `Header.Container.PaddingBlock` | `Region.Header.Container.PaddingBlock` |
| CMP-000014 ListItem | Primary・Detailed | 配置 `Title` の `set` | `Text.FontWeight` | `Title.Text.FontWeight` |
| CMP-000024 SegmentedControl | Primary・Compact | 配置 `Label` の `set` | `Text.FontWeight` | `Label.Text.FontWeight` |
| CMP-000024 SegmentedControl | Primary・Compact | 配置 `CurrentLabel` の `set` | `Text.FontWeight` | `CurrentLabel.Text.FontWeight` |
| CMP-000026 RadioGroup | Primary | 配置 `Label` の `set` | `Text.FontWeight` | `Label.Text.FontWeight` |
| CMP-000029 Avatar | Small・Medium・Large・XLarge | 配置 `Initials` の `set` | `Text.FontWeight` | `Initials.Text.FontWeight` |
| CMP-000029 Avatar | Small・Medium・Large・XLarge | 配置 `Picture` の `set` | `Container.WidthMode` | `Picture.Container.WidthMode` |
| CMP-000029 Avatar | Small・Medium・Large・XLarge | 配置 `Picture` の `set` | `Container.HeightMode` | `Picture.Container.HeightMode` |
| CMP-000036 Badge | Outlined・Filled・Dot・Plain | `Text` の `override` | `Text.FontWeight` | `Text.FontWeight` |
| CMP-000036 Badge | Outlined | `Text` の `override` | `Text.LineHeight` | `Text.LineHeight` |
| CMP-000037 Image | Contain・Cover | `Frame` の `override` | `Container.WidthMode` | `Container.WidthMode` |
| CMP-000038 FormGroup | Vertical・Horizontal | 配置 `Label` の `set` | `Text.FontWeight` | `Label.Text.FontWeight` |
| CMP-000039 FormField | Primary | 配置 `Label` の `set` | `Text.FontWeight` | `Label.Text.FontWeight` |
| CMP-000040 CheckboxGroup | Primary | 配置 `Label` の `set` | `Text.FontWeight` | `Label.Text.FontWeight` |
| CMP-000045 Breadcrumb | Primary | 配置 `Step` の `set` | `Text.FontWeight` | `Step.Text.FontWeight` |
| CMP-000045 Breadcrumb | Primary | 配置 `Current` の `set` | `Text.FontWeight` | `Current.Text.FontWeight` |
| CMP-000045 Breadcrumb | Primary | 配置 `Current` の `set` | `Text.FontSize` | `Current.Text.FontSize` |
| CMP-000046 List | Section | 配置 `Heading` の `set` | `Text.FontWeight` | `Heading.Text.FontWeight` |
| CMP-000052 BoardColumn | Primary | 配置 `Title` の `set` | `Text.FontWeight` | `Title.Text.FontWeight` |
| CMP-000053 Timeline | Primary | 配置 `Month` の `set` | `Text.FontWeight` | `Month.Text.FontWeight` |
| CMP-000053 Timeline | Primary | 配置 `DayLabel` の `set` | `Text.FontWeight` | `DayLabel.Text.FontWeight` |
| CMP-000055 Dependency | Primary | 配置 `ExternalLabel` の `set` | `Text.FontWeight` | `ExternalLabel.Text.FontWeight` |
| CMP-000056 DependencyNode | Primary | 配置 `Card` の `set` | `Container.HeightMode` | `Card.Container.HeightMode` |
| CMP-000056 DependencyNode | Primary | 配置 `Card` の `set` | `Content.Container.PaddingInline` | `Card.Content.Container.PaddingInline` |
| CMP-000056 DependencyNode | Primary | 配置 `Card` の `set` | `Content.Container.PaddingBlock` | `Card.Content.Container.PaddingBlock` |
| CMP-000056 DependencyNode | Primary | 配置 `Card` の `set` | `Content.Container.Gap` | `Card.Content.Container.Gap` |
| CMP-000056 DependencyNode | Primary | 配置 `Card` の `set` | `Emphasis.Fill` | `Card.Emphasis.Fill` |
| CMP-000056 DependencyNode | Primary | 配置 `Label` の `set` | `Text.FontWeight` | `Label.Text.FontWeight` |
| CMP-000061 Container | Card | `Container` の `override` | `Container.WidthMode` | `Container.WidthMode` |
| CMP-000061 Container | Card・Panel | `Container` の `override` | `Container.Radius` | `Container.Radius` |
| CMP-000061 Container | Card・Panel | `Container` の `override` | `Content.Container.Gap` | `Content.Container.Gap` |
| CMP-000061 Container | Card・Panel | `Container` の `override` | `Content.Container.PaddingInline` | `Content.Container.PaddingInline` |
| CMP-000061 Container | Card・Panel | `Container` の `override` | `Content.Container.PaddingBlock` | `Content.Container.PaddingBlock` |
| CMP-000061 Container | Panel | `Container` の `override` | `Container.HeightMode` | `Container.HeightMode` |
| CMP-000061 Container | Panel | `Container` の `override` | `Background.Fill` | `Background.Fill` |
| CMP-000061 Container | Panel | `Container` の `override` | `Border.Width` | `Border.Width` |
| CMP-000061 Container | Panel | `Container` の `override` | `Plane.Blur` | `Plane.Blur` |
| CMP-000061 Container | Panel | `Container` の `override` | `Plane.Shadow` | `Plane.Shadow` |
| CMP-000061 Container | Panel | `Container` の `override` | `Header.Container.Gap` | `Header.Container.Gap` |
| CMP-000061 Container | Panel | `Container` の `override` | `Header.Container.PaddingInline` | `Header.Container.PaddingInline` |
| CMP-000061 Container | Panel | `Container` の `override` | `Header.Container.PaddingBlock` | `Header.Container.PaddingBlock` |
| CMP-000061 Container | Panel | `Container` の `override` | `Footer.Container.Gap` | `Footer.Container.Gap` |
| CMP-000061 Container | Panel | `Container` の `override` | `Footer.Container.PaddingInline` | `Footer.Container.PaddingInline` |
| CMP-000061 Container | Panel | `Container` の `override` | `Footer.Container.PaddingBlock` | `Footer.Container.PaddingBlock` |
| CMP-000061 Container | Panel | `Container` の `override` | `FooterDivider.Line.Fill` | `FooterDivider.Line.Fill` |
| CMP-000061 Container | Base | 配置 `Header` の `set` | `Container.Direction` | `Header.Container.Direction` |
| CMP-000061 Container | Base | 配置 `Header` の `set` | `Container.Align` | `Header.Container.Align` |
| CMP-000061 Container | Base | 配置 `Header` の `set` | `Container.Wrap` | `Header.Container.Wrap` |
| CMP-000061 Container | Base | 配置 `Header` の `set` | `Container.MaxHeight` | `Header.Container.MaxHeight` |
| CMP-000061 Container | Base | 配置 `Content` の `set` | `Container.HeightMode` | `Content.Container.HeightMode` |
| CMP-000061 Container | Base | 配置 `Footer` の `set` | `Container.Direction` | `Footer.Container.Direction` |
| CMP-000061 Container | Base | 配置 `Footer` の `set` | `Container.Align` | `Footer.Container.Align` |
| CMP-000061 Container | Base | 配置 `Footer` の `set` | `Container.Wrap` | `Footer.Container.Wrap` |
| CMP-000061 Container | Base | 配置 `Footer` の `set` | `Container.MaxHeight` | `Footer.Container.MaxHeight` |
| CMP-000063 Divider | Horizontal | `Frame` の `override` | `Container.WidthMode` | `Container.WidthMode` |
| CMP-000063 Divider | Vertical | `Frame` の `override` | `Container.HeightMode` | `Container.HeightMode` |
| CMP-000063 Divider | Vertical | `Frame` の `override` | `Container.Height` | `Container.Height` |
| CMP-000070 FilterBar | Primary | 配置 `Separator` の `set` | `Container.HeightMode` | `Separator.Container.HeightMode` |
| CMP-000071 ToolBar | Primary | 配置 `Separator` の `set` | `Container.HeightMode` | `Separator.Container.HeightMode` |
| CMP-000073 DiffViewer | Primary・Split | 配置 `Panel` の `set` | `Content.Container.PaddingInline` | `Panel.Content.Container.PaddingInline` |
| CMP-000073 DiffViewer | Primary・Split | 配置 `Panel` の `set` | `Content.Container.PaddingBlock` | `Panel.Content.Container.PaddingBlock` |
| CMP-000073 DiffViewer | Primary・Split | 配置 `Panel` の `set` | `Content.Container.Gap` | `Panel.Content.Container.Gap` |
| CMP-000073 DiffViewer | Primary・Split | 配置 `Files` の `set` | `Container.HeightMode` | `Files.Container.HeightMode` |
| CMP-000073 DiffViewer | Primary・Split | 配置 `Files` の `set` | `Content.Container.Scroll` | `Files.Content.Container.Scroll` |
| CMP-000073 DiffViewer | Primary・Split | 配置 `File` の `set` | `Region.Header.Background.Fill` | `File.Region.Header.Background.Fill` |
| CMP-000073 DiffViewer | Primary・Split | 配置 `File` の `set` | `Region.Header.Container.Gap` | `File.Region.Header.Container.Gap` |
| CMP-000073 DiffViewer | Primary・Split | 配置 `File` の `set` | `Region.Header.Container.PaddingBlock` | `File.Region.Header.Container.PaddingBlock` |
| CMP-000073 DiffViewer | Primary・Split | 配置 `File` の `set` | `Region.HeaderText.FontSize` | `File.Region.HeaderText.FontSize` |
| CMP-000074 MarkdownViewer | Primary | 配置 `Heading4` の `set` | `Text.FontWeight` | `Heading4.Text.FontWeight` |
| CMP-000074 MarkdownViewer | Primary | 配置 `Heading5` の `set` | `Text.FontWeight` | `Heading5.Text.FontWeight` |
| CMP-000074 MarkdownViewer | Primary | 配置 `Heading6` の `set` | `Text.FontWeight` | `Heading6.Text.FontWeight` |
| CMP-000074 MarkdownViewer | Primary | 配置 `Body` の `set` | `Text.LineHeight` | `Body.Text.LineHeight` |
| CMP-000074 MarkdownViewer | Primary | 配置 `Picture` の `set` | `Container.WidthMode` | `Picture.Container.WidthMode` |
| CMP-000075 ImageViewer | Primary | 配置 `Picture` の `set` | `Container.HeightMode` | `Picture.Container.HeightMode` |
| CMP-000088 Dialog | Primary | 配置 `Title` の `set` | `Text.LineHeight` | `Title.Text.LineHeight` |
| CMP-000092 SplitView | Primary | `Frame` の `override` | `Container.HeightMode` | `Container.HeightMode` |
| CMP-000094 MainContent | Base | 配置 `Filter` の `set` | `Container.PaddingBlockEnd` | `Filter.Container.PaddingBlockEnd` |
| CMP-000094 MainContent | Base | 配置 `Body` の `set` | `Container.HeightMode` | `Body.Container.HeightMode` |
| CMP-000094 MainContent | Base | 配置 `根` の `set` | `Container.HeightMode` | `Container.HeightMode` |
| CMP-000094 MainContent | Base | 配置 `根` の `set` | `Header.Container.Direction` | `Header.Container.Direction` |
| CMP-000094 MainContent | Base | 配置 `根` の `set` | `Header.Container.Align` | `Header.Container.Align` |
| CMP-000094 MainContent | Base | 配置 `根` の `set` | `Header.Container.Wrap` | `Header.Container.Wrap` |
| CMP-000094 MainContent | Base | 配置 `根` の `set` | `Header.Container.MaxHeight` | `Header.Container.MaxHeight` |
| CMP-000094 MainContent | Base | 配置 `根` の `set` | `HeaderDivider.Line.Width` | `HeaderDivider.Line.Width` |
| CMP-000096 SectionNavigation | Primary | 配置 `Label` の `set` | `Text.FontWeight` | `Label.Text.FontWeight` |
| CMP-000096 SectionNavigation | Primary | 配置 `Label` の `set` | `Text.FontSize` | `Label.Text.FontSize` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `Running` の `set` | `Text.FontWeight` | `Running.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `Separator` の `set` | `Container.HeightMode` | `Separator.Container.HeightMode` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `Waiting` の `set` | `Text.FontWeight` | `Waiting.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `Title` の `set` | `Text.FontWeight` | `Title.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `Repository` の `set` | `Text.FontWeight` | `Repository.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `RunTotalValue` の `set` | `Text.FontWeight` | `RunTotalValue.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `WaitTotalValue` の `set` | `Text.FontWeight` | `WaitTotalValue.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `RunState` の `set` | `Text.FontWeight` | `RunState.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `WaitState` の `set` | `Text.FontWeight` | `WaitState.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `NarrowRunning` の `set` | `Text.FontWeight` | `NarrowRunning.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `NarrowSeparator` の `set` | `Container.HeightMode` | `NarrowSeparator.Container.HeightMode` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `NarrowWaiting` の `set` | `Text.FontWeight` | `NarrowWaiting.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `NarrowRepository` の `set` | `Text.FontWeight` | `NarrowRepository.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `NarrowRunTotalValue` の `set` | `Text.FontWeight` | `NarrowRunTotalValue.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `NarrowWaitTotalValue` の `set` | `Text.FontWeight` | `NarrowWaitTotalValue.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `NarrowRunState` の `set` | `Text.FontWeight` | `NarrowRunState.Text.FontWeight` |
| UDC-000001 ExecutionMonitor | Primary | 配置 `NarrowWaitState` の `set` | `Text.FontWeight` | `NarrowWaitState.Text.FontWeight` |
| UDC-000002 ChangedFileItem | Primary | 配置 `Status` の `set` | `Text.FontWeight` | `Status.Text.FontWeight` |
| UDC-000002 ChangedFileItem | Primary | 配置 `根` の `set` | `Container.PaddingBlock` | `Container.PaddingBlock` |
| UDC-000002 ChangedFileItem | Primary | 配置 `根` の `set` | `Container.PaddingInline` | `Container.PaddingInline` |
| UDC-000004 AttentionItem | Primary | 配置 `OverdueLabel` の `set` | `Text.FontWeight` | `OverdueLabel.Text.FontWeight` |
| UDC-000004 AttentionItem | Primary | 配置 `Due` の `set` | `Text.FontWeight` | `Due.Text.FontWeight` |
| UDC-000005 WorkTreeItem | Primary・Grid・Timeline | 配置 `TaskName` の `set` | `Text.FontWeight` | `TaskName.Text.FontWeight` |
| UDC-000005 WorkTreeItem | Primary・Grid・Timeline | 配置 `Name` の `set` | `Text.FontWeight` | `Name.Text.FontWeight` |
| UDC-000006 WorkCard | Primary | 配置 `Name` の `set` | `Text.FontWeight` | `Name.Text.FontWeight` |
| UDC-000006 WorkCard | Primary | 配置 `Attention` の `set` | `Text.FontWeight` | `Attention.Text.FontWeight` |
| UDC-000006 WorkCard | Primary | 配置 `Card` の `set` | `Content.Container.RowGap` | `Card.Content.Container.RowGap` |
| UDC-000007 WorkDependencyItem | Primary | 配置 `Name` の `set` | `Text.FontWeight` | `Name.Text.FontWeight` |
| UDC-000007 WorkDependencyItem | Primary | 配置 `Progress` の `set` | `Value.MinWidth` | `Progress.Value.MinWidth` |
| UDC-000007 WorkDependencyItem | Primary | 配置 `Progress` の `set` | `Track.MinWidth` | `Progress.Track.MinWidth` |
| UDC-000007 WorkDependencyItem | Primary | 配置 `Attention` の `set` | `Text.FontWeight` | `Attention.Text.FontWeight` |
