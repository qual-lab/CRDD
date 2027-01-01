# CMP-000005 Button

成果物種別: 部品定義

- CMP ID: `CMP-000005`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Button`
- 対象資産版: `ds.6`
- 操作見本: [Button](../../Design_System/Products/Standard/Components/Button/button.html)

## 概要と責務

Button は操作の実行や設定のオン・オフに使います。
画面で最も優先する操作には Primary を使います。

外寸の高さは標準操作高（`Base/Interactive/Control/Height`）とし、左右の余白は Button が持つ。
文字の書式は Text の Variant（BodyMedium）が決め、Button は文字の大きさを上書きしない。
Menu は分離し、Text・Label は内部で指定する。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 |
|---|---|
| Primary | 一回の操作。画面で最も優先する操作 |
| Secondary | 一回の操作。文字だけの補助操作もこれにする |
| Danger | 一回の操作。危険操作 |
| Toggle | 選択を保持する切替（設定のオン・オフ） |

実際の移動先を持つ参照は Link、行の選択肢は Menu Item など、意味に合う部品を使う。

## 設計根拠

- Variant は上の4つとし、Ghost と文字リンク型の外観は持たない。これらが担っていた用途は、Secondary と、Link・Menu Item など意味に合う部品へ移した。
- 密度の切替（Standard／Compact）は持たない。

## 適用条件・保証

- 操作の種類は、一回の操作（Action）と切替（Toggle）の二つ。
- 選択中の無効、押下、Focus の状態を持つ。
- 押せない間も焦点を残す操作には、`disabled`ではなく`unavailable`を使う。
  押した結果を待つ間のように、押した後に押せなくなる操作がこれに当たる。
- 質感は、テーマが質感の役割に値を持つときだけ現れる。
  Toggle は入っている間だけ、ほかの Variant は常に受ける。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:55,button-controls:66）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

候補への追加　使われていなかった公開入力 `title` を撤去した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第3版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
切替の入力を pressed・onPressedChange にした（旧 on・change）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
Split Button・Menu Item の配置の規則を Button の CSS から分けた。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
置いた側から呼べる処理（公開の Methods）として focus を加えた。
焦点を残したまま押せなくする入力として unavailable を加えた。

第3版　CMP-000005・CMP-000007 の責務を再配置。

第2版　主・補助の強弱と危険操作のホバー、押下と焦点を選定案に合わせた。

第1版　共通設計 ds.2 の粒度見直しで発行。
