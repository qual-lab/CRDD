# CMP-000036 Badge

成果物種別: 部品定義

- CMP ID: `CMP-000036`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Badge`
- 対象資産版: `ds.6`
- 操作見本: [Badge](../../Design_System/Products/Standard/Components/Badge/badge.html)

## 概要と責務

分類や短い状態を添えます。
意味を色でも補いたい場合は Dot を使います。

状態を短く示す表示専用の部品で、操作状態は持たない。
業務状態から意味への変換は利用側が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

分類や短い状態を添えるときに使う。
種類（Variant）と状態（State）を組み合わせて選ぶ（24通り）。

| 選ぶもの | 値 |
|---|---|
| 種類（Variant） | Outlined・Filled・Dot・Plain。意味を色でも補いたい場合は Dot |
| 状態（State） | Neutral・Accent・Success・Warning・Error・Quiet |

## 設計根拠

- 部位は、全種類の Container・Text、Filled だけの Background、Outlined だけの Border、Dot だけの Mark とする。Plain の Container は独自の値を持たないため、Token を作らない。
- 文字は、Outlined と Filled が BodySmall、Dot と Plain が BodyMedium。
- 原本と異なる値へ正規化した。Filled の 13px・太さ600 は 12px・太さ500、Outlined の角丸5px は 3px とした。
- Outlined の行高 1.65 は是正前の値を維持した。

## 適用条件・保証

- Neutral は意味の色を持たず、置いた場所の文字色を受け継ぐ（帯の上でも、親から色を指定しない）。
- Accent・Success・Warning・Error・Quiet の意味の色は、帯の上でも保つ。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:72,work-desk:83）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　CMP-000013 の責務を再配置し、Neutral を置いた場所の文字色の継承に変えて帯に置く Select からの色の指定を撤去した。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
種別の入力を tone にした（旧 state）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、共通の寸法の属性を公開した。
