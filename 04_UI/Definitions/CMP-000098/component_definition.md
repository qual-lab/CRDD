# CMP-000098 Count

成果物種別: 部品定義

- CMP ID: `CMP-000098`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Count`
- 対象資産版: `ds.6`
- 操作見本: [Count](../../Design_System/Products/Standard/Components/Count/count.html)

## 概要と責務

総数のうち、いま何件を示しているか、何件を選んでいるかを伝えます。

数え方は利用側が決める。

<a id="k001"></a>
### K001 使い方と使い分け

| 数えるもの | mode |
|---|---|
| 総数のうち、絞り込みの後に表示している件数 | Shown（標準） |
| 総数のうち、選んでいる件数 | Selected |

- 作業領域の見出しに置くときは、見出しの名前と行の高さをそろえるため、置く側が `Label.Text.LineHeight` を渡す。

## 設計根拠

- 文の形は製品の文言（`Standard.Count.Shown`・`Standard.Selection.Count`）が持ち、文字を組み立てない。
- 書式は [Text](../CMP-000034/component_definition.md) の BodySmall、色は補足の文字と同じ色とする。

## 適用条件・保証

- 0件も件数として示す。未取得の間は、0件と混同しないよう置かない。
- 件数が変わると、いまの操作を妨げずに読み上げる。

## 検証・未決事項

操作見本は架空データで、実環境・実機・読み上げソフトは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　[Text](../CMP-000034/component_definition.md) の公開入口 TextCount から独立させた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/layout-entries.md)）。
[Filter Bar](../CMP-000070/component_definition.md) と [Container](../CMP-000061/component_definition.md) の Panel が別々に指定していた件数の色を、自身の Token にまとめた。
見出しに置く件数の行の高さは、置く側が渡す。
