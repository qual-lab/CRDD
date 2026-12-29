# CMP-000021 Icon

成果物種別: 部品定義

- CMP ID: `CMP-000021`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Icon`
- 対象資産版: `ds.6`
- 操作見本: [Icon](../../Design_System/Products/Standard/Components/Icon/icon.html)

## 概要と責務

繰り返し現れる操作や対象を小さな図形で示します。

登録図柄、ブランドの差替え図柄、呼出し側の path、画像を描く。
状態は持たない。

<a id="k001"></a>
### K001 使い方と使い分け

繰り返し現れる操作や対象を、小さな図形で示す場面で使う。
寸法は次の Variant だけで決め、数値や文字の大きさからは決めない。

| Variant | 寸法（px） |
|---|---|
| XXSmall | 12 |
| XSmall | 16 |
| Small | 20 |
| Medium | 24 |
| Large | 32 |
| XLarge | 40 |
| XXLarge | 48 |

## 設計根拠

- 素材の出所制限を外し、任意サイズの直接指定を整理した。
- 原本の 12〜22px と 30px は、利用箇所ごとに周りの文字と操作領域で移行先を選んだ（[比較表](../../../99_Roadmap/Changes/CHG-000083/ui-review/media-review.md#手順1icon-の寸法の比較)）。
- 寸法の Token は Icon が持ち、Base へ上げない。

## 適用条件・保証

- 縦横比を保つ。
- 単色の図柄は文字色を継承し、原色を持つ図柄は自身の色を保つ。
- path は属性値として描き、HTML として差し込まない。
- 名前がなければ装飾として読み上げから外す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （icons:43,review-desk:72）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第2版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、共通の寸法の属性を公開した。

第2版　CMP-000021 の責務を再配置。

第1版　共通設計 ds.2 の粒度見直しで発行。
