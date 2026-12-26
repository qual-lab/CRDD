# CMP-000032 Timeline Bar

成果物種別: 部品定義

- CMP ID: `CMP-000032`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 技術キー: `Components/TimelineBar`
- 対象資産版: `ds.6`
- 操作見本: [Timeline Bar](../../Design_System/Components/TimelineBar/timeline_bar.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:184）を照合。
開始と終了がある期間の印。
表示範囲の外へ続く側は矢じりで示す。
範囲内・同じ日・片側へ続く・両側へ続く・範囲より前・範囲より後を区別し、幅を負にしない。
範囲外は向きと元の日付を文字で示す。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000054](../CMP-000054/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第3版　CMP-000032 の責務を再配置。

第2版　日程の補足をポインターとキーボードの両方で表示する。

第1版　選定版D trial.27 の構成要素を再分析して発行。
