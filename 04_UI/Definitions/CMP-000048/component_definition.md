# CMP-000048 Tree

成果物種別: 部品定義

- CMP ID: `CMP-000048`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Tree`
- 対象資産版: `ds.6`
- 操作見本: [Tree](../../Design_System/Products/Standard/Components/Tree/tree.html)

## 概要と責務

親を開いて必要な枝だけをたどります。

階層の基盤として、次を持つ。

- 安定した行 ID、親子、深さ、可視の行の表示順
- 開いた枝、選択、焦点、祖先の展開
- キーボード操作（上下・左右・Home・End・Enter・Space）

<a id="k001"></a>
### K001 使い方と使い分け

親を開いて必要な枝だけをたどるときに使う。

| 担うこと | 担当 |
|---|---|
| 階層と可視行のモデル | Tree |
| 行の見た目 | Tree Item |
| 名称の中身 | 利用側の render が組み立てる |
| 0件の表示 | State View |

## 設計根拠

Tree Grid と Timeline は同じ可視行のモデルを直接使い、DOM を後から合わせない。

## 適用条件・保証

- 開閉と選択は別の操作で、開閉を押しても選択は変わらない。
- Base で行の下に本文を持つときは、tree は行（treeitem）だけを所有し（aria-owns）、本文は tree の外の関連領域とする。
- 本文に焦点があるまま枝を閉じたら、焦点を見出しの行へ戻す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:276,work-views:186）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　選定案から独立抽出し、Base で本文を持つときは tree が行だけを所有し、本文の中の焦点を閉じた見出しの行へ戻す形にした。
選択の祖先を開くときに、表示中の項目の中の経路を優先するよう是正した。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect、開閉の通知を onExpandedChange にした（旧 select・change）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
