# CMP-000048 Tree

成果物種別: 部品定義

- CMP ID: `CMP-000048`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Tree`
- 対象資産版: `ds.6`
- 操作見本: [Tree](../../Design_System/Components/Tree/tree.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:276,work-views:186）を照合。
階層の基盤。
安定した行 ID、親子、深さ、表示順、開いた枝、選択、焦点、祖先の展開、キーボード操作を持つ。
Tree Grid と Timeline は同じ可視行のモデルを直接使い、DOM を後から合わせない。
開閉と選択は別の操作で、開閉を押しても選択は変わらない。
名称の中身は利用側の render が組み立てる。
Base で行の下に本文を持つときは、tree は行（treeitem）だけを所有し（aria-owns）、本文は tree の外の関連領域とする。
本文に焦点があるまま枝を閉じたら、焦点を見出しの行へ戻す。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000049](../CMP-000049/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、Base で本文を持つときは tree が行だけを所有し、本文の中の焦点を閉じた見出しの行へ戻す形にした。
選択の祖先を開くときに、表示中の項目の中の経路を優先するよう是正した。
