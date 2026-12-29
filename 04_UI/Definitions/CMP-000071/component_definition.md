# CMP-000071 Tool Bar

成果物種別: 部品定義

- CMP ID: `CMP-000071`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/ToolBar`
- 対象資産版: `ds.6`
- 操作見本: [Tool Bar](../../Design_System/Products/Standard/Components/ToolBar/tool_bar.html)

## 概要と責務

同じ対象に作用する操作を一列にまとめます。

操作群・区切り・折返しの配置だけを持つ。
操作の意味・可否・処理と、どの操作をどの群に置くかは利用側が渡す。

<a id="k001"></a>
### K001 使い方と使い分け

同じ対象に作用する操作を並べるときに使う。
構成は、日程・Graph・Files で異なる。

| 置くもの | 渡し方 |
|---|---|
| 操作のまとまり | groups。群ごとに区切って並ぶ |
| 右端へ寄せる末尾の群 | end |

## 設計根拠

- Variant は Primary だけとする。
- 群の区切りは Divider の Vertical とし、Separator の部位（Separator.Container.HeightMode など）で受ける。

## 適用条件・保証

- 幅が足りないときは群ごとに折り返す。
- label を渡すと、群全体を一つのまとまり（group）として読み上げる。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:114,work-graph:23,review-desk:297）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　選定案から独立抽出し、操作群・区切り・末尾の群の配置を持つようにした。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
群の間の区切り線の長さを自身の Token にした。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
区切り線の属性を、Divider と同じ Separator.Container で受ける（旧 Separator.HeightMode）。
