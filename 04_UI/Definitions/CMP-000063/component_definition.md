# CMP-000063 Divider

成果物種別: 部品定義

- CMP ID: `CMP-000063`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Divider`
- 対象資産版: `ds.6`
- 操作見本: [Divider](../../Design_System/Products/Standard/Components/Divider/divider.html)

## 概要と責務

隣り合う情報や操作のまとまりを区切ります。

領域の境界を示すだけの装飾の線で、操作はしない。
前後の間隔は親の gap が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| 使うもの | 場面 |
|---|---|
| Horizontal | 水平の区切り |
| Vertical | 垂直の区切り |
| Splitter | 操作できる境界（この部品を使わない） |

Container の見出し・本文・下部の境界にも使う。

## 設計根拠

- 装飾の線と操作用の境界を区別する。
- 色と太さは、Base の共通の区切り線を別名で参照する。

## 適用条件・保証

- 状態は Default だけを持つ。
- 長さは Frame と同じ寸法の決まりに従い、Fill（親いっぱい。標準）と Fixed（指定した長さ）がある。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:75,app:25）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　選定案から独立抽出し、Variant 名を Primary から Horizontal へ変えて長さ（Fill・Fixed）を追加した。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
長さを appearance の Length（WidthMode・HeightMode・Width・Height）で受ける（旧 length・size）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、共通の寸法の属性を公開した。
Horizontal は幅、Vertical は高さの寸法だけを受け継ぐ。
長さを Frame と同じ寸法の属性（Container）で受ける（旧 Length）。
