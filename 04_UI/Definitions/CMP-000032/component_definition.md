# CMP-000032 Timeline Bar

成果物種別: 部品定義

- CMP ID: `CMP-000032`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/TimelineBar`
- 対象資産版: `ds.6`
- 操作見本: [Timeline Bar](../../Design_System/Products/Standard/Components/TimelineBar/timeline_bar.html)

## 概要と責務

開始日から終了日までの期間を表します。

選択と焦点は行（Tree Item の Timeline）が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

開始と終了がある期間を、帯で示す場面で使う。

## 設計根拠

- 表示範囲の外へ続く側は矢じりで示す。
- 全体が範囲の外にあるときは、向きと元の日付を文字で示す。

## 適用条件・保証

次の場合を区別し、幅を負にしない。

- 範囲内
- 同じ日（最小幅）
- 片側へ続く
- 両側へ続く
- 全体が範囲より前
- 全体が範囲より後

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:184）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

候補への追加　収まらない名前を、ブラウザー標準の吹き出しでなく Tooltip で示すようにした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第3版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は、描画で成り立つ属性だけを [Frame](../CMP-000091/component_definition.md) から受け継ぐ。

第3版　CMP-000032 の責務を再配置。

第2版　日程の補足をポインターとキーボードの両方で表示する。

第1版　選定版D trial.27 の構成要素を再分析して発行。
