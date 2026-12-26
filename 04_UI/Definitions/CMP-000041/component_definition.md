# CMP-000041 Radio Button

成果物種別: 部品定義

- CMP ID: `CMP-000041`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/RadioButton`
- 対象資産版: `ds.6`
- 操作見本: [Radio Button](../../Design_System/Components/RadioButton/radio_button.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:605）を照合。単一項目の選択・非選択、無効、Focus。説明文の有無。
Variations は選択状態 OFF・ON と Default・Hover・Disabled を比較する。
個別採用と本体移植は未決。
項目単位の背景・不透明度・焦点の Token は Radio Group から移し、余白と間隔は Radio Button に新設した。
行の最小の高さは標準操作高（PC 36px、タッチ環境 44px）で、印は 16px のまま、長いラベルや説明では行を伸ばす。
名前は label の文だけとし、説明は別の id で `aria-describedby` に入れて名前に混ぜない。
単独で到達できる選択していない Radio Button は焦点を受けてよい。
Radio Button を単独で並べる場合も、選択肢ごとに同じ `name` を共有する範囲を利用側が決める。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　CMP-000026 の責務を再配置。
