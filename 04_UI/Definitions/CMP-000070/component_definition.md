# CMP-000070 Filter Bar

成果物種別: 部品定義

- CMP ID: `CMP-000070`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/FilterBar`
- 対象資産版: `ds.6`
- 操作見本: [Filter Bar](../../Design_System/Products/Standard/Components/FilterBar/filter_bar.html)

## 概要と責務

一覧の対象を絞り、該当数を確認します。

検索欄・追加の条件（children）・まとめて戻す操作・件数を並べる。
条件の意味・適用・戻し方は利用側が決める。

<a id="k001"></a>
### K001 使い方と使い分け

| 場面 | 置き場所 |
|---|---|
| 通常 | パネル外 |
| 列ごとに絞り込む | 列内 |

| 戻すもの | 使う操作 |
|---|---|
| 検索語 | 検索欄（Text Field の Search）の× |
| 条件をまとめて | 「絞り込みを解除」。利用側が reset を渡したときだけ示す |

一覧への操作群を置くときは、actions を渡す。

## 設計根拠

- Variant は Primary だけとする。
- 区切り線は Separator の部位（Separator.Container.HeightMode など）で受ける。
- 折り返しの基準の幅は Bar.Width で持つ。

## 適用条件・保証

- actions を渡すと、Divider で区切った後に操作群を置く。
- 幅が足りないときは折り返す。
- 送らずに固定した所へ置くときは keepClear を渡し、画面に重ねる共通の表示（通知など）に覆わせない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:63,topic-desk:98,button-controls:51）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　PAT-000002 の責務を再配置し、区切りの後に一覧への操作群（actions）を置けるようにした。
検索語の消去を検索欄の×に任せ、条件をまとめて戻す操作は reset を渡したときだけ示すようにした。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
検索の入力を value・onChange にした（旧 query・set）。
区切り線の長さを自身の Token にした。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
折り返しの基準の幅を、直書きの値から自身の Token（Bar.Width）に移した。
区切り線の属性を、Divider と同じ Separator.Container で受ける（旧 Separator.HeightMode）。
件数は [Count](../CMP-000098/component_definition.md) を置き、件数の色の Token を Count へ移した。
