# CMP-000062 Card

成果物種別: 部品定義

- CMP ID: `CMP-000062`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: CMP-000061
- 技術キー: `Components/Card`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合した。
  公開前のため旧URLの転送ページは置かず、参照は後継の見本へ書き換えた。

現行参照：[Container](../CMP-000061/component_definition.md) の Card。
選べるかは Selectable（既定 OFF）で指定し、選択は親が持つ。
以下は廃止前の履歴。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:140）を照合。Board等の情報単位。選択・Hover・Focus、警告文、長文。見た目違いのみで種類を増やさない。個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

廃止　Container の Card へ統合（Layout 再編）。

第1版　選定案から独立抽出。
