# UDC-000006 Work Card

成果物種別: 部品定義

- UDC ID: `UDC-000006`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 旧 ID: [CMP-000082](../CMP-000082/component_definition.md)
- 所属: [UI-000021](../UI-000021/ui_definition.md)
- 技術キー: `Components/WorkCard`
- 対象資産版: `ds.6`
- 操作見本: [Work Card](../../Design_System/Products/Workbench/Components/WorkCard/work_card.html)

## 概要と責務

作業の識別子・名称・担当と期限、必要な注意を一枚にまとめます。

Identifier・名称・担当と期限・必要なときだけの注意を並べる。
選択は親（Board の利用側）が持ち、文言と注意の判定は利用側が渡す。

<a id="k001"></a>
### K001 使い方と使い分け

Board の作業カードとして使う。
Variant は Primary だけとする。

## 設計根拠

Container の Card（Selectable）・Identifier・Text を使う。
選択の表示は Card の描画をそのまま使い、選択用の Token を複製しない。

## 適用条件・保証

- 名称・担当・期限・注意の色と太さを、選択で変えない。
- カードの中で別の操作を持たない。選べる Card の中では、Identifier はコピーの操作を出さない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:140）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　Tree・Board・Timeline・Dependency・Charts の再設計で発行し、Card（CMP-000062）から Container の Card（Selectable）へ移行した。
選択の表示を Card の描画に任せ、中の Identifier はコピーの操作を出さないようにした。
継承の判断：List Item・Tree Item・Container 等をそのまま置き、それらの属性を変えないため、継承ではなく利用とする。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect にした（旧 select）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
大きさは部品自身の Container だけで指定し、カード（Card）の寸法としては公開しない。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
