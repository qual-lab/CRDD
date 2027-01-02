# CMP-000012 Accordion Item

成果物種別: 部品定義

- CMP ID: `CMP-000012`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/AccordionItem`
- 対象資産版: `ds.6`
- 操作見本: [Accordion Item](../../Design_System/Products/Standard/Components/AccordionItem/accordion_item.html)

## 概要と責務

一つの見出しで補足内容を開閉します。

見出し・本文・下部は Container、境界は Divider を使う。

<a id="k001"></a>
### K001 使い方と使い分け

一つの見出しで補足内容を開閉する場面で使う。
Accordion（Collections）の項目として、また単独でも使う。
Variant は Primary だけとする。

| 開閉の範囲 | 開閉の操作になる場所 |
|---|---|
| Header | 名前の範囲 |
| Icon | 図柄だけ |
| None | 開閉しない。図柄も置かない。狭い幅で一覧を一つだけ見せるときなど、同じ見出しを保って開閉だけを止めるときに使う |

| 図柄の位置（disclosure） | 使う場面 |
|---|---|
| End（既定） | 単独の項目、Accordion の項目 |
| Start | 見出しの末尾に検索や操作が並び、開閉と取り違えやすい一覧 |

## 設計根拠

図柄は、閉じて右・開いて下を示す。
位置は右端を既定とし、見出しの末尾に操作を並べる一覧だけ左端を選ぶ。

## 適用条件・保証

- 開閉（Expanded）の OFF・ON と、Default・Hover・Pressed・Disabled を持ち、焦点は重ねる。
- 名前・補足・件数・見出しの操作は、開閉と分ける。
- Disabled は開閉だけを止め、見出しの操作は止めない。
- 本文は開いたときだけ示し、必要なら本文だけをスクロールする。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-graph:102,topic-desk:273,review-desk:414）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

Variations は縦軸を開閉（OFF・ON）、横軸を Default・Hover・Pressed・Disabled とする。

## 履歴

見出しを送る領域の上端へ合わせる公開の操作 reveal を加えた。
並べて送る部品が、項目ごとの外枠を別に持たずに済む（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/split-and-density.md#list-performance)）。
図柄の位置（disclosure）と、開閉しない範囲（None）を加えた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/split-and-density.md)）。

第2版（候補）　責務を再配置し、Container と Divider で組み直して図柄を右端へ移し、開閉の範囲（Header・Icon）と見出しの操作を追加した。
分類を Layout から Collections へ移した。
見出しの地色と文字の大きさは Container の公開入力 appearance で渡し、間隔・余白・重なりは自身の見出しの要素が持つ。
Container の内部の要素と変数を指定しない。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
開閉の入力を expanded・onExpandedChange・defaultExpanded にした（旧 open・change・initial）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
本文の向き・揃え・スクロールを自身の Token にし、本文の位置は memoryId（覚える単位の名前）で保つ（旧 memory）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
見出しの地色・間隔・余白を、Container の見出しの部位（Region.Header）で受ける（旧 HeaderBackground・Header）。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
