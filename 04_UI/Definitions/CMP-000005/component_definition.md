# CMP-000005 Button

成果物種別: 部品定義

- CMP ID: `CMP-000005`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Button`
- 対象資産版: `ds.6`
- 操作見本: [Button](../../Design_System/Components/Button/button.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:55,button-controls:66）を照合。Primary／Secondary／Danger／Toggle。Action／Toggle、選択中非活性・押下・Focus。Menuを分離しText/Labelを内部指定。個別採用と本体移植は未決。
Variant は Primary・Secondary・Danger・Toggle の4つとし、Ghost と文字リンク型の外観は持たない。
文字だけの補助操作は Secondary とし、実際の移動先を持つ参照は Link、行の選択肢は Menu Item など意味に合う部品へ移した。
密度（Standard／Compact）は持たず、外寸は標準操作高（`Base/Interactive/Control/Height`）、左右の余白は Button が持つ。
文字の書式は Text の Variant が決め、Button は文字の大きさを上書きしない。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第3版　CMP-000005・CMP-000007 の責務を再配置。

第2版　主・補助の強弱と危険操作のホバー、押下と焦点を選定案に合わせた。

第1版　共通設計 ds.2 の粒度見直しで発行。
