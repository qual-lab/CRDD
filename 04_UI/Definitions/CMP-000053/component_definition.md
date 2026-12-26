# CMP-000053 Timeline

成果物種別: 部品定義

- CMP ID: `CMP-000053`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Timeline`
- 対象資産版: `ds.6`
- 操作見本: [Timeline](../../Design_System/Components/Timeline/timeline.html)
- 素材キー: next-column previous-column
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:165）を照合。
Tree を時間の軸へ広げる。
行は Tree と同じ可視行で、名称の領域と時間の領域が同じ ID・高さ・順序で並ぶ。
日・週・全期間、今日、前後の移動、名称の幅 小／中／大、すべて展開を持つ。
すべて展開・すべて折り畳みは Expansion Control で示し、開いていない枝がないときは「すべて展開」、開いた枝がないときは「すべて折り畳み」を無効にする。
見出し（月・日・曜日、今日の印、週の境）は上に、名称は左に残す。
名称の幅の切替は左上の隅に、表示中の月と今日とともに置く。
土日の列は薄く塗る。
期間は Timeline Bar、期限は Timeline Marker の Primary、節目は Milestone で示し、未設定は文字で示す。
期間・期限・節目の読み上げ名と範囲外の文字は種類と日付で示し、種類の文言は利用側が渡せる（既定は期間・期限・節目）。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000048](../CMP-000048/component_definition.md) 第1版
- [CMP-000049](../CMP-000049/component_definition.md) 第1版
- [CMP-000032](../CMP-000032/component_definition.md) 第3版
- [CMP-000054](../CMP-000054/component_definition.md) 第1版
- [CMP-000024](../CMP-000024/component_definition.md) 第2版
- [CMP-000005](../CMP-000005/component_definition.md) 第3版
- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000085](../CMP-000085/component_definition.md) 第1版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　PAT-000008 の責務を再配置し、すべて展開・すべて折り畳みの組を Expansion Control へ置き換えた。
行の区切り線を Tree Item の Timeline へ移し、間隔・余白・日付の行高の直書きを Token にした。
