# CMP-000090 Tooltip

成果物種別: 部品定義

- CMP ID: `CMP-000090`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Tooltip`
- 対象資産版: `ds.6`
- 操作見本: [Tooltip](../../Design_System/Products/Standard/Components/Tooltip/tooltip.html)

## 概要と責務

操作の意味を短く補足します。
重要な条件は本文にも示します。

起点の近くに一時的に重ねる短い補足。
起点・内容・閉じた後の処理は、利用側が渡して組み立てる。

<a id="k001"></a>
### K001 使い方と使い分け

操作の意味を短く補うときに使う。
アイコンの読み上げ名は別に保持する。

## 設計根拠

Popover・Dialog と同じ重ね表示（Overlay）の部品として扱う。
汎用の組み方が必要になった場合は、この部品を使う Patterns を別に作る。

## 適用条件・保証

Hover／Focus で開き、遅延・端回避・Esc で閉じる。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （interactions:13）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　[PAT-000014](../PAT-000014/pattern_definition.md) の内容を、種類を Patterns から Components（分類 Overlay）へ移して発行した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
起点との間と画面の端の余白を Token にした。
表示までの 320ms は操作の時間で Token にしない。
寸法は、描画で成り立つ属性だけを [Frame](../CMP-000091/component_definition.md) から受け継ぐ。
