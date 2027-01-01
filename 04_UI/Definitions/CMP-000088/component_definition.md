# CMP-000088 Dialog

成果物種別: 部品定義

- CMP ID: `CMP-000088`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Dialog`
- 対象資産版: `ds.6`
- 操作見本: [Dialog](../../Design_System/Products/Standard/Components/Dialog/dialog.html)

## 概要と責務

次の操作に進む前に、入力や判断を完了する場面に使います。

見出し・内容・任意操作を持つ重ね表示（Overlay）の部品。
起点・内容・閉じた後の処理は、利用側が渡して組み立てる。

<a id="k001"></a>
### K001 使い方と使い分け

次の操作に進む前に、入力や判断を完了させる場面で使う。
狭い画面では全面表示も可とする。
未保存の変更の破棄や取り消せない操作の確認は、利用側が Button・Text Field と組み立てる。

## 設計根拠

汎用の組み方が必要になった場合は、この部品を使う Patterns を別に作る。

## 適用条件・保証

- Esc・復帰・未保存保護を扱う。
- Esc は閉じる要求を通知し、入力を破棄するかは呼び出し元が判定する。
- 閉じる手段を本文の有無に依存させない。
- 質感は、テーマが質感の役割に値を持つときだけ現れる。
  面全体で一度受ける。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （登録、議事録編集、プロフィール、確認、スマホ機能選択）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

候補への追加　背後を覆う幕の色を、固定の値からテーマの役割 `Base.Structural.Scrim` へ移した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第1版（候補）　[PAT-000012](../PAT-000012/pattern_definition.md) の内容を、種類を Patterns から Components（分類 Overlay）へ移して発行した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
構成部品を自身が直接使う部品に限った（確認・入力の操作に置く Button・Text Field は画面が渡す中身で、画面の直接利用として数える）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
開閉を利用側が決めるための open と、ブラウザーの戻る操作でも閉じる closeOnBack、進む操作で開き直す reopen を加えた。
閉じる処理を、置いた側から呼べる close として公開した。
開いた直後に焦点を置く操作は、組み立てる側が中身の配置に指定する。
