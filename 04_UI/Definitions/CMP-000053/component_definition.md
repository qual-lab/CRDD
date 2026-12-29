# CMP-000053 Timeline

成果物種別: 部品定義

- CMP ID: `CMP-000053`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Timeline`
- 対象資産版: `ds.6`
- 操作見本: [Timeline](../../Design_System/Products/Standard/Components/Timeline/timeline.html)

## 概要と責務

Tree の行を共通の日付軸に並べます。

行は Tree と同じ可視行で、時間の軸へ広げる。

<a id="k001"></a>
### K001 使い方と使い分け

| 示すもの | 使う部品 |
|---|---|
| 期間 | Timeline Bar |
| 期限 | Timeline Marker の Primary |
| 節目 | Timeline Marker の Milestone |
| 未設定 | 文字 |

- 表示の範囲は、日・週・全期間から選ぶ。
- 今日への移動、前後の移動、名称の幅（小／中／大）の切替、すべて展開を持つ。

## 設計根拠

- 名称の領域と時間の領域は、同じ ID・高さ・順序で並べる。
- 見出し（月・日・曜日、今日の印、週の境）は上に、名称は左に残す。
- 名称の幅の切替は左上の隅に、表示中の月と今日とともに置く。
- 土日の列は薄く塗る。

## 適用条件・保証

- 名称の領域と時間の領域のどちらを押しても、その行を選択する。
- すべて展開・すべて折り畳みは Expansion Control で示す。開いていない枝がないときは「すべて展開」、開いた枝がないときは「すべて折り畳み」を無効にする。
- 期間・期限・節目・未設定・範囲外を区別する。
- 期間・期限・節目の読み上げ名と範囲外の文字は、種類と日付で示す。種類の文言は利用側が渡せる（既定は期間・期限・節目）。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:165）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　PAT-000008 の責務を再配置し、すべて展開・すべて折り畳みの組を Expansion Control へ置き換えた。
行の区切り線を Tree Item の Timeline へ移し、間隔・余白・日付の行高の直書きを Token にした。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect、開閉の通知を onExpandedChange にした（旧 select・change）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
