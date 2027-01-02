# CMP-000080 Legend Item

成果物種別: 部品定義

- CMP ID: `CMP-000080`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/LegendItem`
- 対象資産版: `ds.6`
- 操作見本: [Legend Item](../../Design_System/Products/Standard/Components/LegendItem/legend_item.html)

## 概要と責務

凡例の一項目で、印・名前・値を示します。

印・名前（必須）・値（任意）を持つ。

<a id="k001"></a>
### K001 使い方と使い分け

凡例の項目を一つずつ示すときに使う。
印は Square・Circle・Line・Arrow から選ぶ。

| 項目 | 状態 |
|---|---|
| 押せる項目 | Default・Hover・Pressed・Disabled を持ち、焦点は重ねる |
| 表示だけの項目 | 無効の見た目を持たない |

## 設計根拠

印の色はこの部品で決めず、利用側が渡す（系列の自動配色か意味色）。
押せる項目だけに細い枠を付け、表示だけの項目と見分ける。
枠・背景・文字に印の色を使わない。

## 適用条件・保証

0 と値なしを区別する。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （daily-summary:119,work-desk:143,work-graph:113）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect にした（旧 select）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第1版　Tree・Board・Timeline・Dependency・Charts の再設計で発行。
