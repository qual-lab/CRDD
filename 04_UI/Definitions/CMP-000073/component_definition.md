# CMP-000073 Diff Viewer

成果物種別: 部品定義

- CMP ID: `CMP-000073`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/DiffViewer`
- 対象資産版: `ds.6`
- 操作見本: [Diff Viewer](../../Design_System/Components/DiffViewer/diff_viewer.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:414,review-desk:420）を照合。
Variant は統合（Primary）と左右（Split）とする。
折返し・行番号・構文色はそれぞれ入力で決める。
ファイルごとの開閉（Accordion Item）は内部に持ち、左右比較・折返しの切替、全開閉、前後の移動のボタンは利用側の操作帯に置く。
全開閉は Expansion Control、前後の移動は Icon Button の対とし、可否は Diff Viewer の状態の通知から決める。
複数の変更範囲、旧新の開始行、前後の行・追加・削除、行番号を扱う。
左右では対応する行を同じ行に置き、折り返しても高さをそろえる。
片側だけの行の向かいは空き（Placeholder）とする。
前後のファイルと前後の変更へ移動でき、閉じたファイルは移動の際に開く。
未選択・差分なし・取得不能を区別する。
追加・削除の背景は記号（＋／−）と併用する。
比較対象名・コミットの詳細・ステージ等の操作は利用側が合成する。
競合の解消（Merge Viewer）は扱わない。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000012](../CMP-000012/component_definition.md) 第2版
- [CMP-000060](../CMP-000060/component_definition.md) 第1版
- [CMP-000061](../CMP-000061/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　PAT-000005 の責務を再配置し、左右（Split）の Variant と複数の変更範囲・旧新の開始行を加えた。
内蔵の全開閉・前後の移動のボタンを撤去して利用側の操作帯へ移し、素材キー expand-all・collapse-all を Expansion Control へ移した。
Code Viewer と共有する行の描画（非公開の CodeLines）は内部の描画で、Code Viewer 本体の利用には数えない。
ファイルの見出しの地色・間隔・余白・文字の大きさを Accordion Item の公開入力 appearance で渡し、Accordion Item・Container の内部の要素を指定しない。
