# CMP-000025 Checkbox

成果物種別: 部品定義

- CMP ID: `CMP-000025`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Checkbox`
- 対象資産版: `ds.6`
- 操作見本: [Checkbox](../../Design_System/Components/Checkbox/checkbox.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （topic-desk:270,review-desk:15）を照合。未選択／選択と無効の組合せ、Invalid、Focus。中間状態は該当時のみ。ネイティブ状態も見本で確認。個別採用と本体移植は未決。
チェックの印は 16px とし、Label の書式は Text の BodyMedium に揃える。
説明とエラーを持つ場合は別の id で `aria-describedby` に入れる。
行の最小の高さは標準操作高（PC 36px、タッチ環境 44px）で、印は 16px のまま、長いラベルや説明では行を伸ばす。
名前は label の文だけとし、説明を名前に混ぜない。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第3版　CMP-000025 の責務を再配置。

第2版　ラベルと入力本体の二重の焦点表示を防ぐ。

第1版　選定版D trial.27 の構成要素を再分析して発行。
