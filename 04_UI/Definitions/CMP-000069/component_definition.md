# CMP-000069 Page Header

成果物種別: 部品定義

- CMP ID: `CMP-000069`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/PageHeader`
- 対象資産版: `ds.6`
- 操作見本: [Page Header](../../Design_System/Products/Standard/Components/PageHeader/page_header.html)

## 概要と責務

画面の名称と画面全体に対する操作をまとめます。

画面の見出しの帯に、タイトル（title）・表示の切替（views、例：Tabs）・右側の操作（actions）の3つの領域を並べる。
各領域の中身は差し替えられ、操作とその並びは利用側（SCR）が組む。

<a id="k001"></a>
### K001 使い方と使い分け

利用側が、Main Content の見出しの領域（Base）に置く。

| 操作 | 置き場所 |
|---|---|
| 更新・別タブ表示など | 右側の操作。更新→別タブ表示の順 |
| 左右の領域の見せ方の切替（[Split Switcher](../CMP-000103/component_definition.md)） | 右側の操作の末尾。領域の中に、拡大や復元の操作を重ねない |

## 設計根拠

- Variant は Primary だけとする。
- 各領域の部品（Tabs・Icon Button など）の外観は各部品が持ち、ここで上書きしない。
- NarrowHeader.PaddingBlock は共通枠の狭い幅の上下の余白で、Header.PaddingBlock は広い幅だけに効く。

## 適用条件・保証

幅が足りないときは折り返す。
右側の操作は、次の行へ回っても行の末尾にそろえる。
表示の切替と右側の操作は、上に重ねる共通の表示（通知など）に覆わせない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:317,review-desk:798）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

右側の操作が次の行へ回ったときも、行の末尾にそろうようにした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/split-and-density.md)）。

第1版（候補）　PAT-000006 の責務を再配置し、タイトル・表示の切替・右側の操作の3つの領域を差し替えられるようにした。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
上下の余白・間隔・行の間隔と、表示の切替の位置（Views.Placement：Inline・Below）を Token にした。
共通枠の狭い幅の上下の余白（NarrowHeader.PaddingBlock）を Token にした。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、共通の寸法の属性を公開した。
表示の切替・操作が空のときは領域を出さない。
