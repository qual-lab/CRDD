# CRDDの情報のまとまりと導線

状態: v0.22.0更新候補（公開済みの基準版: v0.21.0）
担当責任者: Qual-Lab
最終更新日: 2026-10-12

## 1. 導線の原則

- 最初に現在状態、不足、判断要否、次の行動を示す。
- 重大な停止、回収不明、権限不足を詳細へ隠さない。
- 要約から情報源、改訂版、観測時点へ戻れるようにする。
- 利用不能・非開示の対象を推測表示しない。
- 入口が変わっても、対象、状態、判断、結果の意味を変えない。

## 2. 情報のまとまり

```text
Project
├ Primary
│  ├ 現在状態
│  ├ 判断待ち
│  ├ 重大な不足・競合
│  └ 次の行動
├ Secondary
│  ├ Milestone／Objective／Task
│  ├ Topic／Meeting／Change
│  └ 品質・実行・回復
└ Reference
   ├ Repository／Binding
   ├ Source／Revision／Observed At
   └ Contract／Evidence／履歴
```

Primary、Secondary、Referenceは情報上の優先度であり、画面の位置や大きさを確定しない。

## 3. 入口から根拠、次の行動まで

```text
[N: Repository／MCP／Workbench]
          │
          ▼
[N: 対象を選ぶ]
          │  Project／Repository／Taskを区別
          ▼
[N: 現在状態を理解する]
          │  complete／partial／blocked／unknown等
          ├─ 根拠が必要 ──→ [N: Source／Revision／Evidence]
          ├─ 判断が必要 ──→ [N: Decision／選択肢／影響]
          ├─ 回復が必要 ──→ [N: Effect／残存／Recovery]
          └─ 継続可能 ────→ [N: 次の仕事]
```

具体的なRoute、Sidebar、Tab、ButtonはUIが定める。IAが固定するのは、失ってはならない対象選択と到達関係である。

共有Serverの初回設定と既存管理者の復旧は、通常のログインや管理操作と分ける。信頼端末の手順は[利用案内](../19_Workflows/04_MCP_Server.md#google-host-setup)を参照し、画面の導線から端末操作の権限を与えない。

## 4. 利用場面による入口

| 利用場面 | 既定の入口 | 必要時に進む先 |
|---|---|---|
| Repositoryの日常作業 | Repository内の正本・Tool | 横断情報が必要な場合だけ共有Server |
| Project全体の判断 | MCP／Workbench | Source、個別Repository、判断対象 |
| 複数Project比較 | Portfolio投影 | 個別Projectの差と根拠 |
| 実行・回復 | Task／Operation結果 | Attempt、Effect、残存、Recovery |
| 実行環境の故障 | 故障した境界 | 影響する能力、継続可能範囲、回復経路 |
| 過去判断の再利用 | 現在有効な意図 | 当時の背景、過去値、置換先、選択理由 |
| 標準保守 | Change／Quality | 対象ファイル、Finding、Evidence、Release |

## 5. IA定義への適用

| IA定義 | 処置 | 固有の優先度・まとまり・見つけ方 |
|---|---|---|
| [IA-000001](Definitions/IA-000001/ia_definition.md) | 適用 | 検査対象と適用条件を先に示し、指摘から該当箇所・修正責任・再確認結果へ辿る |
| [IA-000002](Definitions/IA-000002/ia_definition.md) | 適用 | 目的から節目・作業・受入条件へ進み、判断待ちでは決定権限者と選択肢へ辿る |
| [IA-000003](Definitions/IA-000003/ia_definition.md) | 適用 | 依頼から試行・外部作用・結果を追跡し、失敗時は同じ回復義務から処置・終了確認へ進む |
| [IA-000004](Definitions/IA-000004/ia_definition.md) | 適用 | 実行から観測・情報源へ戻り、評価と改善候補を事実から分離して辿る |
| [IA-000005](Definitions/IA-000005/ia_definition.md) | 適用 | 成立済み能力から正式契約・全利用側・置換先・維持根拠へ辿る |
| [IA-000006](Definitions/IA-000006/ia_definition.md) | 適用 | ProjectからBindingでRepositoryへ進み、投影からSource・Revision・Observed At・Coverageへ戻る |
| [IA-000007](Definitions/IA-000007/ia_definition.md) | 適用 | まず手元の情報と作業へ進み、不足時だけ横断情報源へ移り、履歴の詳細はAdapter経由で辿る |
| [IA-000008](Definitions/IA-000008/ia_definition.md) | 適用 | 公開依頼から契約・作用状態・公開結果へ進み、通信手段が変わっても同じ結果根拠へ辿る |
| [IA-000009](Definitions/IA-000009/ia_definition.md) | 適用 | 通常利用は資格→ユーザー→現行Role権限→公開対象→実アクセス。管理は対象ID・表示名→Role／資格→処置影響。鍵交換は通常Workbenchの固定administrator権限またはログイン済みHost操作者→2操作の対象・失効範囲・既存発行先と保持範囲→同じRecovery→新資格で再入場へ辿る。通常鍵操作は同一Process Workbenchだけ、MCP鍵操作は非公開、通常Host回復は交換2操作だけ。manager自身の範囲は明示更新と次要求で評価し、developer管理・managerの管理者操作を拒否する。登録≠公開・登録解除≠削除を保持する。通常発行は旧資格不変＋新Secret一度、独立失効は指定資格失効＋新資格・Secretなし、交換は定義済み失効＋既存発行先への一度発行＋同じRecoveryを別の情報結果として辿る。登録解除は対応公開設定も同時解除し他対象と本体保持。発行・記録確定／受け渡し未確認→現在認可で別明示交換、発行・記録不明→元Identity再観測（交換由来だけsame exact Recovery）、管理者認証喪失→既存Host入口を区別する。元／新交換のIdentityを分け各交換内はexact保持、秘密再表示・自動再発行・失効済み旧応答の利用案内をしない。初回はHost明示入口→対象管理状態確認→未初期化確定→表示名→最初のadministrator UUIDと初資格→Host端末へのSecret一度提示→同鍵の最初の接続成功による受領・接続確認→通常管理。既存・観測不能・確認済み途中を分け、それぞれ既存経路・停止理由と再確認先・同試行再観測へ辿る。通常は操作administratorのWorkbench一度提示から製品外の安全な引渡しへ進む。初回はHost一度提示→同鍵の最初の接続→確認後だけ通常管理へ進み、追加受領操作を要求しない。提示失敗・接続未確認は既存の明示交換、発行・記録不明は元試行再観測へ分ける。 |
| [IA-000010](Definitions/IA-000010/ia_definition.md) | 適用 | MeetingからMeeting Item・Candidateへ進み、関係するTopicと採否判断へ辿る |
| [IA-000011](Definitions/IA-000011/ia_definition.md) | 適用 | やりたい仕事からCapability・Availabilityへ進み、必要時にDistribution・Manifest・Runtime Bindingへ辿る |
| [IA-000012](Definitions/IA-000012/ia_definition.md) | 適用 | Runtime RootからData Item・Durability・Retentionへ進み、残存時はRecovery Obligation・Cleanup Evidenceへ辿る |
| [IA-000013](Definitions/IA-000013/ia_definition.md) | 適用 | Task RoleからConfiguration・Availabilityを確認し、SelectionとFallback Conditionへ辿る |
| [IA-000014](Definitions/IA-000014/ia_definition.md) | 適用 | TaskからContext Package・Source Reference・Selection Reason・Handoff・Result・Decisionへ往復できるようにする |
| [IA-000015](Definitions/IA-000015/ia_definition.md) | 適用 | DistributionからConformance・Integrity・Publisher・Quality Claimを確認し、既存根拠と未確認範囲を確認し、人間の導入判断へ進む |
| [IA-000016](Definitions/IA-000016/ia_definition.md) | 適用 | Roadmap ItemからChange・Changed File・Revisionへ進み、Finding・Remediation・Test Layer・Evidence・Quality Stateを同じRevisionで辿る |
| [IA-000017](Definitions/IA-000017/ia_definition.md) | 適用 | Destination・Purpose・ClassificationからConsentとOutbound Packageへ進み、結果はReturned Candidateとして採否へ戻す |
| [IA-000018](Definitions/IA-000018/ia_definition.md) | 適用 | 物語で全体を理解し、構造化詳細と図へ進み、判断と引継ぎ義務へ辿る |
| [IA-000019](Definitions/IA-000019/ia_definition.md) | 適用 | AssetからProvenance・Rights Statement・Allowed Useへ進み、Derivativeから元素材へ戻る |
| [IA-000020](Definitions/IA-000020/ia_definition.md) | 適用 | Runtimeから故障Boundaryへ絞り込み、利用可能CapabilityとRecovery Pathへ進む |
| [IA-000021](Definitions/IA-000021/ia_definition.md) | 適用 | Current IntentからSelection Reasonへ進み、必要時にReasoning Context・Historical Value・置換先へ戻る |
| [IA-000022](Definitions/IA-000022/ia_definition.md) | 適用 | ExecutionからSource・Observation・Record Attempt・Publication Resultへ進み、衝突時はRecovery先へ辿る |
| [IA-000023](Definitions/IA-000023/ia_definition.md) | 適用 | Project／Repository Identityから現在地、Risk・停止、判断待ち、根拠、共有分析・次の一手、不完全性へ進み、詳細はOwner Relationへ辿る |

## 補足分析

なし。個別定義の文章を複製せず、関係と横断パターンだけを投影する。

## Checklist

- [x] 全IA Definitionを一件ずつ処置した
- [x] Priority、Grouping、Findabilityを区別した
- [x] 単一の画面やTreeを情報構造として先取りしていない
- [x] 根拠、判断、失敗時の戻り先へ到達できる
- [x] 個別IA Definitionの意味を再定義していない
- [x] 非該当には理由を記録した
- [x] 補足分析へ必須情報を退避していない
