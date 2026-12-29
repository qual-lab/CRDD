# CMP-000044 Menu Item

成果物種別: 部品定義

- CMP ID: `CMP-000044`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/MenuItem`
- 対象資産版: `ds.6`
- 操作見本: [Menu Item](../../Design_System/Products/Standard/Components/MenuItem/menu_item.html)

## 概要と責務

メニュー内で一つの操作や選択肢を示します。

項目自身が持つのは、状態（Hover・Pressed・Disabled・選択中）と並び（先頭の印・図柄、本文、補足、末尾の印）である。
呼出し側は内容だけを渡す。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 |
|---|---|
| Primary | メニュー内の一つの操作や選択肢 |
| Next | 別画面へ進むコマンド。選択肢の前に置く |

## 設計根拠

- Next は、強調色・14px の文字、末尾の「›」、下の区切り線を持つ。
- 先頭の「✓」と末尾の「›」は、呼出し側ではなく Menu Item が描く。
- 子の名称を業務依存にしない。

## 適用条件・保証

- 選択中は選択肢の現在値で、キーボードの焦点とは別に示す。
- Next と管理コマンドは選択中を持たない。
- 本文は省略せず折り返す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:82）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
行の高さ・折返し・文字の寄せを自身の CSS へ移し、Popover の中かどうかに依存しない。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第1版　CMP-000005 の責務を再配置。
