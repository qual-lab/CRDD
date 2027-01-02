# CMP-000024 Segmented Control

成果物種別: 部品定義

- CMP ID: `CMP-000024`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/SegmentedControl`
- 対象資産版: `ds.6`
- 操作見本: [Segmented Control](../../Design_System/Products/Standard/Components/SegmentedControl/segmented_control.html)

## 概要と責務

少数の選択肢から、表示単位や幅を切り替えます。

<a id="k001"></a>
### K001 使い方と使い分け

少数の選択肢から一つを選び、表示単位や幅を切り替える場面で使う。

| Variant | 場面 | 外寸 |
|---|---|---|
| Primary | 日／週など、標準の操作高 | 36px |
| Compact | 名称列の幅の小／中／大など、小さい寸法 | 30px |
| Icon | 名前を省いても形で区別できる選択肢を、場所を取らずに置く | 36px（項目は幅32px） |

Icon では図柄（icon）だけを描き、名前は読み上げと、触れたときのツールチップに使う。
形だけで区別できない選択肢には使わない。
左右の領域の見せ方を切り替えるときは、図柄と順を決めた [Split Switcher](../CMP-000103/component_definition.md) を使う。

## 設計根拠

- 選択中の項目は強調色で塗り、文字は太さ 700、選んでいない項目は 500 とする。
- 外枠の角丸は共通の操作の角丸（6px）を使う。

## 適用条件・保証

- 排他選択とする。
- 無効は項目ごとに input の `disabled` で示し、無効の候補は選択から除く。
- 焦点の枠は対象の項目に一重とし、項目の外側に描く。
- 焦点は選択中で有効な項目にあり、矢印キーで選択と一緒に動く（選択中の項目が無効なら最初の有効な項目に入る）。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:201,work-views:114）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

Segment は既存の Button 等を再利用できるか確認する。

Variations で焦点を重ねる枠も、焦点が入る項目と同じ項目に描き、Hover・Pressed を付ける比較の項目（日・中）とは分ける。

## 履歴

図柄だけを並べる Variant（Icon）を加えた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/split-and-density.md)）。

第2版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択肢を options（id・label・disabled）、変更の通知を onChange にした（旧 change）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第2版　CMP-000024 の責務を再配置。

第1版　選定版D trial.27 の構成要素を再分析して発行。
