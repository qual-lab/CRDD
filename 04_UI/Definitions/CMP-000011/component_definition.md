# CMP-000011 Tabs

成果物種別: 部品定義

- CMP ID: `CMP-000011`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Tabs`
- 対象資産版: `ds.6`
- 操作見本: [Tabs](../../Design_System/Components/Tabs/tabs.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:318,work-desk:172）を照合。
Primary は同じ場所の内容を切り替え、押した項目だけを選択中にする。
計画と作業の表示切替のように、項目に図柄（Icon の Small）を付けられ、ソース管理の表示切替のように文字だけでもよい。
Anchor は同じスクロール領域の節へ移り、手動のスクロールに追従し、末尾の節が短くても現在地を保つ。
Anchor の現在地は背景を塗らず、文字の色と下線で示す。
表示する内容（パネル）は含まない。
実装名 TabsAnchor は Anchor を指す（旧名 SectionNav）。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第3版　CMP-000011・CMP-000028 の責務を再配置。

第2版　選択中の下線と文字の強調を統一する。

第1版　共通設計 ds.2 の粒度見直しで発行。
