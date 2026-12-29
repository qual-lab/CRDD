# CMP-000011 Tabs

成果物種別: 部品定義

- CMP ID: `CMP-000011`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Tabs`
- 対象資産版: `ds.6`
- 操作見本: [Tabs](../../Design_System/Products/Standard/Components/Tabs/tabs.html)

## 概要と責務

同じ作業の中で、表示する内容を切り替えます。

表示する内容は含まず、選択の状態は利用側が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| 場面 | 使うもの |
|---|---|
| 同じ場所の内容を切り替える | Tabs。押した項目だけを選択中にする |
| 続けて読める内容の、節の間を移る | [Section Navigation](../CMP-000096/component_definition.md) |

計画と作業の表示切替のように項目に図柄（Icon の Small）を付けられ、ソース管理の表示切替のように文字だけでもよい。

<a id="k002"></a>
### K002 読み上げとキーボード

- 項目は tablist・tab で、内容は [Tab Panel](../CMP-000095/component_definition.md) に置く。両方に同じ領域の名前を渡すと、各項目が aria-controls で内容を指す。
- Tab キーで選択中の項目にだけ入り、←→・Home・End で項目を移ると同時に選ぶ。

## 設計根拠

- Tab Item は内部の構成要素であり、別に登録しない。

## 適用条件・保証

Pressed は Hover と同じ見た目を受け継ぐ。
読み上げとキーボードの約束は [K002](#k002) を参照する。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:318,work-desk:172）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第3版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択肢を options（id・label・icon・disabled）、変更の通知を onChange にした（旧 set）。
節の移動（Anchor）は defaultValue で受ける（旧 initial）。
並びの行の間隔・折返し・寄せ・横のスクロール・均等な列を Token にした。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
文字の大きさと太さを、部位 Label・CurrentLabel の Text で受ける（旧 Text.FontSize）。
切り替える領域は名前（panel）で結び、要素のIDは描画が画面ごとに作る。
内容の側を [Tab Panel](../CMP-000095/component_definition.md)、節の移動（Anchor）を [Section Navigation](../CMP-000096/component_definition.md) として独立させ、一つの公開入口にした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/layout-entries.md)）。

第3版　CMP-000011・CMP-000028 の責務を再配置。

第2版　選択中の下線と文字の強調を統一する。

第1版　共通設計 ds.2 の粒度見直しで発行。
