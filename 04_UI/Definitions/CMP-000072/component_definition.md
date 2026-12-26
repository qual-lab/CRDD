# CMP-000072 Code Viewer

成果物種別: 部品定義

- CMP ID: `CMP-000072`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/CodeViewer`
- 対象資産版: `ds.6`
- 操作見本: [Code Viewer](../../Design_System/Components/CodeViewer/code_viewer.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:294,review-desk:298）を照合。
原文・コードを読み取り専用で示す。
折返し・行番号・構文色・表示領域の高さは入力で決め、切替のボタンは持たない。
行番号は既定で表示し、表示しないこともできる。
折返しの継続行には行番号を重ねない。
コピーには行番号・装飾を含めない。
取得不能と空を区別し、対応しない言語は区分のない原文で示す。
構文色はテーマのキー色と描画面から決める。
行の格子と構文の区分は Diff Viewer と共有する内部描画とし、公開の部品にはしない。
行の高さは置く文脈が決める。
単なる Text とは役割を区別する。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000060](../CMP-000060/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、内蔵のボタンを撤去して折返し・行番号・構文色・高さを入力で決めるようにした。
