# CMP-000059 Legend

成果物種別: 部品定義

- CMP ID: `CMP-000059`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Legend`
- 対象資産版: `ds.6`
- 操作見本: [Legend](../../Design_System/Products/Standard/Components/Legend/legend.html)

## 概要と責務

図の色や記号が表す意味と値を並べます。

項目は Legend Item を並べる。

<a id="k001"></a>
### K001 使い方と使い分け

一つの凡例を複数の図で共有できる。

| Variant | 並べ方 |
|---|---|
| Primary | 横に並べて折り返す |
| Vertical | 縦 |
| Spread | 両端に広げる |

## 設計根拠

図とは独立した部品とする。

## 適用条件・保証

系列の型に依存しない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （daily-summary:119,work-desk:143）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、共通の寸法の属性を公開した。

第1版　CMP-000023 の責務を再配置。
