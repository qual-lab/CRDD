# CMP-000014 List Item

成果物種別: 部品定義

- CMP ID: `CMP-000014`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/ListItem`
- 対象資産版: `ds.6`
- 操作見本: [List Item](../../Design_System/Products/Standard/Components/ListItem/list_item.html)

## 概要と責務

一覧の一行で、対象の名称と補足を読み分けます。

一覧の一行の見た目・構造・操作状態を持つ。
並び・グループ・選択の方式は List、製品固有の内容は Custom 部品が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

一覧の一行として、対象の名称と補足を示す場面で使う。

| Variant | 内容 |
|---|---|
| Primary | 表題と任意の補足 |
| Compact | 密な1行。上下の余白を詰め、表題は通常の太さで示す |
| Detailed | 上の補足・表題・下の補足 |
| Base | 内部の並びを自由に置く |

- 表題と補足の行間は公開入力（lineSpacing）の Standard（既定）と Tight で選び、利用側は中の要素を指定しない。
- 詰めた行が続き、読む行を追いにくい一覧では、行の下端に控えめな区切り線（divided）を引ける。行の高さは変わらない。
- 押せる行の中に別の操作を置かない。

## 設計根拠

- 部位は Container、Leading（Center／Stretch）、Content、Trailing、Chevron、焦点線。
- 選択は背景と左端の印で示し、選択・Hover で文字の色・太さは変えない。
- 旧名 List Row から、同じ責務のまま名称を改めた（ID は継承）。

## 適用条件・保証

- 操作状態は、未選択・選択中のそれぞれに Default・Hover・Pressed・Disabled を持ち、焦点は重ねる。
- 押せる行は中の部品へ押せる面の中であることを伝え、Identifier はコピーの操作を出さない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:33,topic-desk:98）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

行の区切り線（divided）を加え、Compact の上下の余白を詰めた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/split-and-density.md)）。

第3版（候補）　責務を再配置し、表題と補足の行間を公開入力（lineSpacing）で選べるようにし、押せる行の中の Identifier がコピーの操作を出さないようにした。
各 Variant が自身の Token で描くようにし、共通の値は Base が持つ向き（Base → Primary・Compact・Detailed）にした。最小の高さは Compact にも明示した（従来は Primary の値が届いていた）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect にした（旧 select）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
利用側から class を渡す入力（旧 className）を撤去した。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第2版（候補）　補足色と文字の強弱を維持し、選択とホバーの重なりを区別する。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
