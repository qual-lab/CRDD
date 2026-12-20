# 振る舞い仕様

[承認済みの入力](../99_Roadmap/Changes/CHG-000083/change.md#ia-ui-spec-approval)：情報型・状態定義・関連性の計630件。情報マップの線は仕様の根拠にしない。[共通条件と媒体別の義務](../03_IA/01_Information_Architecture.md#次工程で確認すること)を再分析に使う。

> 以下の分析・定義は[再編前のIA番号](../99_Roadmap/Changes/CHG-000083/ia-cutover.md)を使った旧引き渡し範囲。現行IAの同番号には対応しない。新しい定義での再分析・検証は未実施。

最終更新日: 2026-12-20

状態: 更新候補（2026-10-12の鍵提示方式をUI／SPEC Detailまで伝播・限定再レビュー済み（鍵提示方式伝播差分、全重大度0）。旧限定Pass／Hashは履歴。Architecture／Quality／Source・実画面・全体Readyは未成立）
担当責任者: Qual-Lab
対象版: v0.22.0候補（公開基準版: v0.21.0）
工程規則: [振る舞い仕様](../26_Behavior_Specification.md)、[UIとSPECの対応](../24_UI_Behavior_Specification.md)

## 1. SPEC工程で解くこと

UXが求める利用者成果と、IAが定めた情報・状態・関係を別々に分析し、観測可能な契機、条件、状態、結果、失敗、回復および受入条件へ統合する。REQはUXを介した履歴として辿れるが、SPECの直接入力にはしない。

```text
UC定義 ── 利用者が得る結果 ─→ UX観点のSPEC分析 ─┐
                                                    ├─→ SPEC定義
IA定義 ── 対象・状態・関係 ───→ IA観点のSPEC分析 ─┘

UI定義 ───── pairs_with ───── SPEC定義
```

共有アクセスの現行契約は[SPEC-000012](Definitions/SPEC-000012/spec_definition.md#振る舞いの目的)を参照する。登録解除は対象の登録を除去するが、リポジトリ本体の削除や開始済み実行の取消完了を示さない。対象と現在認可を確認し、処置の確定と応答不明を分ける。旧鍵の保持・受け渡し・交換の記録は[変更記録](../99_Roadmap/Changes/CHG-000082/change.md#access-management-retired-design)に残す。

## 2. 入力と網羅状況

| 入力／成果 | 件数 | 現在の処置 |
|---|---:|---|
| UC定義 | 32 | 固定範囲の各成果を`Analysis/UC-*/spec_analysis.md`で個別分析する |
| IA定義 | 20 | 全件を`Analysis/IA-*/spec_analysis.md`で個別分析する |
| SPEC分析 | 52 | UX観点とIA観点を混ぜずに保持する |
| SPEC定義 | 27 | 独立して条件・状態・結果を変更／検証できる振る舞い単位へ統合する |
| UI定義 | 17 | 多対多の`pairs_with`で操作・Feedbackと対応づける |

## 3. SPEC定義台帳

| SPEC | 観測可能な振る舞い契約 | 主な入力UC | 主な入力IA | 対応UI |
|---|---|---|---|---|
| [SPEC-000001](Definitions/SPEC-000001/spec_definition.md) | 事前検査を実行し意味レビューへ案内する | `UC-000020` | `IA-000001` | `UI-000001` |
| [SPEC-000002](Definitions/SPEC-000002/spec_definition.md) | 委任範囲と権限を確定して受理する | `UC-000040`、`UC-000043` | `IA-000002` | `UI-000002`、`UI-000004` |
| [SPEC-000003](Definitions/SPEC-000003/spec_definition.md) | 委任した仕事の状態と判断要否を返す | `UC-000046` | `IA-000002`、`IA-000003` | `UI-000002` |
| [SPEC-000004](Definitions/SPEC-000004/spec_definition.md) | 失敗後の再試行と回復を安全に選別する | `UC-000048`、`UC-000060` | `IA-000003`、`IA-000012` | `UI-000003` |
| [SPEC-000005](Definitions/SPEC-000005/spec_definition.md) | 残存資源を清掃し終了後を確認する | `UC-000061`、`UC-000060` | `IA-000003`、`IA-000012` | `UI-000003`、`UI-000011` |
| [SPEC-000006](Definitions/SPEC-000006/spec_definition.md) | Projectと節目の現在状態を投影する | `UC-000043`、`UC-000030`、`UC-000027` | `IA-000002`、`IA-000006`、`IA-000023` | `UI-000004` |
| [SPEC-000007](Definitions/SPEC-000007/spec_definition.md) | 複数Projectを比較可能な投影へ統合する | `UC-000039` | `IA-000006` | `UI-000004` |
| [SPEC-000008](Definitions/SPEC-000008/spec_definition.md) | 実行事実と評価を区別して取得する | `UC-000063` | `IA-000004` | `UI-000005` |
| [SPEC-000009](Definitions/SPEC-000009/spec_definition.md) | 実行基盤の故障境界と利用可能範囲を診断する | `UC-000059` | `IA-000020` | `UI-000005` |
| [SPEC-000010](Definitions/SPEC-000010/spec_definition.md) | Repositoryと実行対象のBindingを解決する | `UC-000026`、`UC-000031`、`UC-000027` | `IA-000006`、`IA-000007` | `UI-000006` |
| [SPEC-000011](Definitions/SPEC-000011/spec_definition.md) | 複数入口で同じ依頼・結果契約を保つ | `UC-000028` | `IA-000008`、`IA-000023` | `UI-000007` |
| [SPEC-000012](Definitions/SPEC-000012/spec_definition.md) | ユーザー資格と現行Roleで利用範囲を確定しAccessを回復する | `UC-000050`、`UC-000051` | `IA-000009` | `UI-000008` |
| [SPEC-000013](Definitions/SPEC-000013/spec_definition.md) | Meeting・Topicを維持し候補を所有正本へ昇格する | `UC-000034`、`UC-000035` | `IA-000010` | `UI-000009` |
| [SPEC-000014](Definitions/SPEC-000014/spec_definition.md) | Repositoryに適合する標準Toolを解決する | `UC-000055` | `IA-000011` | `UI-000010` |
| [SPEC-000015](Definitions/SPEC-000015/spec_definition.md) | AIモデル構成を検証し実効選択を決める | `UC-000057` | `IA-000013` | `UI-000010` |
| [SPEC-000016](Definitions/SPEC-000016/spec_definition.md) | 実行時データの配置・保持・清掃を制御する | `UC-000061`、`UC-000060` | `IA-000012`、`IA-000003` | `UI-000011` |
| [SPEC-000017](Definitions/SPEC-000017/spec_definition.md) | Task情報と結果を同じ仕事へ引き継ぎ再取得する | `UC-000044`、`UC-000049` | `IA-000014`、`IA-000003` | `UI-000012` |
| [SPEC-000020](Definitions/SPEC-000020/spec_definition.md) | 変更・監査・試験・品質の閉包を評価する | `UC-000017`、`UC-000021`、`UC-000023` | `IA-000016` | `UI-000015` |
| [SPEC-000021](Definitions/SPEC-000021/spec_definition.md) | 送信先・範囲・認可を確認して外部へ送信する | `UC-000067` | `IA-000014`、`IA-000017` | `UI-000016` |
| [SPEC-000022](Definitions/SPEC-000022/spec_definition.md) | 過去情報と現在有効な意図を区別して解決する | `UC-000025` | `IA-000021` | `UI-000017` |
| [SPEC-000023](Definitions/SPEC-000023/spec_definition.md) | 文書の物語・構造・図と工程引継ぎを検査する | `UC-000003`、`UC-000018` | `IA-000018` | `UI-000018` |
| [SPEC-000026](Definitions/SPEC-000026/spec_definition.md) | 外部処理の結果を元の仕事へ持ち帰る | `UC-000068` | `IA-000014`、`IA-000017` | `UI-000016` |
| [SPEC-000027](Definitions/SPEC-000027/spec_definition.md) | 持ち帰った候補を所有正本へ昇格する | `UC-000068` | `IA-000014`、`IA-000017` | `UI-000016` |
| [SPEC-000028](Definitions/SPEC-000028/spec_definition.md) | Taskの取消を要求し終了状態を確認する | `UC-000046` | `IA-000003` | `UI-000002` |
| [SPEC-000029](Definitions/SPEC-000029/spec_definition.md) | 判断待ちTaskへ判断を返し再開可能にする | `UC-000046` | `IA-000002` | `UI-000002` |
| [SPEC-000030](Definitions/SPEC-000030/spec_definition.md) | 実行事実を同じ契約で記録する | `UC-000062` | `IA-000022` | `UI-000020` |
| [SPEC-000031](Definitions/SPEC-000031/spec_definition.md) | Repository差分を選びCommit・通常Pushする | `UC-000027` | `IA-000007` | `UI-000006` |

## 4. 振る舞いの種類


| 種類 | 主なSPEC | 完了の意味 |
|---|---|---|
| 照会・投影 | 000003、000006、000007、000008、000010、000014、000022 | 対象を変更せず、根拠・不足・観測時点を伴う結果を返す |
| 判定・分類 | 000001、000004、000009、000020、000023 | 判断対象と根拠を固定し、未確定を成功へ畳まない |
| 記録・状態変更 | 000002、000012、000013、000015、000016、000027、000029、000030 | 必要なAuthorityの下で、発行した変更と耐久確定を区別する |
| 外部Effect・結果帰還 | 000005、000017、000021、000026、000028 | 送信許可、送信、結果帰還、再接続、取消、終了後確認を各SPECの適用範囲で分ける |
| 通信方式の変換 | 000011 | 入口を変えても意味契約やAuthorityを変えない |

各SPEC定義は上表の共通形ではなく、固有の契機、Authority、状態、副作用および失敗を正本とする。

## 5. 基本図の処置

| 基本図 | 処置 | 現行図 | 未確認範囲 |
|---|---|---|---|
| Use Case／振る舞いFlow | 作成 | [利用場面と振る舞いFlow](02_Use_Case_and_Behavior_Flow.md) | 実利用時の頻度・順序 |
| 状態遷移表／状態遷移図 | 作成 | [状態遷移](03_State_Transition_Model.md) | 実装状態値との対応 |
| Actor／System間Sequence図 | 作成 | [Actor／System間Sequence](04_Actor_System_Sequence.md) | 外部境界ごとの実測 |
| Error／Effect分岐図 | 作成 | [失敗・Effect・回復](05_Error_Effect_and_Recovery.md) | 外部依存固有の障害 |
| UI／SPEC対応図 | 作成 | [UI／SPEC対応](06_UI_SPEC_Correspondence.md) | 対応レビュー結果 |

## 6. 現在状態と次工程

更新前の権限分担版の履歴: 最新の権限分担のDefinition・現行1組対応・横断投影は限定伝播・限定独立レビュー済み・残指摘0。SCR-000008／BHV-000012・Area・Workbench候補は最新分担へ未追従。前判断の限定Passと下記の全数記録は履歴であり、新判断の完成根拠にしない。

更新前固定版の履歴: 以下の全数移行・完了記録は、今回のUI-000008／SPEC-000012更新前の固定版に限る。前判断の直接伝播8文書は限定独立レビュー済みだが、BHV-000012とDetail対応は限定確認済み、更新前固定版のDefinition対応と横断投影は限定独立レビュー済みであり、更新版のReadyを示さない。

v0.21.0のSPEC Definition 29件は当時の契約でCanonical化され、29 BHVと31 UI Detail Relationへ移行した。v0.22ではSPEC-000031／BHV-000031と1 Relationを追加し、更新前固定版では30 SPEC Definition、30 BHVおよび32 UI Detail Relationである。Detailの所有正本は[SPEC Detail](Details/01_SPEC_Detail.md)を正本とする。

```text
v0.21 SPEC Definition: Canonical
        ↓
v0.21 SPEC Detail移行: Complete
        ↓
v0.22固有BHVはDiscovery後のCanonical Definitionから追加
```

更新前固定版の履歴: 32件のUX定義と22件のIA定義を別々に分析し、v0.21では29件の振る舞い仕様へ統合した。Quality分析でREQ-000050の記録側成立条件が取得契約へ縮退していたGapを検出し、記録する側の旧UX-000032（前回改番後UX-000040、現UX-000043）、IA-000022、UI-000020を通して、取得とは別のState Owner、Effect、失敗を持つSPEC-000030へ再導出した。v0.22ではProject Context操作をSPEC-000031へ追加した。現行実装との比較は[現行振る舞い参照](07_Current_Behavior_Reference.md)で行い、分析の不足を現行コードから補完していない。更新前固定版では30 DefinitionとDetail対応の成果物別Checklistを完了した。前判断のDetail限定対応は確認済み。更新前固定版のDefinition対応と横断投影は限定独立レビュー済みであり、未実装CapabilityはQualityで未観測のまま保持する。

今回の切替直前のUX-000043の移行先はUC-000062（採用済み、下流への適用は未評価）。上の採番履歴や承認は当時の版に限る。

## 補足分析

なし。

## Checklist

チェック済み項目は今回更新前の固定版の確認記録である。今回の未完了事項は末尾のOPENで区別する。

- [x] 全UC DefinitionとIA DefinitionをSPEC分析へ一件ずつ対応付けた
- [x] 全SPEC分析をSPEC Definitionへ処置した
- [x] SPEC台帳とAnalysis・Definitionsの関係が一致する
- [x] v0.21の29件とv0.22で追加した1件を分け、全30 SPEC DefinitionをBHVへ具体化した
- [x] 現在の30 BHVと32 UI Detail InteractionをArchitecture／Qualityへ伝播した
- [x] 横断成果物を個別SPEC定義の第二の正本にしていない
- [x] 基本図を全件処置した
- [x] Human Input、Open・Gapおよび戻り条件を明示した
- [x] SPEC ReadyとUI／SPEC対応レビューを区別した
- [x] ArchitectureまたはSourceから意味を逆輸入していない
- 履歴: 今回更新前の固定版では、登録解除・鍵の受け渡し未確認に関するDefinition・1組対応・横断投影の限定独立再レビューが残指摘0だった。今回変更分の根拠へ流用しない。
- OPEN: 外部ログイン・現在認可に追従した定義の、実画面評価・工程Exitは未完了。切替前の鍵提示方式の限定再レビューは履歴とする。

## 初回Host設定の現行伝播

管理者の初回設定・既存管理者の再紐付けは[SPEC-000012](Definitions/SPEC-000012/spec_definition.md#初回host設定の条件状態結果)を参照する。[BHV-000012](Details/BHV-000012/behavior.md)の切替前の詳細と評価は、現行の初回設定・回復の根拠にしない。
