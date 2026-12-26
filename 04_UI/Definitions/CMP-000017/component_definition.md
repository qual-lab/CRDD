# CMP-000017 Progress Bar

成果物種別: 部品定義

- CMP ID: `CMP-000017`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/ProgressBar`
- 対象資産版: `ds.6`
- 操作見本: [Progress Bar](../../Design_System/Components/ProgressBar/progress_bar.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （daily-summary:116）を照合。
一つの値の進み具合。
色の Default／Success／Warning／Error は利用側が決め、100％でも自動で変えない。
分母がある 0％と、算出できない場合を区別する。
見出し（例：完了）は既定で棒の左に出し、何の進み具合かが置き場所から分かるときは隠して読み上げの名前だけに使える。
推移や状態の内訳は Line Chart・Bar Chart で示し、これで代用しない。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第2版（候補）　棒の最小の長さと数値の最小の幅を公開入力（trackWidth・valueWidth）にし、置き場所から内部の変数で受け取る方式をやめた。間隔と既定の棒の長さを Token にした。

第2版　CMP-000017 の責務を再配置。

第1版　共通設計 ds.2 の粒度見直しで発行。
