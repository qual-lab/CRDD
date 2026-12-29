# CMP-000047 Table

成果物種別: 部品定義

- CMP ID: `CMP-000047`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Table`
- 対象資産版: `ds.6`
- 操作見本: [Table](../../Design_System/Products/Standard/Components/Table/table.html)

## 概要と責務

複数の記録を共通の列で比較します。

静的な表の見出し（Header）・行（Row）・セル（Cell）を持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| 場面 | 使うもの |
|---|---|
| 静的な表（Markdown の表を含む） | Table |
| 並べ替え・選択・編集・列の固定が要る一覧 | Table ではなく、別のデータグリッド（Table はこれらを持たない） |

## 設計根拠

- List に統合しない。
- Markdown から描画する表も、見た目は Table が持つ。
- Header・Row・Cell は Table の部位であり、別に登録しない。

## 適用条件・保証

- 行が0件のときは見出しを残し、本文の位置に利用側が渡す State View を置く。
- 見出しのセルには文字以外の要素も置け、列ごとに揃え（左・中央・右）を指定できる。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:237）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　選定案から独立抽出し、見出しのセルに文字以外の要素と列ごとの揃えを指定できるようにした。
構成部品を自身が直接使う部品に限った（0件時に empty で受け取る State View は組み立てる側の直接利用として数え、0件時の表示の決まりは維持する）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、共通の寸法の属性を公開した。
