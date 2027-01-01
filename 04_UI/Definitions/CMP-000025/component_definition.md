# CMP-000025 Checkbox

成果物種別: 部品定義

- CMP ID: `CMP-000025`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Checkbox`
- 対象資産版: `ds.6`
- 操作見本: [Checkbox](../../Design_System/Products/Standard/Components/Checkbox/checkbox.html)

## 概要と責務

一つの設定の有無を切り替えます。

<a id="k001"></a>
### K001 使い方と使い分け

一つの設定の有無を切り替える場面で使う。
選択はネイティブの checked で示し、選択の Variant を作らない。
まとめて選ぶ項目の、一部だけが選ばれているときは `mixed` を渡し、中間の印を示す。

## 設計根拠

- 入力の働きはブラウザー標準のまま使い、印の枠・面・図柄は定義で描く。テーマを替えると、印も同じ素材でそろう。
- チェックの印は 16px とし、Label の書式は Text の BodyMedium に揃える。
- 行の最小の高さは標準操作高（PC 36px、タッチ環境 44px）で、印は 16px のまま、長いラベルや説明では行を伸ばす。

## 適用条件・保証

- 未選択／選択と無効の組合せ、項目の Invalid、Focus を持つ。
- 名前は label の文だけとし、説明を名前に混ぜない。
- 説明とエラーを持つ場合は、別の id で `aria-describedby` に入れる。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （topic-desk:270,review-desk:15）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

ネイティブ状態も見本で確認する。

## 履歴

第3版への追加（候補）　印を定義で描き、中間の状態を公開した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第3版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
変更の通知を onChange にした（旧 change）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第3版　CMP-000025 の責務を再配置。

第2版　ラベルと入力本体の二重の焦点表示を防ぐ。

第1版　選定版D trial.27 の構成要素を再分析して発行。
