# CMP-000031 作業対象の切替

成果物種別: 部品定義

- CMP ID: `CMP-000031`
- 定義版: 2
- 状態: 廃止・移行済み
- 後継: CMP-000010

現行参照：[Select](../CMP-000010/component_definition.md)。以下は分割・統合前の履歴。
- 技術キー: `Components/ContextPicker`
- 対象資産版: `ds.4`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

[操作環境](../UI-000021/ui_definition.md#coverage) K010 の試行から抽出。現在の対象を示し、利用できる対象と管理への入口を分ける。表示の差だけでなく、入力値や状態の意味を独立に変更・検証する。適用先の例外と判断は[構成要素の分析](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-elements)を参照。

## 構成部品

- [CMP-000030](../CMP-000030/component_definition.md) 第1版
- [CMP-000005](../CMP-000005/component_definition.md) 第2版

## 共通利用と検証

単独見本。試行での類似例を画面での利用実績に含めない。[利用関係](../../02_Visual_Design.html#UI-000021~usage)。共通利用の承認・実機は未評価。

## 変更履歴

第2版　構成部品の改版に追従。利用目的と確定条件は維持する。

第1版　選定版D trial.27 の構成要素を再分析して発行。
