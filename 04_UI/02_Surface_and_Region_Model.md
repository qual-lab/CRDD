# 表示面と領域

状態: 更新候補（2026-10-12の鍵提示方式をUI／SPEC Detailまで伝播・限定再レビュー済み（鍵提示方式伝播差分、全重大度0）。旧限定Pass／Hashは履歴。Architecture／Quality／Source・実画面・全体Readyは未成立）
情報源: [UI定義台帳](01_User_Interface.md#3-ui定義台帳)

## 1. 利用者から見える入口

```text
利用者
  │
  ├─ Repository文書 ──→ 正本を読む・変更箇所を辿る
  ├─ CLI ─────────────→ 実行・診断・回復を直接操作する
  ├─ MCP ─────────────→ Chat Agentから同じ契約を利用する
  └─ Workbench ───────→ Project／Portfolioを確認し定型操作へ進む

どの入口でも
対象 / 現在状態 / 不完全性 / 根拠 / 判断要否 / 次の行動
を同じ意味で示す
```

## 2. 論理表示面

| 表示面 | 主な目的 | 主なUI定義 |
|---|---|---|
| Review準備 | 機械的不備を落とし意味判断へ進む | `UI-000001` |
| Task Operation | 委任、状態確認、判断、取消、回復 | `UI-000002`、`UI-000003`、`UI-000012` |
| Project Operation | Project・節目・Portfolio・Source Coverageを確認し、Task根拠と受入条件からObjective／Milestoneを受入・差戻し・判断待ちにする | `UI-000004`、`UI-000006`、`UI-000008` |
| Observation | 実行事実の記録・取得、故障境界、現在保証を診断する | `UI-000005`、`UI-000015`、`UI-000020` |
| Context Work | Meeting、Topic、外部持帰り、現在有効な意図を処置する | `UI-000009`、`UI-000016`、`UI-000017` |
| Configuration | Tool、AIモデル、Runtime信頼、実行時データを管理する | `UI-000010`、`UI-000011`、`UI-000013` |
| Documentation | 物語、構造、図、素材の根拠へ進む | `UI-000018`、`UI-000019` |

## 3. 表示責任のブロック

### 接続・管理の横断責務（UI-000008の現行投影）

[UI-000008](Definitions/UI-000008/ui_definition.md)の共有表示は、ログイン、許可された登録対象への内容アクセス、管理操作を別々に示す。本人のGitホスト実効権限を管理ロールで代用しない。

通常管理はWorkbenchの管理セッションに限る。管理者の初回設定・復旧は信頼端末のServer CLIへ案内し、共有の画面やMCPに実行操作を置かない。

現在の管理操作はアクセス管理の判定を使う。managerにadministratorの表示名変更とロール変更を提示せず、登録だけで内容閲覧が可能になったとは表示しない。

```text
┌──────────────────────────────────────┐
│ Context Header                       │
│ 対象 / Project / Repository / 観測時点 │
└──────────────────┬───────────────────┘
                   ▼
┌──────────────────────────────────────┐
│ Primary Status                       │
│ 現在状態 / 結果 / 判断要否 / 重大な不足 │
└──────────────────┬───────────────────┘
                   ▼
┌──────────────────────────────────────┐
│ Evidence and Coverage                │
│ 根拠 / Source / Coverage / 制限 / 古さ │
└──────────────────┬───────────────────┘
                   ▼
┌──────────────────────────────────────┐
│ Action                               │
│ 次の安全な操作 / 候補処置 / 正本への導線 │
└──────────────────┬───────────────────┘
                   ▼
┌──────────────────────────────────────┐
│ Details                              │
│ 内部ID / 診断情報 / 実装詳細           │
└──────────────────────────────────────┘
```

重大な停止、判断要求、回復義務または不完全性をDetailsへ隠さない。内部識別子や生Logを主表示にしない。

接続・管理・登録解除の現行契約は[Workbenchの現行画面設計](Details/02_Workbench_Screen_Architecture.md#13-現行ui-000008契約の追補投影)に従う。旧鍵の提示や公開範囲の切替を現行画面へ持ち込まない。

## 4. Workbenchの最小領域

```text
Project / Portfolio Selector
        │
        ▼
Project Header ── Source Coverage
        │
        ├─ Current State / Milestone / Decision
        ├─ Topics / Meetings / Changes / Quality
        └─ Canonical Sourceへの導線
                           │
                           └─ 既存Command／Candidate入口へ進む
```

Workbenchは表示面であり、正本、集計規則、Authority判定またはFilesystem更新を所有しない。

## 補足分析

なし。

## Checklist

- [x] 全UI Definitionを一件ずつ処置した
- [x] Surface ResponsibilityとInformation Priorityを区別した
- [x] 表示面と領域を実装Componentへ固定していない
- [x] 個別UI Definitionの意味を再定義していない
- [x] Open・Gapと戻り条件を明示した

固定管理操作の表示範囲は[UI-000008の分担表](Definitions/UI-000008/ui_definition.md#管理操作の固定分担)へ接続する。managerの業務管理とadministrator専用操作を分け、登録・公開・実アクセスを別に示す。管理面の表示は内容閲覧の成立を示さない。

## 初回Host設定の現行伝播

接続面では外部ログインとGitホスト連携を分ける。通常管理のWorkbenchと、管理者の初回設定・再紐付けを行う信頼端末も分ける。[UI-000008](Definitions/UI-000008/ui_definition.md#表示面と情報の優先順位)と[SCR-000008の現行画面](Details/Areas/configuration-trust/SCR-000008/screen.md#v022の現行画面)を参照する。切替前の表示面に関する評価は実画面の成立に流用しない。
