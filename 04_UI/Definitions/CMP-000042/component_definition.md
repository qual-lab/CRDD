# CMP-000042 Navigation Item

成果物種別: 部品定義

- CMP ID: `CMP-000042`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: CMP-000006
- 技術キー: `Components/NavigationItem`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合した。
  公開前のため旧URLの転送ページは置かず、参照は後継の見本へ書き換えた。

現行参照：[Icon Button](../CMP-000006/component_definition.md) の Navigation。以下は統合前の履歴。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （app:15,access-desk:53）を照合。Current、Hover、Focus、Disabledを分離。CurrentはToggleの選択状態と異なる。
図柄は Icon の Small に固定し、操作は Icon Button に任せる。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 統合の理由

Navigation Item は Icon Button と Icon を組んだだけで、操作・状態・Tooltip を Icon Button に任せていた。
同じ操作を二か所で定義しないよう、現在地を持つ入口を Icon Button の Variant（Navigation）として一度だけ定義する。
Token の旧新対応と理由は[確認結果](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#navigation-transfer)に記録する。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　CMP-000006 の責務を再配置。
