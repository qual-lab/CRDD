# CMP-000087 Zoom Control

成果物種別: 部品定義

- CMP ID: `CMP-000087`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/ZoomControl`
- 対象資産版: `ds.6`
- 操作見本: [Zoom Control](../../Design_System/Products/Standard/Components/ZoomControl/zoom_control.html)

## 概要と責務

画像や図の表示倍率を段階で変え、全体表示へ戻します。

縮小・倍率の選択・拡大・全体表示を組にした、汎用の独立した複合部品。
拡縮する表示と操作帯の配置は利用側が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

画像や図など、拡縮する表示（Image Viewer・Dependency）の倍率を操作するときに使う。
Variant は Primary だけとする。

| 操作 | 使う部品 |
|---|---|
| 縮小・拡大・全体表示 | Icon Button |
| 倍率の選択 | Select（Compact） |

全体表示（fit）は、渡したときだけ置く。
組全体の無効（disabled）は、対象がないときに使う。

## 設計根拠

- 刻みと次の段の計算は内部の共有 module（Contracts/zoom.ts）が持ち、Image Viewer・Dependency の拡縮も同じ規則を使う。
- 自身の Token は Primary の Container.Gap（`space.tight-gap`）だけとする。ボタンと選択欄の寸法・状態・焦点は、Icon Button と Select の Token をそのまま使う。

## 適用条件・保証

- 対象（どの表示を拡縮するか）・現在の倍率・許容範囲（min・max）・押した後の処理（onChange・fit）は、利用側が渡す。
- 倍率は百分率（100 が原寸）で、刻みは 10・25・50・75・100・125・150・175・200・300・400・600・800% とし、許容範囲で絞る。
- 段の間（連続操作で得た 73% など）からは、押した方向の次の段へ進む。段の間の倍率もそのまま表示し、選択肢に加える。

| 状態 | 表し方 |
|---|---|
| Default | 標準 |
| Minimum・Maximum | 下限・上限で、該当する操作（縮小・拡大）のボタンだけを実際の無効にする |
| Disabled | 組全体を実際の無効にする |

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 の画像の拡大・縮小と依存関係の倍率の操作を照合。
Variations は状況（標準・下限・上限・段の間・無効）を比べ、各ボタンの状態は Icon Button で確かめる。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　縮小・倍率の選択・拡大・全体表示の組として発行。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
変更の通知を onChange にした（旧 change）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
倍率の選択欄の名前は、Select の showLabel で読み上げだけに使う。
縮小・拡大・全体表示のボタンの属性を、部位 Shrink・Enlarge・FitButton で別々に受ける（旧 StepButton）。
