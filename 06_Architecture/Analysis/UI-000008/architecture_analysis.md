# UI-000008のArchitecture分析

成果物種別: Architecture分析（UI観点）
分析単位: `UI-000008`
状態: 更新候補（v0.22の共有アクセスへの切替を反映。旧方式の限定Passは履歴）

## 1. 正式入力

- [UI-000008 ユーザー・Role権限・接続資格とAccess回復](../../../04_UI/Definitions/UI-000008/ui_definition.md)
- 基準Commit: `07d21331`（正式入力の最小提示契約を照合）

このUI Definitionだけを意味の正式入力とする。上流来歴は追加の正式入力ではない。SPEC、現行Architecture、Sourceや旧Evidenceから不足するUI意味を補完しない。UI工程Exit後の通常Handoffではなく、採用済み契約への既存設計の是正伝播である。

## 2. Architectureへ引き継ぐUI契約

共有のログイン、リポジトリへのアクセス、管理操作の可否を別々に表示する。管理画面は対象ごとの操作候補をアクセス管理の応答から受け取り、UI自身ではロール分担を再判定しない。表示名と利用者の識別子を区別する。managerにはadministratorの表示名やロールの変更を提示しない。

通常管理はWorkbench、初回設定・管理者復旧は信頼端末のServer CLIに案内する。対象・現在の管理認可・改訂を確認できない場合は更新を完了表示しない。登録解除はリポジトリ本体の削除や開始済み処理の取消完了とは表示しない。

詳細な管理分担は[現行の統合判断](../../Definitions/ARCH-000013/architecture_definition.md#4-両観点の統合判断)を参照する。

## 3. Architecture観点の分析

### 観点別評価

| 観点 | 判定 | 根拠・引渡し |
|---|---|---|
| Responsibility | 評価済み | 通信と本人確認はServer、管理・現在認可はアクセス管理、認可された情報の投影はドメインモデル。 |
| Boundary／Component／Interface | 評価済み | Workbench・MCP・信頼端末のCLIを分け、同じ管理状態を使う。Remote認可から初期設定の権限を作らない。 |
| Data／State Ownership | 評価済み | 利用者ID、表示名、現在ロール、外部主体の紐付け、リポジトリ登録を区別する。 |
| Failure／Recovery | 評価済み | 未保存、確定後の応答不明、観測不能を区別し、結果不明を自動再送しない。 |
| Security／Trust | 評価済み | 管理者でも内容アクセスを自動付与せず、本人のGitホスト権限と対象を確かめる。 |
| Quality Constraint | 評価済み | 認可不成立・改訂競合・保存先が観測不能なら、新しい書込みや完了表示を行わない。 |
| Human Input | 継承あり | 運用者の初回設定と復旧は明示操作。実運用・受入確認は別の証跡で判断する。 |
| Open／Gap | OPEN | 固定候補の全体回帰、実アカウントでの本人確認と復旧、実クライアントの確認を追跡する。 |
| Verification Intent | 評価済み | ログイン済みでも対象未選択・権限なしを区別し、対象者に許されない操作を画面へ出さない。保存不明を成功と案内しない。 |

Human Inputの判断者: 信頼端末で初回設定・復旧する運用者と、検証結果を評価する受入責任者。

## 4. Architecture処置

[ARCH-000013](../../Definitions/ARCH-000013/architecture_definition.md)へ接続する。画面は作業対象、表示名、現在のロールと操作候補を分けて示す。拒否・観測不能が何の状態かを表示し、他の利用者や非許可対象の存在を示唆しない。信頼端末だけで可能な処置はWebやMCPの操作として出さない。

## 5. SPEC観点との統合時に確認すること

対象と許可条件、不成立時の表示、観測不能と完了の区別を、対応する分析と照合する。具体的な試験の対象・結果はQualityが所有する。旧方式は[変更履歴](../../../99_Roadmap/Changes/CHG-000082/change.md#access-management-retired-design)に分離し、成立済みの根拠として流用しない。

## Checklist

- [x] 自分自身のUI定義だけを正式入力として処置した
- [x] 利用者が得る結果、認識、操作、Feedbackおよび状態差を保持した
- [x] Architectureが担う責務と担わない責務を評価した
- [x] Boundary、主要ComponentおよびInterfaceの必要性を評価した
- [x] Data／State Ownershipを評価した
- [x] Authority、Effectおよび開示境界を評価した
- [x] Failure BoundaryとRecovery責任を評価した
- [x] Security／TrustとQuality Constraintを評価した
- [x] Human Inputの必要性を評価した
- [x] Open／GapとOwner工程へ戻す条件を明示した
- [x] Verification Intentを評価した
- [x] 現行Sourceや実装構造から意味を逆輸入していない
- [x] SPEC観点との統合時に確認する事項を明示した
