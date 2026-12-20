# ユーザーインターフェース

[承認済みの入力](../99_Roadmap/Changes/CHG-000083/change.md#ia-ui-spec-approval)：情報型・状態定義・関連性と[情報マップ4件](../03_IA/05_Information_Map.md)の計634件。[共通条件と媒体別の義務](../03_IA/01_Information_Architecture.md#次工程で確認すること)を再分析に使う。

> 以下の分析・定義は[再編前のIA番号](../99_Roadmap/Changes/CHG-000083/ia-cutover.md)を使った旧引き渡し範囲。現行IAの同番号には対応しない。新しい定義での再分析・検証は未実施。

最終更新日: 2026-12-20

状態: 更新候補（2026-10-12の鍵提示方式をUI／SPEC Detailまで伝播・限定再レビュー済み（鍵提示方式伝播差分、全重大度0）。旧限定Pass／Hashは履歴。Architecture／Quality／Source・実画面・全体Readyは未成立）
担当責任者: Qual-Lab
対象版: v0.22.0候補（公開基準版: v0.21.0）
工程規則: [UI](../25_UI.md)、[UIと振る舞い仕様の対応レビュー](../24_UI_Behavior_Specification.md)

## 1. UI工程で解くこと

UI工程は、利用者成果を表すUC定義と、利用者が見分ける情報を表すIA定義を組み合わせ、認識・操作・表示状態・Feedbackとして使えるUI契約へ変換する。

```text
UC定義 ── 利用者が何を達成したいか ─→ UX観点のUI分析 ─┐
                                                       ├─→ UI定義
IA定義 ── 何を見分け、どう辿るか ────→ IA観点のUI分析 ─┘

REQ
 └─ UXを介した上流トレースとして辿る
    UIの直接入力にはしない
```

個別分析は[Analysis](Analysis/)に、現在有効なUI契約は[Definitions](Definitions/)に置く。`Analysis/UC-*`は全UXを利用者観点で、`Analysis/IA-*`は全IAを情報設計観点で独立して分析する。双方の分析は相手の正本を直接読んで不足を補完せず、UI定義で初めて対応付ける。これにより、利用者成果と情報構造のどちらか一方を暗黙の考慮へ退避しない。画面全体を横断した構造は、[表示面と領域](02_Surface_and_Region_Model.md)、[操作と表示状態](03_Interaction_and_State_Model.md)、[視覚表現とアクセシビリティ](04_Visual_and_Accessibility_Direction.md)、[UIとSPECの引き渡し](05_UI_SPEC_Handoff.md)へ投影する。現行実装との照合は[現行Interface参照](06_Current_Interface_Reference.md)に残す。

共有Serverでは、外部ログイン、Gitホスト連携、リポジトリへの内容アクセス、管理の可否を表示上も分ける。登録解除は対象の登録だけを取り除き、リポジトリ本体の削除や開始済み処理の取消完了を意味しない。結果不明では完了と表示せず、現在状態の確認へ案内する。初回設定と管理者復旧の導線は[Workbenchの現行画面設計](Details/02_Workbench_Screen_Architecture.md#13-現行ui-000008契約の追補投影)を参照する。

## 2. 入力と網羅状況

| 入力 | 件数 | 現在の処置 |
|---|---:|---|
| UC定義 | 32 | 固定範囲の各成果を`Analysis/UC-*/ui_analysis.md`で個別分析する |
| IA定義 | 20 | 全件を`Analysis/IA-*/ui_analysis.md`で情報設計観点から個別分析する |
| UI分析（UX観点） | 32 | 引き渡されたUXを一件ずつ分析し、利用者成果、認識、操作、Feedback、体験差を導く |
| UI分析（IA観点） | 20 | 全IAを一件ずつ分析し、情報、状態、関係、可視性、優先順位、導線を導く |
| UI定義 | 17 | 独立して変更・検証するUI契約へ統合する |

## 3. UI定義台帳

| UI | 利用者が使うInterface契約 | 主な入力UC | 主な入力IA |
|---|---|---|---|
| [UI-000001](Definitions/UI-000001/ui_definition.md) | 事前検査と意味レビューへの案内 | `UC-000020` | `IA-000001` |
| [UI-000002](Definitions/UI-000002/ui_definition.md) | 委任・実行状態・判断 | `UC-000040`、`UC-000046` | `IA-000002`、`IA-000003` |
| [UI-000003](Definitions/UI-000003/ui_definition.md) | 失敗後の再試行・回復・清掃 | `UC-000048`、`UC-000060` | `IA-000003`、`IA-000012` |
| [UI-000004](Definitions/UI-000004/ui_definition.md) | Project・節目・Portfolioの状況把握 | `UC-000043`、`UC-000030`、`UC-000039`、`UC-000027` | `IA-000002`、`IA-000006`、`IA-000023` |
| [UI-000005](Definitions/UI-000005/ui_definition.md) | 実行事実と故障境界の診断 | `UC-000063`、`UC-000059` | `IA-000004`、`IA-000020` |
| [UI-000006](Definitions/UI-000006/ui_definition.md) | Repository内作業と対象選択 | `UC-000026`、`UC-000031`、`UC-000027` | `IA-000006`、`IA-000007` |
| [UI-000007](Definitions/UI-000007/ui_definition.md) | 入口をまたぐ共通依頼・結果 | `UC-000028` | `IA-000008`、`IA-000023` |
| [UI-000008](Definitions/UI-000008/ui_definition.md) | 外部ログイン、利用者・ロール・登録の管理、管理者復旧 | `UC-000050`、`UC-000051` | `IA-000009` |
| [UI-000009](Definitions/UI-000009/ui_definition.md) | Meeting・Topic・候補の処置 | `UC-000034`、`UC-000035` | `IA-000010` |
| [UI-000010](Definitions/UI-000010/ui_definition.md) | Tool・AIモデル構成の選択 | `UC-000055`、`UC-000057` | `IA-000011`、`IA-000013` |
| [UI-000011](Definitions/UI-000011/ui_definition.md) | 実行時データの保持・清掃 | `UC-000061`、`UC-000060` | `IA-000012`、`IA-000003` |
| [UI-000012](Definitions/UI-000012/ui_definition.md) | Agent間の情報引継ぎと再接続 | `UC-000044`、`UC-000049` | `IA-000014`、`IA-000003` |
| [UI-000015](Definitions/UI-000015/ui_definition.md) | 監査・変更・試験・品質の追跡 | `UC-000017`、`UC-000021`、`UC-000023` | `IA-000016` |
| [UI-000016](Definitions/UI-000016/ui_definition.md) | 外部送信の許可・持帰り・採否 | `UC-000067`、`UC-000068` | `IA-000014`、`IA-000017` |
| [UI-000017](Definitions/UI-000017/ui_definition.md) | 過去情報と現在有効な意図の選択 | `UC-000025` | `IA-000021` |
| [UI-000018](Definitions/UI-000018/ui_definition.md) | 文書の物語・構造・図のNavigation | `UC-000003`、`UC-000018` | `IA-000018` |
| [UI-000020](Definitions/UI-000020/ui_definition.md) | 実行記録の依頼と結果確認 | `UC-000062` | `IA-000022` |

## 4. 全体構成

```text
Repository / CLI / MCP / Workbench
                │
                ▼
       [現在の対象と利用範囲]
                │
       ┌────────┼─────────┐
       ▼        ▼         ▼
   Project    実行・判断   保守・品質
       │        │         │
       └────────┼─────────┘
                ▼
      状態・不足・根拠・次の行動
                │
                ▼
       正本／回復／候補処置へ進む
```

入口が変わっても成功・停止・判断要否の意味を変えない。Workbenchだけに正本、業務ロジック、Authority判断または独自状態Storeを作らない。

## 5. 基本図の処置

| 基本図 | 処置 | 現行図 | 未確認範囲 |
|---|---|---|---|
| 論理画面／領域構成図 | 作成 | [表示面と領域](02_Surface_and_Region_Model.md) | 実装前の視覚評価 |
| 画面／操作Flow | 作成 | [操作と表示状態](03_Interaction_and_State_Model.md) | Prototypeでの到達性 |
| 表示状態／Variant図 | 作成 | [操作と表示状態](03_Interaction_and_State_Model.md#3-表示状態の共通variant) | 実端末・GUI差 |
| 主要Component関係図 | 作成 | [表示面と領域](02_Surface_and_Region_Model.md#3-表示責任のブロック) | 実装Componentとの対応 |
| UI／SPEC対応図 | 作成 | [UIとSPECの引き渡し](05_UI_SPEC_Handoff.md) | v0.21固定時の31組と、v0.22で追加した1組を区別してレビュー済み |

## 6. 現在状態と次工程

更新前の権限分担版の履歴: 最新の権限分担のDefinition・現行1組対応・横断投影は限定伝播・限定独立レビュー済み・残指摘0。SCR-000008／BHV-000012・Area・Workbench候補は最新分担へ未追従。前判断の限定Passと下記の全数記録は履歴であり、新判断の完成根拠にしない。

更新前固定版の履歴: 以下の全数移行・完了記録は、今回のUI-000008／SPEC-000012更新前の固定版に限る。前判断の直接伝播8文書は限定独立レビュー済みだが、SCR-000008とDetail対応は限定確認済み、更新前固定版のDefinition対応と横断投影は限定独立レビュー済みであり、更新版のReadyを示さない。

v0.21.0のUI Definition 20件は当時の契約でCanonical化され、4 Area Design Guide、20 SCR、20 PRTおよび31 Interaction Relationへ移行した。v0.22ではProject Context操作を追加し、更新前固定版では20 SCR、20 PRTおよび32 Interaction Relationである。Detailの所有正本は[UI Detail](Details/01_UI_Detail.md)を正本とする。

```text
v0.21 UI Definition: Canonical
        ↓
v0.21 UI Detail移行: Complete
        ↓
v0.22固有変更はDiscoveryから別途追加
```

更新前固定版の履歴: 32件のUX定義と22件のIA定義を別々の正式入力として全数分析し、20件のUI定義へ統合した。REQはUXを介して追跡するが、UIの直接入力にはしない。以前の独立レビュー後に記録作成側のGapを検出したため、前回改番後のUX-000040（現UX-000043）とIA-000022からUI-000020を追加した。更新前固定版では全54分析と20定義の成果物別Checklistを完了し、UI契約をUI／SPEC対応レビューへ渡せる状態とした。前判断のDetail限定対応は確認済み。更新前固定版のDefinition対応と横断投影は限定独立レビュー済みである。一方、[表示面ごとの視覚評価](04_Visual_and_Accessibility_Direction.md#5-表示面ごとの現在状態)と人間による工程Exit判断は未完了であり、Architectureへの通常Handoffを許可する完全な`UI Ready`ではない。

今回の切替直前のUX-000043の移行先はUC-000062（採用済み、下流への適用は未評価）。上の採番履歴や承認は当時の版に限る。

## 補足分析

なし。

## Checklist

チェック済み項目は今回更新前の固定版の確認記録である。今回の未完了事項は末尾のOPENで区別する。

- [x] 全UC DefinitionとIA DefinitionをUI分析へ一件ずつ対応付けた
- [x] 全UI分析をUI Definitionへ処置した
- [x] UI台帳とAnalysis・Definitionsの関係が一致する
- [x] 新UI Detail契約に対する全20 UI DefinitionをSCR／PRT／Interactionへ移行した
- [x] v0.21移行結果とv0.22固有Detailを区別した
- [x] 横断成果物を個別UI定義の第二の正本にしていない
- [x] 基本図を全件処置した
- [x] Human Input、Open・Gapおよび戻り条件を明示した
- [x] UI契約Ready、UI／SPEC対応レビュー入力Ready、UI工程Exitを区別した
- [x] v0.21の非視覚Surfaceを含むVisual／Accessibility契約を全20 SCRで評価した
- OPEN: v0.22 Product固有GUIのPrototype／実画面評価と人間による工程Exit判断。v0.21移行のArchitecture／Quality伝播は完了している
- [x] ArchitectureまたはSourceから意味を逆輸入していない
- 履歴: 今回更新前の固定版では、登録解除・鍵の受け渡し未確認に関するDefinition・1組対応・横断投影の限定独立再レビューが残指摘0だった。今回変更分の根拠へ流用しない。
- OPEN: 外部ログイン・現在認可に追従した定義の、実画面評価・工程Exitは未完了。切替前の鍵提示方式の限定再レビューは履歴とする。

## 初回Host設定の現行伝播

[UI-000008](Definitions/UI-000008/ui_definition.md#初回host設定の認識操作結果)の初回設定と既存管理者の再紐付けは、通常の共有ログインや管理画面と分けて信頼端末へ案内する。[SCR-000008の現行画面](Details/Areas/configuration-trust/SCR-000008/screen.md#v022の現行画面)を参照する。画面設計の照合から実接続や工程Exitを推定しない。
