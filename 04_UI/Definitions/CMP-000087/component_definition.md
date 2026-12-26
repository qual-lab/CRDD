# CMP-000087 Zoom Control

成果物種別: 部品定義

- CMP ID: `CMP-000087`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/ZoomControl`
- 対象資産版: `ds.6`
- 操作見本: [Zoom Control](../../Design_System/Components/ZoomControl/zoom_control.html)
- 素材キー: zoom-out zoom-in zoom-fit
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 の画像の拡大・縮小と依存関係の倍率の操作を照合。
縮小・倍率の選択・拡大・全体表示を組にした汎用の独立した複合部品。
縮小・拡大・全体表示は Icon Button、倍率の選択は Select（Compact）を使う。
倍率は百分率（100 が原寸）で、刻みは 10・25・50・75・100・125・150・175・200・300・400・600・800% とする。
刻みは利用側が渡す許容範囲（min・max）で絞る。
段の間（連続操作で得た 73% など）からは、押した方向の次の段へ進む。
段の間の倍率もそのまま表示し、選択肢に加える。
下限・上限では該当する操作（縮小・拡大）だけを実際の無効にする。
対象（どの表示を拡縮するか）・現在の倍率・許容範囲・押した後の処理（change・fit）は利用側が渡す。
全体表示（fit）は渡したときだけ置く。
組全体の無効（disabled）は対象がないときに使う。
刻みと次の段の計算は内部の共有 module（Contracts/zoom.ts）が持ち、Image Viewer・Dependency の拡縮も同じ規則を使う。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000010](../CMP-000010/component_definition.md) 第3版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 依存と適用条件

Variant は Primary だけ。
状態は Default・Minimum・Maximum・Disabled の4つで、Minimum・Maximum は該当するボタンの実際の無効、Disabled は組全体の実際の無効で表す。
Token は Primary の Container.Gap（`space.tight-gap`）だけで、ボタンと選択欄の寸法・状態・焦点は Icon Button と Select の Token をそのまま使う。
Variations は状況（標準・下限・上限・段の間・無効）を比べ、各ボタンの状態は Icon Button で確かめる。
Relationships は、Icon Button・Select・Icon を構成部品とし、Image Viewer の利用側と Dependency が使う。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　縮小・倍率の選択・拡大・全体表示の組として発行。
