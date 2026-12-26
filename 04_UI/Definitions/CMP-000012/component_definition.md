# CMP-000012 Accordion Item

成果物種別: 部品定義

- CMP ID: `CMP-000012`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/AccordionItem`
- 対象資産版: `ds.6`
- 操作見本: [Accordion Item](../../Design_System/Components/AccordionItem/accordion_item.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-graph:102,topic-desk:273,review-desk:414）を照合。
一つの見出しで内容を開閉する。
見出し・本文・下部は Container、境界は Divider を使う。
図柄は右端に置き、閉じて右・開いて下を示す（選定案は左端で、右端へ変更した）。
開閉の範囲は Header（名前の範囲）か Icon（図柄だけ）を選び、名前・補足・件数・見出しの操作は開閉と分ける。
Disabled は開閉だけを止め、見出しの操作は止めない。
本文は開いたときだけ示し、必要なら本文だけをスクロールする。
Accordion（Collections）の項目として、また単独でも使う。
Variations は縦軸を開閉（OFF・ON）、横軸を Default・Hover・Pressed・Disabled とする。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000061](../CMP-000061/component_definition.md) 第1版
- [CMP-000085](../CMP-000085/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第2版（候補）　責務を再配置し、Container と Divider で組み直して図柄を右端へ移し、開閉の範囲（Header・Icon）と見出しの操作を追加した。
分類を Layout から Collections へ移した。
見出しの地色・間隔・余白を Container の公開入力（headerBackground・headerGap・headerPadding・headerFontSize）で渡し、Container の内部の変数を上書きしない。親の部品は公開入力 appearance で見出しの値を渡す。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
