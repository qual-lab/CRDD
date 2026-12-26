# CMP-000021 Icon

成果物種別: 部品定義

- CMP ID: `CMP-000021`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Icon`
- 対象資産版: `ds.6`
- 操作見本: [Icon](../../Design_System/Components/Icon/icon.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （icons:43,review-desk:72）を照合。規格サイズ・縦横比維持・原色／継承。
寸法は Variant の XXSmall 12・XSmall 16・Small 20・Medium 24・Large 32・XLarge 40・XXLarge 48 だけで決め、数値や文字の大きさからは決めない。
原本の 12〜22px と 30px は、利用箇所ごとに周りの文字と操作領域で移行先を選んだ（[比較表](../../../99_Roadmap/Changes/CHG-000083/ui-review/media-review.md#手順1icon-の寸法の比較)）。
登録図柄、ブランドの差替え図柄、呼出し側の path、画像を描き、path は属性値として描いて HTML として差し込まない。
単色の図柄は文字色を継承し、原色を持つ図柄は自身の色を保つ。
状態を持たず、名前がなければ装飾として読み上げから外す。
寸法の Token は Icon が持ち、Base へ上げない。
個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第2版　CMP-000021 の責務を再配置。

第1版　共通設計 ds.2 の粒度見直しで発行。
