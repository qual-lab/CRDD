# UDC-000003 Commit History Item

成果物種別: 部品定義

- UDC ID: `UDC-000003`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 旧 ID: [CMP-000078](../CMP-000078/component_definition.md)
- 所属: [UI-000021](../UI-000021/ui_definition.md)
- 技術キー: `Components/CommitHistoryItem`
- 対象資産版: `ds.6`
- 操作見本: [Commit History Item](../../Design_System/Products/Workbench/Components/CommitHistoryItem/commit_history_item.html)

## 概要と責務

コミットの件名・作成者・日時と履歴のつながりを読みます。

List Item の Primary に、履歴のつながりを示す縦の線と節の印を加えて一行を表す。
分岐・合流の図は持たない。

<a id="k001"></a>
### K001 使い方と使い分け

コミット履歴の行に使う。

| 位置 | 置くもの |
|---|---|
| 先頭（Leading、Stretch） | 1px の縦の線と、上下の中央の節の印 |
| 表題 | 件名 |
| 補足 | 作成者と日時 |
| 末尾 | ID |

## 設計根拠

List Item を使う製品固有の部品（Custom）として、業務の意味の表現を汎用部品と分けて独立に変更・検証するため登録する。

## 適用条件・保証

- 縦の線は行の上下の端までつなぎ、行の間に隙間を作らず、行の高さが違っても切れない。
- 縦の線は選択・Hover で動かない。
- 線と印は装飾として読み上げから外す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 のコミット履歴の行を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　構成部品を自身が直接使う部品に限った（Text は List Item・Identifier を経由する利用として導出する）。
継承の判断：List Item・Tree Item・Container 等をそのまま置き、それらの属性を変えないため、継承ではなく利用とする。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect にした（旧 select）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
大きさは部品自身の Container だけで指定し、行（Row）の寸法としては公開しない。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。

第1版　List Item を使う Custom 部品として発行。
