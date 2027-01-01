# CMP-000089 Popover

成果物種別: 部品定義

- CMP ID: `CMP-000089`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Popover`
- 対象資産版: `ds.6`
- 操作見本: [Popover](../../Design_System/Products/Standard/Components/Popover/popover.html)

## 概要と責務

作業中の位置を離れずに補足情報や操作を開きます。

重ね表示（Overlay）の部品。
起点・内容・閉じた後の処理は、利用側が渡して組み立てる。

<a id="k001"></a>
### K001 使い方と使い分け

作業中の位置を離れずに、補足情報や操作を開く場面で使う。

## 設計根拠

汎用の組み方が必要になった場合は、この部品を使う Patterns を別に作る。

## 適用条件・保証

起点、端回避、外側、Esc、フォーカス復帰を扱う。
- 質感は、テーマが質感の役割に値を持つときだけ現れる。
  面全体で一度受ける。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （対象選択のメニュー、PCの実行モニター）を照合。
スマホの全面表示は別に確認する。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　[PAT-000013](../PAT-000013/pattern_definition.md) の内容を、種類を Patterns から Components（分類 Overlay）へ移して発行した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
起点との間（Anchor.Offset）と画面の端の余白を Token にし、位置の計算と描画が同じ値を読む。
寸法は、描画で成り立つ属性だけを [Frame](../CMP-000091/component_definition.md) から受け継ぐ。
高さの上限（MaxHeight）は、画面に残る高さとの小さい方を使う。
