# CMP-000066 Accordion

成果物種別: 部品定義

- CMP ID: `CMP-000066`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Accordion`
- 対象資産版: `ds.6`
- 操作見本: [Accordion](../../Design_System/Products/Standard/Components/Accordion/accordion.html)

## 概要と責務

複数の見出しから必要な内容を開きます。

Accordion Item を並べ、開いている項目の集合を持つ。
一括の操作のボタンは部品に含めず、利用側の Tool Bar に置く。

<a id="k001"></a>
### K001 使い方と使い分け

| 開き方 | 場面 | 全展開 |
|---|---|---|
| Single | 一つずつ開く | 持たない |
| Multiple | 複数を同時に開く | 持つ |

## 設計根拠

- Variant は Primary だけとする。
- 見出しの選択と開閉を分ける。

## 適用条件・保証

- 開いている項目の集合は、安定した ID で取得・外部から設定・復元できる。
- 個別と全体を開閉する（Single は全展開を持たない）。
- Single では、初期値に複数の ID があるときは先頭を、開く操作と外部からの設定では最後の ID を残す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-graph:123,review-desk:420）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　選定案から独立抽出し、Single・Multiple と開いている集合の取得・設定・復元を追加して、一括の操作のボタンを利用側へ移した。
分類を Layout から Collections へ移した。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
開閉の入力を expanded・onExpandedChange・defaultExpanded にそろえた（旧 change・initial）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
開いている集合の取得・設定と一括の操作を、置いた側から呼べる get・set・expandAll・collapseAll として公開した（旧 handle）。
