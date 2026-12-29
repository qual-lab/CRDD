# 文言の移行対応表

移行した時点の記録である。
現在の意味と利用箇所は、[文言の辞書](strings.md)が示す正本と生成物で確かめる。
行の位置は、移行前（この変更の着手時）のファイルのものである。

| 定義 | 移行前の箇所 | 意味IDへ移した | 技術値・日付の書き方へ移した | 対象外 |
|---|---:|---:|---:|---:|
| CMP-000010 | 6 | 6 | 0 | 0 |
| CMP-000012 | 2 | 2 | 0 | 0 |
| CMP-000015 | 4 | 4 | 0 | 0 |
| CMP-000017 | 1 | 1 | 0 | 0 |
| CMP-000023 | 1 | 1 | 0 | 0 |
| CMP-000025 | 1 | 0 | 0 | 1 |
| CMP-000026 | 1 | 1 | 0 | 0 |
| CMP-000027 | 2 | 1 | 0 | 1 |
| CMP-000032 | 1 | 0 | 0 | 1 |
| CMP-000034 | 2 | 2 | 0 | 0 |
| CMP-000035 | 3 | 2 | 0 | 1 |
| CMP-000037 | 1 | 1 | 0 | 0 |
| CMP-000039 | 1 | 1 | 0 | 0 |
| CMP-000040 | 6 | 6 | 0 | 0 |
| CMP-000045 | 4 | 3 | 0 | 1 |
| CMP-000046 | 6 | 6 | 0 | 0 |
| CMP-000047 | 1 | 0 | 0 | 1 |
| CMP-000051 | 2 | 2 | 0 | 0 |
| CMP-000053 | 30 | 23 | 7 | 0 |
| CMP-000055 | 16 | 16 | 0 | 0 |
| CMP-000058 | 1 | 1 | 0 | 0 |
| CMP-000061 | 2 | 1 | 0 | 1 |
| CMP-000067 | 2 | 2 | 0 | 0 |
| CMP-000068 | 1 | 1 | 0 | 0 |
| CMP-000070 | 1 | 1 | 0 | 0 |
| CMP-000072 | 3 | 3 | 0 | 0 |
| CMP-000073 | 9 | 9 | 0 | 0 |
| CMP-000074 | 17 | 17 | 0 | 0 |
| CMP-000075 | 5 | 5 | 0 | 0 |
| CMP-000085 | 2 | 2 | 0 | 0 |
| CMP-000087 | 5 | 5 | 0 | 0 |
| CMP-000094 | 5 | 5 | 0 | 0 |
| SCR-000021 | 193 | 186 | 7 | 0 |
| UDC-000001 | 20 | 20 | 0 | 0 |
| UDC-000002 | 9 | 9 | 0 | 0 |
| UDC-000004 | 5 | 5 | 0 | 0 |
| UI-000021 | 19 | 16 | 3 | 0 |
| 合計 | 390 | 366 | 17 | 7 |

## 対象 CMP-000010

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Select.tsx:32 | Native>@trigger>@aria-label | 未選択 | `Standard.State.Unselected` |  |  |
| Web/Select.tsx:33 | Native>@trigger | 未選択 | `Standard.State.Unselected` |  |  |
| Web/Select.tsx:33 | Native>@trigger | 必須 | `Standard.State.Required` |  |  |
| Web/Select.tsx:42 | Plain>@trigger>@aria-label | 未選択 | `Standard.State.Unselected` |  |  |
| Web/Select.tsx:43 | Plain>@trigger | 未選択 | `Standard.State.Unselected` |  |  |
| Web/Select.tsx:44 | Plain | を管理 | `Standard.Action.Manage` | name |  |

## 対象 CMP-000012

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/AccordionItem.tsx:32 | AccordionItem>header>@label | 閉じる | `Standard.Action.Close` |  |  |
| Web/AccordionItem.tsx:32 | AccordionItem>header>@label | 開く | `Standard.Action.Open` |  |  |

## 対象 CMP-000015

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Identifier.tsx:16 | Identifier>@label |  をコピー | `Standard.Identifier.Copy` | id |  |
| Web/Identifier.tsx:16 | Identifier | コピーしました | `Standard.Identifier.Copied` |  |  |
| Web/Identifier.tsx:16 | Identifier | 手動でコピー | `Standard.Identifier.CopyManually` |  |  |
| Web/Identifier.tsx:16 | Identifier>@aria-label | コピーするID | `Standard.Identifier.CopySource` |  |  |

## 対象 CMP-000017

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/ProgressBar.tsx:7 | ProgressBar>unavailable | 未算出 | `Standard.State.Uncalculated` |  |  |

## 対象 CMP-000023

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/BarChart.tsx:34 | BarChart>body>read>join()>map() | 値なし | `Standard.State.NoValue` |  |  |

## 対象 CMP-000025

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| definition.ts:43 | contrast>outside | 部品の面の外に出る文字：置いた場所の面で決まる | — |  | 対象外：設計の説明（利用者に出ない） |

## 対象 CMP-000026

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/RadioGroup.tsx:16 | RadioGroup | 選択した候補がなくなりました。選び直してください。 | `Standard.Selection.Lost` |  |  |

## 対象 CMP-000027

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/DateField.tsx:20 | DateField | （必須） | `Standard.State.RequiredMark` |  |  |
| definition.ts:53 | contrast>outside | 部品の面の外に出る文字：置いた場所の面で決まる | — |  | 対象外：設計の説明（利用者に出ない） |

## 対象 CMP-000032

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| definition.ts:39 | contrast>outside | 部品の面の外に出る文字：置いた場所の面で決まる | — |  | 対象外：設計の説明（利用者に出ない） |

## 対象 CMP-000034

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/TextCount.tsx:5 | TextCount | 選択 | `Standard.Selection.Count` | selected、total |  |
| Web/TextCount.tsx:5 | TextCount | 件 | `Standard.Selection.Count`・`Standard.Count.Shown` | selected、total、shown | 断片をやめ、文全体にした |

## 対象 CMP-000035

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Link.tsx:17 | Link>@label | 参照先を確認できません | `Standard.Link.Broken` |  |  |
| Web/Link.tsx:18 | Link>label | （別タブで開く） | `Standard.Link.OpensNewTab` |  |  |
| definition.ts:44 | contrast>outside | 部品の面の外に出る文字：置いた場所の面で決まる | — |  | 対象外：設計の説明（利用者に出ない） |

## 対象 CMP-000037

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Image.tsx:14 | Image>@aria-label | 画像を表示できません | `Standard.Image.Missing` |  |  |

## 対象 CMP-000039

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/FormField.tsx:14 | FormField | （必須） | `Standard.State.RequiredMark` |  |  |

## 対象 CMP-000040

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/CheckboxGroup.tsx:13 | CheckboxGroup | （変更できない  | `Standard.Selection.ChoicesWithFixed` | selected、fixed、total |  |
| Web/CheckboxGroup.tsx:13 | CheckboxGroup |  件を含む） | `Standard.Selection.ChoicesWithFixed` | selected、fixed、total |  |
| Web/CheckboxGroup.tsx:13 | CheckboxGroup | 選択 | `Standard.Selection.Choices`・`Standard.Selection.ChoicesWithFixed` | selected、total、fixed | 断片をやめ、変更できない項目の有無で文全体を選ぶ |
| Web/CheckboxGroup.tsx:13 | CheckboxGroup | 件 | `Standard.Selection.Choices`・`Standard.Selection.ChoicesWithFixed` | selected、total、fixed | 断片をやめ、変更できない項目の有無で文全体を選ぶ |
| Web/CheckboxGroup.tsx:13 | CheckboxGroup | ／全 | `Standard.Selection.Choices`・`Standard.Selection.ChoicesWithFixed` | selected、total、fixed | 断片をやめ、変更できない項目の有無で文全体を選ぶ |
| Web/CheckboxGroup.tsx:13 | CheckboxGroup | 件 | `Standard.Selection.Choices`・`Standard.Selection.ChoicesWithFixed` | selected、total、fixed | 断片をやめ、変更できない項目の有無で文全体を選ぶ |

## 対象 CMP-000045

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Breadcrumb.tsx:16 | Breadcrumb>label | 所属 | `Standard.Breadcrumb.Label` |  |  |
| Web/Breadcrumb.tsx:35 | Breadcrumb>more>@label | 省略した階層 | `Standard.Breadcrumb.Omitted` |  |  |
| Web/Breadcrumb.tsx:35 | Breadcrumb>more>@trigger>@aria-label | 省略した階層を表示 | `Standard.Breadcrumb.ShowOmitted` |  |  |
| definition.ts:47 | contrast>outside | 部品の面の外に出る文字：置いた場所の面で決まる | — |  | 対象外：設計の説明（利用者に出ない） |

## 対象 CMP-000046

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/List.tsx:28 | List>map()>count |  件 | `Standard.Count.Shown`・`Standard.Count.Total` | shown、total | 絞り込みの有無で文全体を選ぶ |
| Web/List.tsx:28 | List>map()>count |  件 | `Standard.Count.Shown`・`Standard.Count.Total` | shown、total | 絞り込みの有無で文全体を選ぶ |
| Web/ListMultiSelection.tsx:7 | ListMultiSelection>@label | 複数選択 | `Standard.Selection.Multiple` |  |  |
| Web/ListMultiSelection.tsx:7 | ListMultiSelection>@menuLabel | 選択操作 | `Standard.Selection.Menu` |  |  |
| Web/ListMultiSelection.tsx:8 | ListMultiSelection>@items>label | すべて選択 | `Standard.Action.SelectAll` |  |  |
| Web/ListMultiSelection.tsx:9 | ListMultiSelection>@items>label | 選択解除 | `Standard.Action.ClearSelection` |  |  |

## 対象 CMP-000047

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Table.tsx:11 | Table>useEffect()>error() | '表のセルの数が見出しと違います: ${label} ${r.id}（見出し ${headers.length}・セル ${r.cells.length}）' | — |  | 対象外：開発者向けの記録（コンソール） |

## 対象 CMP-000051

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Board.tsx:41 | Board>@label | 前の列 | `Standard.Navigation.PreviousColumn` |  |  |
| Web/Board.tsx:42 | Board>@label | 次の列 | `Standard.Navigation.NextColumn` |  |  |

## 対象 CMP-000053

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Timeline.tsx:17 | week | 日 | 意味IDなし（日付の書き方） |  | 曜日と月は、ロケールの日付の書き方から求める |
| Web/Timeline.tsx:17 | week | 月 | 意味IDなし（日付の書き方） |  | 曜日と月は、ロケールの日付の書き方から求める |
| Web/Timeline.tsx:17 | week | 火 | 意味IDなし（日付の書き方） |  | 曜日と月は、ロケールの日付の書き方から求める |
| Web/Timeline.tsx:17 | week | 水 | 意味IDなし（日付の書き方） |  | 曜日と月は、ロケールの日付の書き方から求める |
| Web/Timeline.tsx:17 | week | 木 | 意味IDなし（日付の書き方） |  | 曜日と月は、ロケールの日付の書き方から求める |
| Web/Timeline.tsx:17 | week | 金 | 意味IDなし（日付の書き方） |  | 曜日と月は、ロケールの日付の書き方から求める |
| Web/Timeline.tsx:17 | week | 土 | 意味IDなし（日付の書き方） |  | 曜日と月は、ロケールの日付の書き方から求める |
| Web/Timeline.tsx:23 | Timeline>unset | 未設定 | `Standard.State.Unset` |  |  |
| Web/Timeline.tsx:23 | Timeline>kinds>span | 期間 | `Standard.Timeline.Kind.Span` |  |  |
| Web/Timeline.tsx:23 | Timeline>kinds>due | 期限 | `Standard.Timeline.Kind.Due` |  |  |
| Web/Timeline.tsx:23 | Timeline>kinds>milestone | 節目 | `Standard.Timeline.Kind.Milestone` |  |  |
| Web/Timeline.tsx:66 | Timeline>month>?()>y | 年 | `Standard.Timeline.MonthsWithinYear` | year、start、end | 年月はロケールの書き方から求め、同じ年の範囲だけを文にした |
| Web/Timeline.tsx:66 | Timeline>month>?()>y | 月 | `Standard.Timeline.MonthsWithinYear` | year、start、end | 年月はロケールの書き方から求め、同じ年の範囲だけを文にした |
| Web/Timeline.tsx:67 | Timeline>month>?() | 年 | `Standard.Timeline.MonthsWithinYear` | year、start、end | 年月はロケールの書き方から求め、同じ年の範囲だけを文にした |
| Web/Timeline.tsx:67 | Timeline>month>?() | 月 | `Standard.Timeline.MonthsWithinYear` | year、start、end | 年月はロケールの書き方から求め、同じ年の範囲だけを文にした |
| Web/Timeline.tsx:72 | Timeline>@label | 階層の開閉 | `Standard.Timeline.Hierarchy` |  |  |
| Web/Timeline.tsx:74 | Timeline | 今日 | `Standard.Timeline.Today` |  |  |
| Web/Timeline.tsx:75 | Timeline | 全期間 | `Standard.Timeline.Whole` |  |  |
| Web/Timeline.tsx:76 | Timeline>@label | 前の期間 | `Standard.Timeline.Previous` |  |  |
| Web/Timeline.tsx:78 | Timeline>@label | 次の期間 | `Standard.Timeline.Next` |  |  |
| Web/Timeline.tsx:79 | Timeline>@label | 日程の単位 | `Standard.Timeline.Unit` |  |  |
| Web/Timeline.tsx:79 | Timeline>@options>label | 日 | `Standard.Timeline.UnitDay` |  |  |
| Web/Timeline.tsx:79 | Timeline>@options>label | 週 | `Standard.Timeline.UnitWeek` |  |  |
| Web/Timeline.tsx:85 | Timeline | 今日 | `Standard.Timeline.TodayDate` | date | 日付を引数で渡す |
| Web/Timeline.tsx:85 | Timeline | 日 | `Standard.Timeline.TodayDate` | date | 日付を引数で渡す |
| Web/Timeline.tsx:86 | Timeline>@label | 名称の幅 | `Standard.Timeline.NameWidth` |  |  |
| Web/Timeline.tsx:86 | Timeline>@options>label | 小 | `Standard.Timeline.NameNarrow` |  |  |
| Web/Timeline.tsx:86 | Timeline>@options>label | 中 | `Standard.Timeline.NameMedium` |  |  |
| Web/Timeline.tsx:86 | Timeline>@options>label | 大 | `Standard.Timeline.NameWide` |  |  |
| Web/Timeline.tsx:87 | Timeline | 全期間 | `Standard.Timeline.Whole` |  |  |

## 対象 CMP-000055

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Dependency.tsx:31 | defaultRelation | なし | `Standard.State.None` |  |  |
| Web/Dependency.tsx:31 | defaultRelation | なし | `Standard.State.None` |  |  |
| Web/Dependency.tsx:31 | defaultRelation | '先行：${b.length?b.join('、'):'なし'}。後続：${a.length?a.join('、'):'なし'}。' | `Standard.Dependency.Relation`・`Standard.State.None` | before、after | 先行と後続を引数で渡す |
| Web/Dependency.tsx:32 | Dependency>focusLabels | 選択へ | `Standard.Dependency.FocusSelection` |  |  |
| Web/Dependency.tsx:32 | Dependency>focusLabels | 絞り込みを解除して選択へ | `Standard.Dependency.ClearFilterAndFocus` |  |  |
| Web/Dependency.tsx:32 | Dependency>legend | 選択した項目の依存 | `Standard.Dependency.SelectedPath` |  |  |
| Web/Dependency.tsx:32 | Dependency>legend | その他の依存 | `Standard.Dependency.OtherPath` |  |  |
| Web/Dependency.tsx:111 | Dependency>@label | 表示方向 | `Standard.Dependency.Direction` |  |  |
| Web/Dependency.tsx:111 | Dependency>@options>label | 自動・縦 | `Standard.Dependency.AutoVertical` |  |  |
| Web/Dependency.tsx:111 | Dependency>@options>label | 自動・横 | `Standard.Dependency.AutoHorizontal` |  |  |
| Web/Dependency.tsx:111 | Dependency>@options>label | 縦方向 | `Standard.Dependency.Vertical` |  |  |
| Web/Dependency.tsx:111 | Dependency>@options>label | 横方向 | `Standard.Dependency.Horizontal` |  |  |
| Web/Dependency.tsx:112 | Dependency>@label | 依存の表示倍率 | `Standard.Dependency.Zoom` |  |  |
| Web/Dependency.tsx:133 | Dependency | 範囲外の依存 | `Standard.Dependency.Outside` | count |  |
| Web/Dependency.tsx:133 | Dependency | 件 | `Standard.Dependency.Outside` | count |  |
| Web/Dependency.tsx:135 | Dependency>@label | 配線の凡例 | `Standard.Dependency.Legend` |  |  |

## 対象 CMP-000058

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/LineChart.tsx:38 | LineChart>body>@aria-label>join()>map() |  値なし | `Standard.State.NoValue` |  |  |

## 対象 CMP-000061

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/Container.tsx:46 | Container>content>@label | の内容 | `Standard.Layout.Contents` | name |  |
| Web/Container.tsx:67 | SelectableCard>useLayoutEffect()>error() | 選べる Card の中に別の操作は置けません:  | — |  | 対象外：開発者向けの記録（コンソール） |

## 対象 CMP-000067

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/TitleBar.tsx:15 | TitleBar>label | 共通の操作 | `Standard.Navigation.CommonActions` |  |  |
| Web/TitleBar.tsx:24 | FunctionMenu>label | 機能 | `Standard.Navigation.Functions` |  |  |

## 対象 CMP-000068

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/FunctionBar.tsx:13 | FunctionBar>label | 機能 | `Standard.Navigation.Functions` |  |  |

## 対象 CMP-000070

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| definition.ts:32 | composition>children>children>value | フィルター解除 | `Standard.Action.ClearFilter` |  | 意図した変更。表記を「絞り込みを解除」へそろえた |

## 対象 CMP-000072

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/CodeViewer.tsx:8 | CodeViewer>label | コード | `Standard.CodeViewer.Label` |  |  |
| Web/CodeViewer.tsx:11 | CodeViewer>@message | 内容を取得できません。 | `Standard.CodeViewer.Failure` |  |  |
| Web/CodeViewer.tsx:12 | CodeViewer>@message | 内容がありません（空のファイル）。 | `Standard.CodeViewer.Empty` |  |  |

## 対象 CMP-000073

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/DiffViewer.tsx:34 | said>removed | 削除 | `Standard.DiffViewer.Removed` |  |  |
| Web/DiffViewer.tsx:34 | said>added | 追加 | `Standard.DiffViewer.Added` |  |  |
| Web/DiffViewer.tsx:43 | DiffViewer>label | 差分 | `Standard.DiffViewer.Label` |  |  |
| Web/DiffViewer.tsx:95 | DiffViewer>text>Unselected | 比較するファイルを選択してください。 | `Standard.DiffViewer.Unselected` |  |  |
| Web/DiffViewer.tsx:95 | DiffViewer>text>Empty | 差分はありません。 | `Standard.DiffViewer.Empty` |  |  |
| Web/DiffViewer.tsx:95 | DiffViewer>text>Error | 差分を取得できません。 | `Standard.DiffViewer.Failure` |  |  |
| Web/DiffViewer.tsx:106 | DiffViewer>map()>@actions>@aria-label |  を一覧で表示 | `Standard.DiffViewer.RevealFile` | path |  |
| Web/DiffViewer.tsx:106 | DiffViewer>map()>@actions | 一覧で表示 | `Standard.DiffViewer.Reveal` |  |  |
| Web/DiffViewer.tsx:108 | DiffViewer>map()>@aria-label |  の差分 | `Standard.DiffViewer.FileDiff` | path |  |

## 対象 CMP-000074

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/MarkdownViewer.tsx:20 | notices>anchor | 参照先の見出しが見つかりません。 | `Standard.MarkdownViewer.MissingAnchor` |  |  |
| Web/MarkdownViewer.tsx:20 | notices>missing | リンク切れ · ファイルがありません。 | `Standard.MarkdownViewer.MissingFile` |  |  |
| Web/MarkdownViewer.tsx:20 | notices>denied | 権限がないため開けません。 | `Standard.MarkdownViewer.DeniedFile` |  |  |
| Web/MarkdownViewer.tsx:20 | notices>outside | 作業領域外のため開けません。 | `Standard.MarkdownViewer.OutsideFile` |  |  |
| Web/MarkdownViewer.tsx:28 | MarkdownViewer>label | 文書 | `Standard.MarkdownViewer.Label` |  |  |
| Web/MarkdownViewer.tsx:89 | MarkdownViewer>block>@label | コード | `Standard.CodeViewer.Label` |  |  |
| Web/MarkdownViewer.tsx:93 | MarkdownViewer>block>@label | 表  | `Standard.MarkdownViewer.Table` | headers | 見出しの並びを引数で渡す。区切りは、ロケールの並びの書き方にした（読み上げの「・」が「、」になる） |
| Web/MarkdownViewer.tsx:93 | MarkdownViewer>block>@label>join() | ・ | `Standard.MarkdownViewer.Table` | headers | 見出しの並びを引数で渡す。区切りは、ロケールの並びの書き方にした（読み上げの「・」が「、」になる） |
| Web/MarkdownViewer.tsx:101 | MarkdownViewer>@message | 文書を読み込んでいます。 | `Standard.MarkdownViewer.Loading` |  |  |
| Web/MarkdownViewer.tsx:101 | MarkdownViewer>@message | 権限がないため読み取れません。 | `Standard.MarkdownViewer.Denied` |  |  |
| Web/MarkdownViewer.tsx:101 | MarkdownViewer>@message | 表示する文書を選択してください。 | `Standard.MarkdownViewer.Unselected` |  |  |
| Web/MarkdownViewer.tsx:101 | MarkdownViewer>@message | 文書を取得できません。 | `Standard.MarkdownViewer.Failure` |  |  |
| Web/MarkdownViewer.tsx:105 | MarkdownViewer>@label | の原文 | `Standard.MarkdownViewer.Source` | name | 「何の原文か」を引数で渡す |
| Web/MarkdownViewer.tsx:106 | MarkdownViewer>@message | 内容がありません（空の文書）。 | `Standard.MarkdownViewer.Empty` |  |  |
| Web/MarkdownViewer.tsx:117 | Mermaid | 図を描けないため原文を示します。 | `Standard.MarkdownViewer.DiagramFailure` |  |  |
| Web/MarkdownViewer.tsx:118 | Mermaid>@label | 図の原文 | `Standard.MarkdownViewer.DiagramSource` |  |  |
| Web/MarkdownViewer.tsx:120 | Mermaid>@aria-label | 図 | `Standard.MarkdownViewer.Diagram` |  |  |

## 対象 CMP-000075

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/ImageViewer.tsx:17 | ImageViewer>label | 画像 | `Standard.ImageViewer.Label` |  |  |
| Web/ImageViewer.tsx:27 | ImageViewer>@aria-roledescription | 画像の表示 | `Standard.ImageViewer.Role` |  |  |
| Web/ImageViewer.tsx:33 | ImageViewer>@message | 画像を取得できません。 | `Standard.ImageViewer.Failure` |  |  |
| Web/ImageViewer.tsx:33 | ImageViewer>@message | 画像を読み込んでいます。 | `Standard.ImageViewer.Loading` |  |  |
| Web/ImageViewer.tsx:33 | ImageViewer>@message | 表示する画像を選択してください。 | `Standard.ImageViewer.Unselected` |  |  |

## 対象 CMP-000085

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/ExpansionControl.tsx:24 | ExpansionControl>@label | すべて展開 | `Standard.Action.ExpandAll` |  |  |
| Web/ExpansionControl.tsx:25 | ExpansionControl>@label | すべて折り畳み | `Standard.Action.CollapseAll` |  |  |

## 対象 CMP-000087

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| definition.ts:8 | properties>label>default | 表示倍率 | `Standard.View.Zoom` |  |  |
| definition.ts:35 | composition>children>props>label | 縮小 | `Standard.View.ZoomOut` |  |  |
| definition.ts:36 | composition>children>props>label | 倍率 | `Standard.View.Scale` |  |  |
| definition.ts:37 | composition>children>props>label | 拡大 | `Standard.View.ZoomIn` |  |  |
| definition.ts:38 | composition>children>props>label | 全体表示 | `Standard.View.Fit` |  |  |

## 対象 CMP-000094

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Web/MainContent.tsx:36 | NarrowBar>@label | 表示する領域 | `Standard.Layout.ShownRegion` |  |  |
| Web/MainContent.tsx:38 | NarrowBar | へ戻る | `Standard.Navigation.BackTo` | name |  |
| Web/SplitPane.tsx:16 | SplitPane>@label | 一覧の幅 | `Standard.Layout.RegionWidth` | name |  |
| Web/ThreePane.tsx:45 | ThreePane>@label | 履歴の幅 | `Standard.Layout.RegionWidth` | name |  |
| Web/ThreePane.tsx:47 | ThreePane>@label | 変更ファイルの幅 | `Standard.Layout.RegionWidth` | name |  |

## 対象 SCR-000021

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| Structure/files.ts:16 | listing>group>frame()>text()>words() | 表示  | `Workbench.SourceControl.View.Label` |  |  |
| Structure/files.ts:16 | listing>group>frame()>text()>words() |  件　非表示の選択  | `Workbench.SourceControl.Change.HiddenFiles` | shown、total、hidden |  |
| Structure/files.ts:16 | listing>group>frame()>text()>words() |  件（操作対象外） | `Workbench.SourceControl.Change.HiddenFiles` | shown、total、hidden |  |
| Structure/files.ts:19 | listing>slots>empty>state()>when() | コミットを選択してください。 | `Workbench.SourceControl.Change.NoCommitSelected` |  |  |
| Structure/files.ts:19 | listing>slots>empty>state()>when() | 条件に一致する変更はありません。 | `Workbench.SourceControl.Change.NoMatches` |  |  |
| Structure/files.ts:19 | listing>slots>empty>state()>when() | 表示する変更はありません。 | `Workbench.SourceControl.Change.NoFiles` |  |  |
| Structure/files.ts:53 | committing>frame()>text()>words() |  ファイル　 | `Workbench.SourceControl.Commit.Totals` | count |  |
| Structure/files.ts:53 | committing>frame()>text()>words() | ステージ済み  | `Workbench.SourceControl.Commit.Totals` | count | 件数を引数で渡す |
| Structure/files.ts:55 | committing>frame()>frame()>group>text() | ステージ内容が変わりました | `Workbench.SourceControl.Commit.Moved` |  |  |
| Structure/files.ts:57 | committing>frame()>frame()>button()>words()>choose() | 入力を閉じる | `Workbench.SourceControl.Commit.CloseInput` |  |  |
| Structure/files.ts:57 | committing>frame()>frame()>button()>words()>choose()>choose() | コミット（下書き） | `Workbench.SourceControl.Commit.OpenDraft` |  |  |
| Structure/files.ts:57 | committing>frame()>frame()>button()>words()>choose()>choose() | コミット | `Workbench.SourceControl.Commit.Open` |  | コミットの入力を開く操作 |
| Structure/files.ts:63 | committing>group>props>label | コミットメッセージ | `Workbench.SourceControl.Commit.Message` |  |  |
| Structure/files.ts:63 | committing>group>props>placeholder | コミットメッセージ | `Workbench.SourceControl.Commit.Message` |  |  |
| Structure/files.ts:65 | committing>group>frame()>button() | 下書きを破棄 | `Workbench.SourceControl.Commit.DiscardDraft` |  |  |
| Structure/files.ts:66 | committing>group>frame()>button()>choose() | 対象を再確認 | `Workbench.SourceControl.Commit.Recheck` |  |  |
| Structure/files.ts:66 | committing>group>frame()>button()>choose() | コミットする | `Workbench.SourceControl.Commit.Run` |  |  |
| Structure/files.ts:73 | tree>props>label | 作業ツリーの変更 | `Workbench.SourceControl.Change.TreeRegion` |  |  |
| Structure/files.ts:74 | tree>slots>header>filter() | ステージ済み・未ステージのファイル名・パス | `Workbench.SourceControl.Change.FilterTree` |  |  |
| Structure/files.ts:75 | tree>slots>children>props>label | ステージ済みの高さ | `Workbench.SourceControl.Change.StagedHeight` |  |  |
| Structure/files.ts:76 | tree>slots>children>children>section() | ステージ済みの変更 | `Workbench.SourceControl.Change.Staged` |  |  |
| Structure/files.ts:76 | tree>slots>children>children>section()>button() | − ステージ解除 | `Workbench.SourceControl.Stage.Remove` |  | 「−」は図柄として分けた |
| Structure/files.ts:77 | tree>slots>children>children>section() | 未ステージの変更 | `Workbench.SourceControl.Change.Unstaged` |  |  |
| Structure/files.ts:78 | tree>slots>children>children>section()>button() | 変更を破棄 | `Workbench.SourceControl.Stage.Discard` |  |  |
| Structure/files.ts:79 | tree>slots>children>children>section()>button() | ＋ ステージ | `Workbench.SourceControl.Stage.Add` |  | 「＋」は図柄として分けた |
| Structure/files.ts:82 | tree>difference()>choose() | HEAD → ステージ | `Workbench.SourceControl.Change.HeadToStage` |  |  |
| Structure/files.ts:82 | tree>difference()>choose() | ステージ → 作業ツリー | `Workbench.SourceControl.Change.StageToTree` |  |  |
| Structure/files.ts:83 | tree>difference()>kept() | 差分 | 意味IDなし（技術キー） |  | 表示しない識別の値を、技術キー Diff にした |
| Structure/files.ts:89 | about>group>children>props>title | コミット詳細 | `Workbench.SourceControl.History.Detail` |  |  |
| Structure/files.ts:95 | about>group>children>children>frame()>frame()>frame()>text()>words() | 変更全体  | `Workbench.SourceControl.History.FileCount` | count |  |
| Structure/files.ts:95 | about>group>children>children>frame()>frame()>frame()>text()>words() |  ファイル | `Workbench.SourceControl.History.FileCount` | count |  |
| Structure/files.ts:103 | log>children>pane() | コミット | `Workbench.SourceControl.History.Commits` |  | 履歴の一覧の名前 |
| Structure/files.ts:104 | log>children>pane()>header>frame()>filter() | 件名・ID・作成者 | `Workbench.SourceControl.History.Filter` |  |  |
| Structure/files.ts:104 | log>children>pane()>header>strong()>words() | コミット | `Workbench.SourceControl.History.Commits` |  | 履歴の一覧の名前 |
| Structure/files.ts:105 | log>children>pane()>children>props>label | コミット | `Workbench.SourceControl.History.Commits` |  | 履歴の一覧の名前 |
| Structure/files.ts:106 | log>children>pane()>children>slots>empty>state()>choose() | 条件に一致するコミットはありません。 | `Workbench.SourceControl.History.NoMatches` |  |  |
| Structure/files.ts:106 | log>children>pane()>children>slots>empty>state()>choose() | コミットがありません。 | `Workbench.SourceControl.History.Empty` |  |  |
| Structure/files.ts:113 | log>children>pane() | 変更ファイル | `Workbench.SourceControl.Change.Files` |  |  |
| Structure/files.ts:115 | log>children>pane()>header>filter() | このコミットのファイル名・パス | `Workbench.SourceControl.Change.FilterCommitFiles` |  |  |
| Structure/files.ts:117 | log>children>pane()>header>frame()>frame()>strong()>text() | 変更ファイル | `Workbench.SourceControl.Change.Files` |  |  |
| Structure/files.ts:121 | log>children>pane()>children>listing() | 変更ファイル | `Workbench.SourceControl.Change.Files` |  |  |
| Structure/files.ts:123 | log>children>difference()>choose() | 変更内容 | `Workbench.SourceControl.Change.Contents` |  |  |
| Structure/files.ts:125 | log>children>difference()>kept() | 差分  | 意味IDなし（技術キー） |  | 表示しない識別の値を、技術キー Diff にした |
| Structure/others.ts:7 | review>pane() | 変更ファイル | `Workbench.SourceControl.Change.Files` |  |  |
| Structure/others.ts:9 | review>pane()>header>filter() | ファイル名・パス | `Workbench.SourceControl.Change.FilterReview` |  |  |
| Structure/others.ts:11 | review>pane()>header>frame()>frame()>strong()>words() | 変更ファイル | `Workbench.SourceControl.Change.Files` |  |  |
| Structure/others.ts:14 | review>pane()>header>frame()>frame()>group>words() | 非表示の選択  | `Workbench.SourceControl.Change.HiddenSelection` | hidden | 件数を引数で渡す |
| Structure/others.ts:14 | review>pane()>header>frame()>frame()>group>words() |  件 | `Workbench.SourceControl.Change.HiddenSelection` | hidden | 件数を引数で渡す |
| Structure/others.ts:18 | review>pane()>children>props>label | 変更ファイル | `Workbench.SourceControl.Change.Files` |  |  |
| Structure/others.ts:19 | review>pane()>children>slots>empty>state()>choose() | 条件に一致する変更はありません。 | `Workbench.SourceControl.Change.NoMatches` |  |  |
| Structure/others.ts:19 | review>pane()>children>slots>empty>state()>choose() | 変更はありません。 | `Workbench.SourceControl.Change.NoReviewFiles` |  |  |
| Structure/others.ts:28 | review>difference() | 変更内容 | `Workbench.SourceControl.Change.Contents` |  |  |
| Structure/others.ts:28 | review>difference()>kept() | 差分 | 意味IDなし（技術キー） |  | 表示しない識別の値を、技術キー Diff にした |
| Structure/others.ts:33 | section>empty>nodes()>state()>choose() | 利用者設定はありません。 | `Workbench.SourceControl.Ignore.NoOwn` |  |  |
| Structure/others.ts:33 | section>empty>nodes()>state()>choose() | 一致する設定はありません。 | `Workbench.SourceControl.Ignore.NoMatches` |  |  |
| Structure/others.ts:39 | ignore>pane() | 除外パターン | `Workbench.SourceControl.View.Ignore` |  |  |
| Structure/others.ts:40 | ignore>pane()>header>filter() | パターンを検索 | `Workbench.SourceControl.Ignore.Filter` |  |  |
| Structure/others.ts:41 | ignore>pane()>header>frame()>props>label | 除外パターンの開閉 | `Workbench.SourceControl.Ignore.Expansion` |  |  |
| Structure/others.ts:44 | ignore>pane()>children>props>label | 除外パターン | `Workbench.SourceControl.View.Ignore` |  |  |
| Structure/others.ts:45 | ignore>pane()>children>props>sections>section() | 利用者設定 | `Workbench.SourceControl.Ignore.Own` |  |  |
| Structure/others.ts:46 | ignore>pane()>children>props>sections>section() | CRDD標準 | `Workbench.SourceControl.Ignore.Standard` |  |  |
| Structure/others.ts:46 | ignore>pane()>children>props>sections>section()>text() | 読み取り専用 | `Standard.State.ReadOnly` |  |  |
| Structure/others.ts:49 | ignore>pane() | パターンの詳細 | `Workbench.SourceControl.Ignore.Detail` |  |  |
| Structure/others.ts:51 | ignore>pane()>header>frame()>frame()>button() | 削除 | `Standard.Action.Delete` |  |  |
| Structure/others.ts:52 | ignore>pane()>header>frame()>frame()>value | 🔒 読み取り専用 | `Standard.State.ReadOnly` |  | 錠の図柄を分けた |
| Structure/others.ts:56 | ignore>pane()>footer>props>label | パスの除外判定 | `Workbench.SourceControl.Ignore.JudgedPath` |  |  |
| Structure/others.ts:56 | ignore>pane()>footer>props>placeholder | リポジトリ相対パス | `Workbench.SourceControl.Ignore.RelativePath` |  |  |
| Structure/others.ts:57 | ignore>pane()>footer>button() | 判定 | `Workbench.SourceControl.Ignore.Judge` |  |  |
| Structure/others.ts:62 | ignore>pane()>children>frame()>group>frame()>props>label | 利用者設定に追加 | `Workbench.SourceControl.Ignore.Pattern` |  |  |
| Structure/others.ts:65 | ignore>pane()>children>frame()>group>frame()>frame()>button() | 閉じる | `Standard.Action.Close` |  |  |
| Structure/others.ts:66 | ignore>pane()>children>frame()>group>frame()>frame()>button() | 追加 | `Standard.Action.Add` |  |  |
| Structure/others.ts:69 | ignore>pane()>children>frame()>group>paragraph()>words() |  行目 | `Workbench.SourceControl.Ignore.Line` | line |  |
| Structure/others.ts:71 | ignore>pane()>children>frame()>value | パターンを選択してください。 | `Workbench.SourceControl.Ignore.Unselected` |  |  |
| Structure/others.ts:78 | subs>pane() | サブモジュール | `Workbench.SourceControl.View.Submodules` |  |  |
| Structure/others.ts:80 | subs>pane()>header>filter() | 名前・パス検索 | `Workbench.SourceControl.Submodule.Filter` |  |  |
| Structure/others.ts:81 | subs>pane()>header>props>label | 状態 | `Workbench.SourceControl.Submodule.State` |  |  |
| Structure/others.ts:83 | subs>pane()>children>props>label | サブモジュール | `Workbench.SourceControl.View.Submodules` |  |  |
| Structure/others.ts:84 | subs>pane()>children>slots>empty>state()>choose() | サブモジュールはありません。 | `Workbench.SourceControl.Submodule.Empty` |  |  |
| Structure/others.ts:84 | subs>pane()>children>slots>empty>state()>choose() | 条件に一致するサブモジュールはありません。 | `Workbench.SourceControl.Submodule.NoMatches` |  |  |
| Structure/others.ts:89 | subs>pane() | 参照しているコミット | `Workbench.SourceControl.Submodule.Reference` |  |  |
| Structure/others.ts:95 | subs>pane()>children>frame()>group>frame()>children>text() | 参照しているコミット | `Workbench.SourceControl.Submodule.Reference` |  |  |
| Structure/others.ts:96 | subs>pane()>children>frame()>group>frame()>paragraph()>words() | 親に記録した版　 | `Workbench.SourceControl.Submodule.Recorded` | version |  |
| Structure/others.ts:96 | subs>pane()>children>frame()>group>frame()>paragraph()>words() | 子の現在の版　 | `Workbench.SourceControl.Submodule.Present` | version |  |
| Structure/others.ts:96 | subs>pane()>children>frame()>group>frame()>paragraph()>words()>choose() | 未展開 | `Workbench.SourceControl.Submodule.NotExpanded` |  |  |
| Structure/others.ts:97 | subs>pane()>children>frame()>group>frame()>paragraph()>words()>choose() | 未コミットあり | `Workbench.SourceControl.Submodule.Dirty` |  |  |
| Structure/others.ts:97 | subs>pane()>children>frame()>group>frame()>paragraph()>words()>choose() | なし | `Workbench.SourceControl.Submodule.Clean` |  |  |
| Structure/others.ts:97 | subs>pane()>children>frame()>group>frame()>paragraph()>words() | 子の変更　 | `Workbench.SourceControl.Submodule.Dirty`・`Workbench.SourceControl.Submodule.Clean` |  | 有無ごとの文全体にした |
| Structure/others.ts:100 | subs>pane()>children>frame()>group>frame()>button() | 親の記録に合わせる | `Workbench.SourceControl.Submodule.Align` |  |  |
| Structure/others.ts:101 | subs>pane()>children>frame()>group>frame()>button() | 版を切り替え | `Workbench.SourceControl.Submodule.ChooseVersion` |  |  |
| Structure/others.ts:102 | subs>pane()>children>frame()>group>frame()>button() | 子の版を取得 | `Workbench.SourceControl.Submodule.Fetch` |  |  |
| Structure/others.ts:105 | subs>pane()>children>frame()>group>group>frame()>props>label | タグ | `Workbench.SourceControl.Submodule.Tag` |  |  |
| Structure/others.ts:106 | subs>pane()>children>frame()>group>group>frame()>button() | 切り替える | `Workbench.SourceControl.Submodule.Switch` |  |  |
| Structure/others.ts:108 | subs>pane()>children>frame()>group>value | 子の未コミット変更を整理してください。 | `Workbench.SourceControl.Submodule.DirtyAdvice` |  |  |
| Structure/others.ts:110 | subs>pane()>children>frame()>value | 子を選択してください | `Workbench.SourceControl.Submodule.Unselected` |  |  |
| Structure/rules.ts:4 | numbered>map()>source | CRDD標準 | `Workbench.SourceControl.Ignore.Standard` |  |  |
| Structure/rules.ts:4 | numbered>map()>source | 利用者設定 | `Workbench.SourceControl.Ignore.Own` |  |  |
| Structure/shared.ts:59 | widen>iconButton()>choose() | 分割に戻す | `Workbench.SourceControl.View.RestoreSplit` |  |  |
| Structure/shared.ts:59 | widen>iconButton()>choose() | 詳細を全幅で表示 | `Workbench.SourceControl.View.WidenDetail` |  |  |
| Structure/shared.ts:70 | band>frame()>frame()>frame()>toggle() | 左右比較 | `Workbench.SourceControl.Diff.Compare` |  |  |
| Structure/shared.ts:71 | band>frame()>frame()>frame()>toggle() | 折り返し | `Workbench.SourceControl.Diff.Wrap` |  |  |
| Structure/shared.ts:74 | band>frame()>frame()>text()>words() |  ファイル | `Workbench.SourceControl.Diff.FileCount` | count |  |
| Structure/shared.ts:74 | band>frame()>frame()>text()>words() | 選択  | `Workbench.SourceControl.Diff.FileCount` | count | 件数を引数で渡す |
| Structure/shared.ts:75 | band>frame()>frame()>frame()>props>label | 変更ファイルの開閉 | `Workbench.SourceControl.Diff.Expansion` |  |  |
| Structure/shared.ts:76 | band>frame()>frame()>frame()>move() | 前のファイル | `Workbench.SourceControl.Diff.PreviousFile` |  |  |
| Structure/shared.ts:77 | band>frame()>frame()>frame()>move() | 次のファイル | `Workbench.SourceControl.Diff.NextFile` |  |  |
| Structure/shared.ts:78 | band>frame()>frame()>frame()>move() | 前の変更 | `Workbench.SourceControl.Diff.PreviousChange` |  |  |
| Structure/shared.ts:79 | band>frame()>frame()>frame()>move() | 次の変更 | `Workbench.SourceControl.Diff.NextChange` |  |  |
| definition.ts:12 | views>label | 作業ツリー | `Workbench.SourceControl.View.Tree` |  |  |
| definition.ts:13 | views>label | 変更レビュー | `Workbench.SourceControl.View.Review` |  |  |
| definition.ts:14 | views>label | コミット履歴 | `Workbench.SourceControl.View.History` |  |  |
| definition.ts:15 | views>label | サブモジュール | `Workbench.SourceControl.View.Submodules` |  |  |
| definition.ts:16 | views>label | 除外パターン | `Workbench.SourceControl.View.Ignore` |  |  |
| definition.ts:29 | stateOf | 取得が必要 | `Workbench.SourceControl.Submodule.FetchRequired` |  |  |
| definition.ts:29 | stateOf | 未展開 | `Workbench.SourceControl.Submodule.NotExpanded` |  |  |
| definition.ts:29 | stateOf | 版違い | `Workbench.SourceControl.Submodule.VersionDiffers` |  |  |
| definition.ts:29 | stateOf | 展開済み | `Workbench.SourceControl.Submodule.Expanded` |  |  |
| definition.ts:42 | failed | 反映できませんでした。入力を保持しています。 | `Workbench.SourceControl.Result.Failed` |  |  |
| definition.ts:44 | lossOf>title | パターンを削除しますか？ | `Workbench.SourceControl.Message.DeleteRule` |  |  |
| definition.ts:44 | lossOf>loss |  のみを利用者設定から削除します。ファイルは残ります。 | `Workbench.SourceControl.Message.DeleteRuleLoss` | pattern |  |
| definition.ts:44 | lossOf>action | 削除 | `Standard.Action.Delete` |  |  |
| definition.ts:45 | lossOf>target | 件： | `Workbench.SourceControl.Message.DiscardChangesLoss`・`Workbench.SourceControl.Message.StagedLoss` | count、paths、partial | 断片をやめ、操作ごとの文全体にした |
| definition.ts:46 | lossOf>title | 変更を破棄しますか？ | `Workbench.SourceControl.Message.DiscardChanges` |  |  |
| definition.ts:46 | lossOf>loss | 未ステージの変更と未追跡ファイルを失います。ステージ済みの内容は残ります。 | `Workbench.SourceControl.Message.DiscardChangesLoss` | count、paths |  |
| definition.ts:46 | lossOf>action | 変更を破棄 | `Workbench.SourceControl.Stage.Discard` |  |  |
| definition.ts:47 | lossOf>loss |  のステージだけの編集は失われます。作業中の内容は残ります。 | `Workbench.SourceControl.Message.StagedLoss` | count、paths、partial |  |
| definition.ts:48 | lossOf>title | ステージを解除しますか？ | `Workbench.SourceControl.Message.Unstage` |  |  |
| definition.ts:48 | lossOf>action | ステージ解除 | `Workbench.SourceControl.Stage.Remove` |  |  |
| definition.ts:48 | lossOf>title | ステージ済みの内容を置き換えますか？ | `Workbench.SourceControl.Message.Replace` |  |  |
| definition.ts:48 | lossOf>action | 置き換える | `Workbench.SourceControl.Stage.Replace` |  |  |
| definition.ts:54 | confirm>children>group>words() | 実行権限がありません。対象を再確認してください。 | `Workbench.SourceControl.Status.Loading`・`Workbench.SourceControl.Status.Failure`・`Workbench.SourceControl.Status.Denied` |  | 意図した変更：一律の「実行権限がありません」をやめ、取得中・取得できない・読む権限がないを分ける |
| definition.ts:56 | confirm>children>frame()>button() | キャンセル | `Standard.Action.Cancel` |  |  |
| definition.ts:79 | types>ChildState | 取得が必要 | 意味IDなし（技術値） |  | 判定に使う値を技術値にした。表示の名前は Workbench.SourceControl.Submodule.FetchRequired |
| definition.ts:79 | types>ChildState | 未展開 | 意味IDなし（技術値） |  | 判定に使う値を技術値にした。表示の名前は Workbench.SourceControl.Submodule.NotExpanded |
| definition.ts:79 | types>ChildState | 版違い | 意味IDなし（技術値） |  | 判定に使う値を技術値にした。表示の名前は Workbench.SourceControl.Submodule.VersionDiffers |
| definition.ts:79 | types>ChildState | 展開済み | 意味IDなし（技術値） |  | 判定に使う値を技術値にした。表示の名前は Workbench.SourceControl.Submodule.Expanded |
| definition.ts:202 | properties>ruleMeaning>get | 再包含 | `Workbench.SourceControl.Ignore.Includes` |  |  |
| definition.ts:202 | properties>ruleMeaning>get | 除外 | `Workbench.SourceControl.Ignore.Excludes` |  |  |
| definition.ts:202 | properties>ruleMeaning>get | フォルダ | `Workbench.SourceControl.Ignore.Folder` |  |  |
| definition.ts:202 | properties>ruleMeaning>get | パターンに一致する項目 | `Workbench.SourceControl.Ignore.Matching` |  |  |
| definition.ts:203 | properties>adding>get>error | 利用者設定に同じパターンがあります。 | `Workbench.SourceControl.Ignore.Duplicate` |  |  |
| definition.ts:209 | properties>childStates>get>label | すべて | `Workbench.SourceControl.Submodule.AllStates` |  |  |
| definition.ts:215 | properties>leaveText>get>title | 下書きを破棄しますか？ | `Workbench.SourceControl.Message.DiscardDraft` |  |  |
| definition.ts:215 | properties>leaveText>get>loss | コミットメッセージだけを消します。ファイルは残ります。 | `Workbench.SourceControl.Message.DiscardDraftLoss` |  |  |
| definition.ts:215 | properties>leaveText>get>action | 破棄 | `Standard.Action.Discard` |  |  |
| definition.ts:216 | properties>leaveText>get>title | 入力中の内容を破棄しますか？ | `Workbench.SourceControl.Message.Leave` |  |  |
| definition.ts:216 | properties>leaveText>get>action | 破棄して移る | `Workbench.SourceControl.Message.DiscardAndLeave` |  |  |
| definition.ts:216 | properties>leaveText>get>loss>join()>filter() | コミットメッセージの下書き | `Workbench.SourceControl.Message.LeaveDraft`・`Workbench.SourceControl.Message.LeavePattern`・`Workbench.SourceControl.Message.LeaveBoth` |  | 語の連結をやめ、3つの条件ごとの文全体にした |
| definition.ts:216 | properties>leaveText>get>loss>join()>filter() | 追加中の除外パターン | `Workbench.SourceControl.Message.LeaveDraft`・`Workbench.SourceControl.Message.LeavePattern`・`Workbench.SourceControl.Message.LeaveBoth` |  | 語の連結をやめ、3つの条件ごとの文全体にした |
| definition.ts:216 | properties>leaveText>get>loss>join() | と | `Workbench.SourceControl.Message.LeaveDraft`・`Workbench.SourceControl.Message.LeavePattern`・`Workbench.SourceControl.Message.LeaveBoth` |  | 語の連結をやめ、3つの条件ごとの文全体にした |
| definition.ts:216 | properties>leaveText>get>loss | を消して移ります。 | `Workbench.SourceControl.Message.LeaveDraft`・`Workbench.SourceControl.Message.LeavePattern`・`Workbench.SourceControl.Message.LeaveBoth` |  | 語の連結をやめ、3つの条件ごとの文全体にした |
| definition.ts:266 | methods>dispatch>run>setResult() | 表示を更新しました | `Workbench.SourceControl.Result.Refreshed` |  |  |
| definition.ts:267 | methods>dispatch>run>setResult() | コミットしました | `Workbench.SourceControl.Result.Committed` |  |  |
| definition.ts:268 | methods>dispatch>run>setResult() |  件を処理しました | `Workbench.SourceControl.Result.Processed` | count |  |
| definition.ts:337 | methods>switchChild>setResult() | 親の変更を確認してください。自動ステージなし。 | `Workbench.SourceControl.Result.Switched` |  |  |
| definition.ts:340 | methods>fetchChild>run>setResult() | 子の版を取得しました。現在の版は変更していません。 | `Workbench.SourceControl.Result.Fetched` |  |  |
| definition.ts:393 | composition>group>slots>header>slots>title>group>text() | ソース管理 | `Workbench.Function.SourceControl` |  |  |
| definition.ts:395 | composition>group>slots>header>slots>views>props>label | 表示 | `Workbench.SourceControl.View.Label` |  |  |
| definition.ts:397 | composition>group>slots>header>slots>actions>button()>choose() | 履歴を表示 | `Workbench.SourceControl.History.Show` |  |  |
| definition.ts:397 | composition>group>slots>header>slots>actions>button()>choose() | 履歴を閉じる | `Workbench.SourceControl.History.Hide` |  |  |
| definition.ts:398 | composition>group>slots>header>slots>actions>iconButton() | 更新 | `Standard.Action.Refresh` |  |  |
| definition.ts:401 | composition>group>slots>header>slots>actions>group>iconButton()>choose() | 詳細を閉じる | `Workbench.SourceControl.View.CloseDetail` |  |  |
| definition.ts:401 | composition>group>slots>header>slots>actions>group>iconButton()>choose() | 詳細を開く | `Workbench.SourceControl.View.OpenDetail` |  |  |
| definition.ts:404 | composition>group>slots>header>slots>actions>iconButton() | 別タブで開く | `Standard.Action.OpenInNewTab` |  |  |
| definition.ts:411 | composition>group>slots>children>frame()>frame()>group>words() | 比較元　Directとの共通祖先  | `Workbench.SourceControl.Status.Comparison` | base、branch、head |  |
| definition.ts:411 | composition>group>slots>children>frame()>frame()>group>words() | 　コミット済みの変更のみ | `Workbench.SourceControl.Status.Comparison` | base、branch、head |  |
| definition.ts:415 | composition>group>slots>children>frame()>frame()>group>text()>words() | 　追跡先　 | `Workbench.SourceControl.Status.Head` | head、tracking |  |
| definition.ts:415 | composition>group>slots>children>frame()>frame()>group>text()>words()>choose() | 未設定 | `Standard.State.Unset` |  |  |
| definition.ts:418 | composition>group>slots>children>frame()>frame()>button() | 未コミットは作業ツリーへ | `Workbench.SourceControl.Status.ToTree` |  |  |
| definition.ts:419 | composition>group>slots>children>frame()>frame()>group>frame()>git() | フェッチ | `Workbench.SourceControl.Operation.Fetch` |  |  |
| definition.ts:419 | composition>group>slots>children>frame()>frame()>group>frame()>git() | プル | `Workbench.SourceControl.Operation.Pull` |  |  |
| definition.ts:419 | composition>group>slots>children>frame()>frame()>group>frame()>git() | プッシュ | `Workbench.SourceControl.Operation.Push` |  |  |
| definition.ts:419 | composition>group>slots>children>frame()>frame()>group>frame()>git() | マージ | `Workbench.SourceControl.Operation.Merge` |  |  |
| definition.ts:420 | composition>group>slots>children>frame()>frame()>button() | ＋ パターンを追加 | `Workbench.SourceControl.Ignore.Start` |  | 「＋」は図柄として分けた |
| definition.ts:421 | composition>group>slots>children>frame()>frame()>props>label | 履歴の表示 | `Workbench.SourceControl.History.Steps` |  |  |
| definition.ts:422 | composition>group>slots>children>frame()>frame()>props>options>label | 履歴 | `Workbench.SourceControl.History.StepCommits` |  |  |
| definition.ts:422 | composition>group>slots>children>frame()>frame()>props>options>label | 変更 | `Workbench.SourceControl.History.StepFiles` |  |  |
| definition.ts:422 | composition>group>slots>children>frame()>frame()>props>options>label | 差分 | `Workbench.SourceControl.History.StepDiff` |  |  |
| definition.ts:425 | composition>group>slots>children>frame()>group>frame()>toggle() | 一覧 | `Workbench.SourceControl.View.List` |  |  |
| definition.ts:426 | composition>group>slots>children>frame()>group>frame()>button() | 一覧へ | `Workbench.SourceControl.View.ToList` |  |  |
| definition.ts:427 | composition>group>slots>children>frame()>group>frame()>button() | 詳細 | `Workbench.SourceControl.View.Detail` |  |  |
| definition.ts:430 | composition>group>slots>children>state()>byStatus() | 変更を確認しています。 | `Workbench.SourceControl.Status.Loading` |  |  |
| definition.ts:430 | composition>group>slots>children>state()>byStatus() | 変更を取得できません。 | `Workbench.SourceControl.Status.Failure` |  |  |
| definition.ts:430 | composition>group>slots>children>state()>byStatus() | この作業領域を読む権限がありません。 | `Workbench.SourceControl.Status.Denied` |  |  |
| definition.ts:431 | composition>group>slots>children>state()>description>byStatus() | 更新で再試行してください。 | `Workbench.SourceControl.Status.FailureAdvice` |  |  |
| definition.ts:431 | composition>group>slots>children>state()>description>byStatus() | 作業領域の権限を確認してください。 | `Workbench.SourceControl.Status.DeniedAdvice` |  |  |
| definition.ts:432 | composition>group>slots>children>state()>choose() | Isolationを選ぶと共通祖先からの差分を確認できます。 | `Workbench.SourceControl.Status.NoReview` |  |  |
| definition.ts:432 | composition>group>slots>children>state()>choose() | メインのデータはこの見本にはありません。 | `Workbench.SourceControl.Status.NoContents` |  | 意図した変更：見本だけの説明を外した。見本は、応答の理由（model.reason）で同じ文を渡す |
| definition.ts:435 | composition>group>slots>children>state() | 共通祖先を取得できません。 | `Workbench.SourceControl.Status.NoBase` |  |  |
| definition.ts:443 | composition>group>props>title | 入力後に対象が変わりました | `Workbench.SourceControl.Message.Moved` |  |  |
| definition.ts:444 | composition>group>children>group>words()>choose() | 最新の対象を確認し直してください。 | `Workbench.SourceControl.Message.MovedAgain` |  |  |
| definition.ts:444 | composition>group>children>group>words()>choose()>concat() | 現在のステージ内容で確定します： | `Workbench.SourceControl.Message.CommitTargets` | paths |  |
| definition.ts:446 | composition>group>children>frame()>button() | キャンセル | `Standard.Action.Cancel` |  |  |
| definition.ts:447 | composition>group>children>frame()>button() | この内容で確定 | `Workbench.SourceControl.Commit.ConfirmRun` |  |  |

## 対象 UDC-000001

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| definition.ts:4 | title | 実行モニター | `Workbench.Execution.Monitor` |  |  |
| definition.ts:5 | statusNames>Loading | 取得中 | `Workbench.Execution.Fetching` |  |  |
| definition.ts:5 | statusNames>Failure | 取得不能 | `Workbench.Execution.Unavailable` |  |  |
| definition.ts:5 | statusNames>Denied | 閲覧範囲外 | `Workbench.Execution.OutOfScope` |  |  |
| definition.ts:9 | phrase | 実行中  | `Workbench.Execution.Counts` | running、waiting | 断片をやめ、件数を引数で渡す文全体にした |
| definition.ts:9 | phrase | 、判断待ち  | `Workbench.Execution.Counts` | running、waiting | 断片をやめ、件数を引数で渡す文全体にした |
| definition.ts:9 | phrase | 実行・判断待ちなし | `Workbench.Execution.NoneActive` |  | 件数がないときの文として分けた |
| definition.ts:52 | body>children>count() | 実行中 | `Workbench.Execution.Running` |  |  |
| definition.ts:52 | body>children>count() | 判断待ち | `Workbench.Execution.Waiting` |  |  |
| definition.ts:54 | body>state()>message | 実行の状況を取得しています。 | `Workbench.Execution.LoadingMessage` |  |  |
| definition.ts:55 | body>state()>message | 実行の状況を取得できません。 | `Workbench.Execution.FailureMessage` |  |  |
| definition.ts:56 | body>state()>message | このリポジトリの実行を閲覧する権限がありません。 | `Workbench.Execution.DeniedMessage` |  |  |
| definition.ts:57 | body>state()>message | 実行中・判断待ちの作業はありません。 | `Workbench.Execution.EmptyMessage` |  |  |
| definition.ts:59 | body>props>label | 作業領域ごとの実行 | `Workbench.Execution.ByWorkspace` |  |  |
| definition.ts:62 | body>props>sections>repeat()>extra>choose()>nodes()>children>value | 現在 | `Workbench.Execution.CurrentWorkspace` |  |  |
| definition.ts:63 | body>props>sections>repeat()>empty>nodes()>state()>message | この作業領域に実行中・判断待ちの作業はありません。 | `Workbench.Execution.EmptyWorkspaceMessage` |  |  |
| definition.ts:72 | body>props>sections>repeat()>children>nodes()>slots>trailing>value | 実行中 | `Workbench.Execution.Running` |  |  |
| definition.ts:73 | body>props>sections>repeat()>children>nodes()>slots>trailing>value | 判断待ち | `Workbench.Execution.Waiting` |  |  |
| definition.ts:166 | composition>group>slots>children>children>children>props>label | を閉じる | `Workbench.Execution.CloseMonitor` |  |  |
| definition.ts:175 | composition>group>group>children>children>children>children>value | を閉じる | `Workbench.Execution.CloseMonitor` |  |  |

## 対象 UDC-000002

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| definition.ts:6 | changeKinds>Added | 追加 | `Workbench.SourceControl.Change.Added` |  |  |
| definition.ts:6 | changeKinds>Modified | 変更 | `Workbench.SourceControl.Change.Modified` |  |  |
| definition.ts:6 | changeKinds>Deleted | 削除 | `Workbench.SourceControl.Change.Deleted` |  |  |
| definition.ts:6 | changeKinds>Renamed | 名前変更 | `Workbench.SourceControl.Change.Renamed` |  |  |
| definition.ts:7 | changeKinds>Untracked | 未追跡 | `Workbench.SourceControl.Change.Untracked` |  |  |
| definition.ts:7 | changeKinds>Conflicted | 競合 | `Workbench.SourceControl.Change.Conflicted` |  |  |
| definition.ts:7 | changeKinds>Submodule | サブモジュール | `Workbench.SourceControl.Change.Submodule` |  |  |
| definition.ts:7 | changeKinds>Unknown | 種別不明 | `Workbench.SourceControl.Change.Unknown` |  |  |
| definition.ts:33 | properties>changeMark>get |  競合 | `Workbench.SourceControl.Change.Conflicted` |  |  |

## 対象 UDC-000004

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| definition.ts:4 | dueNames>Overdue | 期限切れ | `Workbench.Attention.Overdue` |  |  |
| definition.ts:4 | dueNames>Today | 今日が期限 | `Workbench.Attention.DueToday` |  |  |
| definition.ts:4 | dueNames>Later | 期限 | `Workbench.Attention.DueLater` |  |  |
| definition.ts:46 | composition>slots>overline>children>group>group>spoken | （元  | `Workbench.Attention.Origin` |  | 意図した変更：読み上げの括弧を外した |
| definition.ts:53 | composition>slots>supporting>value>concat() | 依頼元　 | `Workbench.Attention.Requester` | requester |  |

## 対象 UI-000021

| 位置 | 配置 | 元の文言 | 意味ID | 引数 | 変更・理由 |
|---|---|---|---|---|---|
| definition.ts:109 | composition>props>titleBarContent>leading>nodes()>field() | リポジトリ | `Workbench.Entity.Repository` |  |  |
| definition.ts:111 | composition>props>titleBarContent>leading>nodes()>field()>manage>manage() | リポジトリ管理 | `Workbench.Entity.Repository` |  | 渡す値は技術キー repositories にした。操作の名前は Standard.Action.Manage で表す |
| definition.ts:114 | composition>props>titleBarContent>leading>nodes()>field() | ワークスペース | `Workbench.Entity.Workspace` |  | 意図した変更：「ワークスペース」を「作業領域」へ統一 |
| definition.ts:117 | composition>props>titleBarContent>leading>nodes()>field()>manage>manage() | ワークスペース管理 | `Workbench.Entity.Workspace` |  | 渡す値は技術キー workspaces にした。操作の名前は Standard.Action.Manage で表す |
| definition.ts:121 | composition>props>titleBarContent>trailing>nodes()>props>label | 外観 | `Workbench.Appearance.Label` |  |  |
| definition.ts:122 | composition>props>titleBarContent>trailing>nodes()>slots>trigger>props>label>concat() | 外観： | `Standard.Format.Labeled` | label、value |  |
| definition.ts:129 | composition>props>titleBarContent>trailing>nodes()>group>field() | 外観 | `Workbench.Appearance.Label` |  |  |
| definition.ts:140 | composition>props>functionBarContent>secondary>id | ユーザー管理 | 意味IDなし（技術キー） |  | 行き先の技術キーにした。表示の名前は Workbench.Function.Users |
| definition.ts:140 | composition>props>functionBarContent>secondary>label | ユーザー管理 | `Workbench.Function.Users` |  |  |
| definition.ts:140 | composition>props>functionBarContent>secondary>id | 設定 | 意味IDなし（技術キー） |  | 行き先の技術キーにした。表示の名前は Workbench.Function.Settings |
| definition.ts:140 | composition>props>functionBarContent>secondary>label | 設定 | `Workbench.Function.Settings` |  |  |
| definition.ts:141 | composition>props>functionBarContent>profile>id | プロフィール | 意味IDなし（技術キー） |  | 行き先の技術キーにした。表示の名前は Workbench.Function.Profile |
| definition.ts:141 | composition>props>functionBarContent>profile>label | プロフィール | `Workbench.Function.Profile` |  |  |
| functions.ts:3 | functions>label | サマリー | `Workbench.Function.Summary` |  |  |
| functions.ts:4 | functions>label | 計画と作業 | `Workbench.Function.Plan` |  |  |
| functions.ts:5 | functions>label | トピック | `Workbench.Function.Topics` |  |  |
| functions.ts:6 | functions>label | 会議 | `Workbench.Function.Meetings` |  |  |
| functions.ts:7 | functions>label | ファイル | `Workbench.Function.Files` |  |  |
| functions.ts:8 | functions>label | ソース管理 | `Workbench.Function.SourceControl` |  |  |

## Checklist

- [x] 移行前の全箇所に、意味IDか対象外の理由を付けた
- [x] 意図した変更を理由と一緒に示した
