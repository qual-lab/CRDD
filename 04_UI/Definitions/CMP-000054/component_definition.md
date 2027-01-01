# CMP-000054 Timeline Marker

成果物種別: 部品定義

- CMP ID: `CMP-000054`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/TimelineMarker`
- 対象資産版: `ds.6`
- 操作見本: [Timeline Marker](../../Design_System/Products/Standard/Components/TimelineMarker/timeline_marker.html)

## 概要と責務

期限（Primary）と節目（Milestone）を日付軸上の一点で示します。

選択と焦点は行が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 示すもの | 形 |
|---|---|---|
| Primary | 期限だけ | 点 |
| Milestone | 節目 | 菱形 |

## 設計根拠

期限と節目を日付軸上の一点とし、形で区別する。

## 適用条件・保証

- 見える範囲の外では、向きと元の日付を文字で示し、偽の点を描かない。
- 日付がないときも、偽の印を描かない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:184）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

候補への追加　範囲の全文を、ブラウザー標準の吹き出しでなく Tooltip で示すようにした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第1版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は、描画で成り立つ属性だけを [Frame](../CMP-000091/component_definition.md) から受け継ぐ。

第1版　PAT-000008 の責務を再配置。
