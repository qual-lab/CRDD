# PAT-000008 日程と選択の照合

成果物種別: パターン定義

- PAT ID: `PAT-000008`
- 定義版: 2
- 状態: 廃止・移行済み
- 後継: CMP-000053 CMP-000054

現行参照：[Timeline](../CMP-000053/component_definition.md)、[Timeline Marker](../CMP-000054/component_definition.md)。以下は分割・統合前の履歴。
- 技術キー: `Patterns/ScheduleView`
- 対象資産版: `ds.4`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

[操作環境](../UI-000021/ui_definition.md#coverage) K011・014 の試行から抽出。同じ期間の作業を、一覧と時間軸で照合する。個々の部品では決まらない対象の連動・復帰を検証する。適用先の例外と判断は[構成要素の分析](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-elements)を参照。

## 構成部品

- [CMP-000024](../CMP-000024/component_definition.md) 第1版
- [CMP-000005](../CMP-000005/component_definition.md) 第2版
- [CMP-000032](../CMP-000032/component_definition.md) 第2版

## 共通利用と検証

単独見本。試行での類似例を画面での利用実績に含めない。[利用関係](../../02_Visual_Design.html#UI-000021~usage)。共通利用の承認・実機は未評価。

## 変更履歴

第2版　構成部品の改版に追従。利用目的と確定条件は維持する。

第1版　選定版D trial.27 の構成要素を再分析して発行。
