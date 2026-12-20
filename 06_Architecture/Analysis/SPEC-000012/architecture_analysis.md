# SPEC-000012のArchitecture分析

> [再編前のIA番号](../../../99_Roadmap/Changes/CHG-000083/ia-cutover.md)を使った旧引き渡し範囲。現行IAの同番号には対応しない。新しい定義での再分析・検証は未実施。

成果物種別: Architecture分析（SPEC観点）
分析単位: `SPEC-000012`
状態: 更新候補（v0.22の共有アクセスへの切替を反映。旧方式の限定Passは履歴）

## 1. 正式入力

- [SPEC-000012 ユーザー資格と現行Roleで利用範囲を確定しAccessを回復する](../../../05_SPEC/Definitions/SPEC-000012/spec_definition.md)
- 基準Commit: `07d21331`（正式入力の最小提示契約を照合）

このSPEC Definitionだけを意味の正式入力とする。UC-000050／UC-000051／IA-000009は同Definitionの来歴であり、追加入力ではない。UI、既存設計、Source、Evidenceから不足する意味を補完しない。通常の工程Handoffではなく、採用済み契約への既存設計の是正伝播である。

## 2. Architectureへ引き継ぐSPEC契約

共有の本人は、検証済みの外部主体との紐付けから識別する。要求ごとに現在の本人と対象を確認し、管理操作は現在の管理ロール、内容操作はGitホストでの本人の実効権限に従う。登録と内容アクセスを同一視しない。登録解除は管理状態の更新で、リポジトリの削除や実行の取消完了を意味しない。

管理者の初回設定と再紐付けは信頼端末のServer CLIに限り、通常の管理一覧と管理書込みはWorkbenchに限る。MCPはOAuthで接続し、アクセス管理では現在の本人だけを照会する。観測不能・認可拒否を許可や確認済み不存在に変えない。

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
| Verification Intent | 評価済み | 要求別現在認可、管理者の表示名保護、保存改訂の競合、登録解除とリポジトリ無変更、観測不能からの不許可を反証する。 |

Human Inputの判断者: 信頼端末で初回設定・復旧する運用者と、検証結果を評価する受入責任者。

## 4. Architecture処置

[ARCH-000013](../../Definitions/ARCH-000013/architecture_definition.md)へ接続する。管理状態の書込み前には、操作に必要な対象と実行者の現在認可を照合する。同期操作は保存排他内の現在状態を基準にし、Gitホスト照会を挟む登録はサーバーが照会前に採用した改訂から変化していないことを確かめる。初回設定と再紐付けを別操作とし、既存状態を自動初期化しない。ログアウトと実行中の認可喪失を区別し、停止要求を完了とみなさない。

## 5. UI観点との統合時に確認すること

対象と許可条件、不成立時の表示、観測不能と完了の区別を、対応する分析と照合する。具体的な試験の対象・結果はQualityが所有する。旧方式は[変更履歴](../../../99_Roadmap/Changes/CHG-000082/change.md#access-management-retired-design)に分離し、成立済みの根拠として流用しない。

## Checklist

- [x] 自分自身のSPEC定義だけを正式入力として処置した
- [x] 契機、事前条件、Authority、状態、結果およびEffectを保持した
- [x] Architectureが担う責務と担わない責務を評価した
- [x] Boundary、主要ComponentおよびInterfaceの必要性を評価した
- [x] Data／State Ownershipを評価した
- [x] External Boundaryと終了後観測を評価した
- [x] Failure BoundaryとRecovery責任を評価した
- [x] Security／TrustとQuality Constraintを評価した
- [x] Human Inputの必要性を評価した
- [x] Open／GapとOwner工程へ戻す条件を明示した
- [x] Verification Intentを評価した
- [x] 現行Sourceや実装構造から意味を逆輸入していない
- [x] UI観点との統合時に確認する事項を明示した
