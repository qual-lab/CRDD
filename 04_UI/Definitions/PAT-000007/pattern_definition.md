# PAT-000007 対象を確かめて変更を破棄

成果物種別: パターン定義

- PAT ID: `PAT-000007`
- 定義版: 2
- 状態: 廃止・移行済み
- 後継: PAT-000012

現行参照：[Dialog](../PAT-000012/pattern_definition.md)。以下は分割・統合前の履歴。
- 技術キー: `Patterns/DestructiveAction`
- 対象資産版: `ds.4`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

[操作環境](../UI-000021/ui_definition.md#coverage) K015・016 の試行から抽出。既存の情報を失う操作だけを、対象と影響を読んでから実行する。個々の部品では決まらない対象の連動・復帰を検証する。適用先の例外と判断は[構成要素の分析](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-elements)を参照。

## 構成部品

- [CMP-000020](../CMP-000020/component_definition.md) 第1版
- [CMP-000005](../CMP-000005/component_definition.md) 第2版
- [CMP-000009](../CMP-000009/component_definition.md) 第2版

## 共通利用と検証

ソース管理の組立例で変更破棄の対象確認に使用。[利用関係](../../02_Visual_Design.html#UI-000021~usage)。共通利用の承認・実機は未評価。

## 変更履歴

第2版　構成部品の改版に追従。利用目的と確定条件は維持する。

第1版　選定版D trial.27 の構成要素を再分析して発行。
