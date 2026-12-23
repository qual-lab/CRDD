# CRDD Roadmap

Status: Non-normative Open Work Registry
Owner: Qual-Lab
Last Updated: 2026-12-22
Related:
- [CRDD標準自身のDiscovery](../01_Discovery/01_Product_Discovery.md)
- [Product候補登録](../01_Discovery/99_Product_Candidates.md)
- [05_Autonomous_Operation.md](../05_Autonomous_Operation.md)
- [20_Roadmap.md](../20_Roadmap.md)
- [21_Discovery.md](../21_Discovery.md)
- [CHG-000014](Changes/CHG-000014/change.md)
- [CHG-000015](Changes/CHG-000015/change.md)
- [CHG-000055](Changes/CHG-000055/change.md)
- [CHG-000056](Changes/CHG-000056/change.md)
- [CHG-000057](Changes/CHG-000057/change.md)
- [CHG-000058](Changes/CHG-000058/change.md)
- [CHG-000059](Changes/CHG-000059/change.md)
- [CHG-000060](Changes/CHG-000060/change.md)
- [CHG-000082](Changes/CHG-000082/change.md)
- [CHG-000083](Changes/CHG-000083/change.md)

---

> 本書は、現在も処置、判断または再評価が必要な作業だけを一覧する非規範の登録簿である。要求、設計、受入条件、変更履歴または完了根拠の正本ではない。意味と完了判定は各項目の情報源へ置き、完了した項目は結果を正本またはCHGへ反映して本書から除去する。

## 1. 現在の未完了作業

<a id="11-v0210--設計構造化の共通gate"></a>

公開済みの最新版はv0.21.0（2026-09-24）である。v0.21.0以前の到達点と完了根拠は[CHANGELOG](../CHANGELOG.md#v0210--2026-09-24)、公式tagおよび各CHGが所有し、本書にはv0.22以降に実行または再評価する項目だけを置く。v0.21で未観測のまま保持した品質項目は、v0.22の正式な品質の再評価で項目ごとに処置する。

<a id="12-v0220--project運営複数repository"></a>

### 1.1. v0.22.0 — 作業の実行と共同作業を一通り動かす

v0.22では、Objective・Task・試行による作業管理、DirectとIsolationの作業領域、AIの編集と独立レビュー・是正、マージ・コミット・Push、および単体・共有のREST／MCP／Workbenchを、一通り動く状態に仕上げる。

| 日程項目 | 現在値 | 根拠・扱い |
|---|---|---|
| 目標リリース日 | 未設定 | 当初の目標日`2026-10-03`は経過した。新しい目標日はQual-Labが設定する |
| 個別Roadmap項目の期限 | 未設定 | 項目ごとに必要性を確認し、設定しない項目は日程リスクを未評価とする |

#### 完成させる残作業

| 作業 | 判断状態 | 対応状態 | 情報源 | 次の処置／再評価契機 |
|---|---|---|---|---|
| v0.22 全体ドキュメントの再設計と移行 | Adopted | In Progress | [CHG-000083](Changes/CHG-000083/change.md) | 担当：Qual-Lab。各工程の見直しと移行時に引き渡し範囲を確認する。[UXの効果検証](../07_Quality/Analysis/UX/quality_analysis.md#ux-follow-up)は対象場面を再現できる試作・実装時と、必要な利用・運用記録がそろった時に追跡し、変更完了後も残る分は完了前に別項目へ引き継ぐ |
| v0.22 分割保存への統一と旧経路の撤去 | Adopted | In Progress | [CHG-000082](Changes/CHG-000082/change.md)、[保存設計](../06_Architecture/Details/execution-model/03_Repository_Storage.md) | 実行・回復・照会を分割保存へ統一し、旧保存と旧実行経路を撤去する |
| v0.22 独立レビューと是正の周回 | Adopted | In Progress | [CHG-000082](Changes/CHG-000082/change.md)、[Task Architecture](../06_Architecture/Details/coordinator/03_Task_Architecture.md) | 編集→独立レビュー→是正→再レビューを上限まで繰り返し、上限では継続を判断する。最後のレビューの要約と指摘を試行の結果に残す。段階ごとの取消・中断・回収を閉じる |
| v0.22 作業領域へのリポジトリ規則の受け渡しとサブモジュール | Adopted | In Progress | [CHG-000082](Changes/CHG-000082/change.md) | AIに作業領域直下の`AGENTS.md`を読ませる。サブモジュールをgitlinkどおりに展開し、追加・削除・版の切替えを公開操作から行えるようにする。段階8（D8）はVC・Server・MCP・Workbenchの実装と限定回帰まで進め、独立レビュー後の是正中。Workbenchの実ブラウザー試験・是正後の再レビュー・実通信の確認が残る |
| v0.22 作業領域間の取り込みとリモートの取得 | Adopted | In Progress | [CHG-000082](Changes/CHG-000082/change.md) | 任意の作業領域のコミットを別の作業領域へ取り込み、リモートからのfetch・pullを行えるようにする。段階9（D7）はVC・Server・MCP・Workbenchの実装と限定回帰まで進め、独立レビュー後の是正中。Workbenchの実ブラウザー試験・是正後の再レビュー・実通信の確認が残る |
| v0.22 マージ競合の単発Taskでの解消 | Adopted | In Progress | [CHG-000082](Changes/CHG-000082/change.md) | 競合中の作業領域で単発Taskを受け付け、AIに競合を解消させる。公開操作だけの通し試験を行う |
| v0.22 試行の状態と操作の案内 | Adopted | In Progress | [CHG-000082](Changes/CHG-000082/change.md) | 一時的な混雑と状態による競合を区別して返す。その時点で受け付ける操作を照会結果に含める。中断した試行を確定し、期限を過ぎた技術記録を定期的に片付ける |
| v0.22 待機中の試行の自動実行（取り出し役） | Adopted | In Progress | [再設計の計画](Changes/CHG-000082/work-dispatch-redesign-plan.md)、[CHG-000082](Changes/CHG-000082/change.md) | 受け付けた試行をServerの作業領域ごとの取り出し役が順に起動する。開始者を試行に保存し、起動直前にその開始者の現在の権限を判定する。判定不能なら据え置き、失効なら起動前に終結させる（Objectiveの後続は理由付きで一時停止）。共有ではアクセス管理の現在の状態とGitHub Appによる書込み権限の照会で判定し、資格をメモリに保持しない。Serverの再起動後も起動時と見回りで取り出す。状態の変化を画面とチャットAIへ通知する仕組みはv0.23で扱う |
| v0.22 MCPの接続時の案内 | Adopted | 実装済み — Release Gate待ち | [MCP Server設計](../06_Architecture/Details/mcp-server/01_Architecture.md) | 単体stdio・共有HTTPの接続応答に作業管理、試行、レビュー後の判断、Git操作の案内を含める。公式SDKでの取得は確認済み。個別のチャットクライアントでの表示は未確認 |
| v0.22 Claude実行役のコマンド実行 | Adopted | In Progress | [AI Adapter設計](../06_Architecture/Details/ai-adapter/01_Architecture.md)、[D11の最新診断](Changes/CHG-000082/Evidence/261204_claude-bash-isolation.md#d11-api-classification-2026-12-06) | 実行役向けの隔離シェルを固定Imageに組み込み、外部通信なしの実Docker・合成検証まで確認した。実Claudeの最新診断はBash起動前に失敗し、原因の内訳と引継ぎは未確認 |
| v0.22 旧名のDocker資源・記録の棚卸しと片付け | Adopted | Planned | [是正の範囲と判断](Changes/CHG-000082/change.md#rereview-remediation)、[再レビュー第2回の判断](Changes/CHG-000082/change.md#rereview2-real-verification)、[切替対応表](Changes/CHG-000082/Evidence/261213_review-identifier-map.md) | 新版は旧ラベル（`crdd.coordinator.runtime`・`crdd.coordinator.authentication`）の資源と旧契約名・旧ハッシュ区切りの記録を認識しない。旧ラベルの実Docker資源（コンテナ7・ネットワーク4、いずれも未起動・接続0）は2026-12-14に利用者の判断（H5）で削除した。旧契約名の記録の棚卸しが残る。担当：Qual-Lab。再評価契機：新版を実環境で起動する前。親が一覧を示し、利用者の許可を得て旧版の手順で回収する |
| v0.22 全体回帰・正式な品質の再評価・実環境確認 | Adopted | Planned | [Quality Center](../07_Quality/01_Quality_Center.md)、[CHG-000080](Changes/CHG-000080/change.md) | 全体回帰と独立レビューを行い、正式な品質項目を現在のコードで再評価する。v0.21で未観測の22件も、観測する・対象外にする・v0.22の項目へ置き換えるのいずれかに仕分ける。実Docker・実AIでの確認は人間の許可を得て行う |

#### 実装済み・Release Gate待ち

| 作業 | 判断状態 | 対応状態 | 情報源 | 次の処置／再評価契機 |
|---|---|---|---|---|
| v0.22 Project Management Projection | 要求採用 | 実装済み — Release Gate待ち | [入口再探索](../01_Discovery/Analysis/EXP-000020/exploration.md)、[REQ-000029](../01_Discovery/Definitions/REQ-000029/requirement.md) | 全体回帰と正式な品質の再評価で確認する |
| v0.22 Topic／Project Attention | 要求採用 | 実装済み — Release Gate待ち | [TopicとMeetingの探索](../01_Discovery/Analysis/EXP-000031/exploration.md)、[REQ-000053](../01_Discovery/Definitions/REQ-000053/requirement.md) | 全体回帰と正式な品質の再評価で確認する |
| v0.22 Meeting／Context Promotion | 要求採用 | 実装済み — Release Gate待ち | [TopicとMeetingの探索](../01_Discovery/Analysis/EXP-000031/exploration.md)、[REQ-000053](../01_Discovery/Definitions/REQ-000053/requirement.md) | 全体回帰と正式な品質の再評価で確認する |
| v0.22 複数Projectの読み取り専用Portfolio投影 | 要求維持 | 実装済み — Release Gate待ち | [Portfolio理解の探索](../01_Discovery/Analysis/EXP-000020/exploration.md)、[Project横断の再確認](../01_Discovery/Analysis/EXP-000033/exploration.md) | 全体回帰と正式な品質の再評価で確認する |
| v0.22 Workbenchの利用体験・公開契約 | 要求採用 | 実装済み — Release Gate待ち | [入口再探索](../01_Discovery/Analysis/EXP-000020/exploration.md)、[REQ-000055](../01_Discovery/Definitions/REQ-000055/requirement.md)、[UI／SPEC Detail工程契約](Changes/CHG-000081/change.md) | 全体回帰と正式な品質の再評価で確認する |
| v0.22 Workbenchの最小実装 | 要求採用 | 実装済み — Release Gate待ち | [REQ-000055](../01_Discovery/Definitions/REQ-000055/requirement.md)、[UI／SPEC Detail工程契約](Changes/CHG-000081/change.md) | 全体回帰と正式な品質の再評価で確認する |
| v0.22 UI／SPEC DetailのProduct Design実証 | 工程仮説採用 | Workbench Pilot完了／固定候補 | 具体設計過程の探索（[CHG-000083](Changes/CHG-000083/change.md)で閉じ、UI・SPECの見直しで扱う）、[UI／SPEC Detail工程契約](Changes/CHG-000081/change.md) | 実装反復からPattern／CMP昇格の根拠を評価する |
| v0.22 共有Serverのリポジトリ横断表示 | 要求維持 | 実装済み — Release Gate待ち | [Project横断Contextの探索](../01_Discovery/Analysis/EXP-000029/exploration.md)、[Remote利用境界](../01_Discovery/Analysis/EXP-000033/exploration.md) | 全体回帰と正式な品質の再評価で確認する |
| v0.22 共有MCP接続 | 要求採用 | 実装済み — Release Gate待ち | [Local MCP／HTTPの探索](../01_Discovery/Analysis/EXP-000029/exploration.md)、[外部ログインと現在権限による共有利用](../01_Discovery/Definitions/REQ-000057/requirement.md) | 全体回帰と正式な品質の再評価で確認する |
| v0.22 旧実行追跡台帳の撤去 | Adopted | 実装済み — Release Gate待ち | [現行実装の確認](../07_Quality/05_Current_Implementation_Reality_Audit.md) | 旧台帳・専用検査と旧形式の期待値を撤去。必要な保証は現行の分割試行と技術回復の観測へ移した |
| v0.22 AI Runtime Registry／モデルProfile外部構成 | 要求採用 | 実装済み — Release Gate待ち | [実装とレビューの分担の探索](../01_Discovery/Analysis/EXP-000027/exploration.md)、[REQ-000044](../01_Discovery/Definitions/REQ-000044/requirement.md) | 全体回帰と正式な品質の再評価で確認する |

<a id="13-v0230--共有serverの常設運用耐久operation"></a>

### 1.2. v0.23.0 — Workbenchの使い勝手と共同作業の仕上げ

| 作業 | 判断状態 | 対応状態 | 情報源 | 次の処置／再評価契機 |
|---|---|---|---|---|
| v0.23 Workbenchでの作業の作成・編集 | Adopted | Planned | [計画判断の履歴](#3-計画判断の履歴) | Objective・Task・判断の作成・編集・削除の画面を用意する |
| v0.23 Directのブランチ切替えと作業領域の派生関係 | Adopted | Planned | [計画判断の履歴](#3-計画判断の履歴) | Directのブランチを切り替える操作と、作業領域の派生元の記録・表示を用意する |
| v0.23 GitHub操作とRoadmapの編集入口 | Adopted | Planned | [計画判断の履歴](#3-計画判断の履歴) | PR作成などのGitHub操作と、チャットAIからRoadmap・Milestoneを更新する入口を用意する。最終承認とmainへの統合は人間が行う |
| v0.23 試行の状態変化の画面・チャットAIへの通知 | Adopted | Planned | [Operation健全性と人間接続](../05_Autonomous_Operation.md#operation-health-and-human-interface) | 試行・Objectiveの状態の変化を、照会し直さなくてもWorkbenchとチャットAIへ届ける。待機中の試行の自動実行はv0.22へ移した（取り出し役）。保存・排他・重複防止・再入場はv0.22の分割保存を使う |
| v0.23 ログイン状態の維持 | Adopted | Planned | [外部ログインと現在権限による共有利用](../01_Discovery/Definitions/REQ-000057/requirement.md) | 共有MCPのOAuthに更新用トークンを加え、Gitホスト連携も自動で更新する。ログアウト・権限喪失・連携解除では無効にする。フロントAIの定期実行から無人で共有MCPを使えるようにする |
| v0.23 受け付ける操作の案内の拡張と担当者 | Adopted | Planned | [計画判断の履歴](#3-計画判断の履歴) | 受け付ける操作の案内を作業領域と判断へ広げる。Objective・Taskに担当者を持たせ、一覧で絞り込めるようにする |
| v0.23 試行の連鎖中の同期観測の費用削減 | 候補 | Planned | [v0.22の計測と処置](Changes/CHG-000082/work-dispatch-redesign-plan.md) | v0.22の計測時は、試行の連鎖中の同期ファイル観測（Git配置の全走査、実パス解決、Host側の実行先と旧送信方針の確認）により、一回の評価でServerの応答が最長約28秒止まった（v0.22では評価の間で制御を返し、評価をまたぐ停止はなくした）。旧送信方針の読取りは撤去済み。Version ControlのGit配置の読取りに、ファイルの識別付きの内容キャッシュを置く案のほか、観測の非同期化・別プロセス化も比較する。毎回新しく観測するという設計上の約束を変える案は、採否を人間が判断する |
| v0.23 v0.22からの再検討事項 | 候補 | Planned | [判断と対象範囲](Changes/CHG-000082/change.md#v022残件の判断--2026-11-28) | 管理セッション開始時の再認証（D-20）、Coordinator分割の全段階（D-40）、共有アクセスとRESTの構造・用語・共通処理の再整理を検討する。候補の記録であり、実装方式の採用ではない |
| v0.23 巨大ファイル・巨大関数の分割（B3） | Adopted | Planned | [是正の範囲と判断](Changes/CHG-000082/change.md#rereview-remediation) | v0.22ではCoordinatorとServerのソースのファイル構成・ファイル名を変えず、巨大関数も分解せずに是正した。対応する試験ファイルの分割も同時に扱う。担当：Qual-Lab。再評価契機：v0.23の着手時に、分割の単位と試験の所有を計画する |
| v0.23以降 CRDDのSkill／Plugin配布 | Adopted | Planned | [計画判断の履歴](#3-計画判断の履歴) | CRDDの規範文書とひな型をClaude Code・Codex・ChatGPTのSkill／Pluginとして配布する。Coworkは対象外。CHG-000082に混ぜず新しいCHGで扱い、Plugin版はリリース版に固定する。配布方法（リリース時に規範文書とtemplateをSkillフォルダへ生成コピーし、元ファイルのHashで正本との同一性を確認して配布用リポジトリで公開する案）は未決。担当：Qual-Lab。再評価契機：v0.22のリリース後 |

### 1.3. v0.24以降 — 常設運用と複数Server

| 作業 | 判断状態 | 対応状態 | 情報源 | 次の処置／再評価契機 |
|---|---|---|---|---|
| Linux配布と共有Serverの常設運用 | Adopted | Planned | [Remote Contextの探索](../01_Discovery/Analysis/EXP-000029/exploration.md) | Remote MCPの意味契約を作り直さず、Linux配布、Service起動・停止、設定、更新、Health、障害回復および本番同等E2Eを固定する。Windows前提の処理の扱いを決める（一部をv0.22へ前倒し済み。[H12](Changes/CHG-000082/change.md#独立レビュー後の人間の判断2026-12-11)） |
| 複数Serverでの構成 | Adopted | Planned | [計画判断の履歴](#3-計画判断の履歴) | 状態を持たないServer、共有ストレージおよび排他の差し替えで、複数のServerから同じ保存領域を扱う |
| CRDD自身の残件をCRDDで管理・実行する運用 | Adopted | Planned | [計画判断の履歴](#3-計画判断の履歴) | 残件の群をObjective、個々の作業をTaskとしてMCP・REST越しに管理し、Task実行で解決する |

### 1.4. 版未定・再評価待ち

| 作業 | 判断状態 | 対応状態 | 情報源 | 次の処置／再評価契機 |
|---|---|---|---|---|
| 自律Operationの意味契約とTrigger | 要求維持／解決案未決 | Unscheduled | [自律Operationの責務境界](../05_Autonomous_Operation.md#autonomous-operation-responsibility)、v0.22 Scope探索 | v0.23の完成後に、どの判断負荷を減らすか、読み取りだけでは足りない理由および許容可能なEffectを再確認する |
| 自律Operationの読み取り中心参照実証 | 解決案未決 | Unscheduled | [参照Operation実証](../05_Autonomous_Operation.md#reference-operation-experiments)、[安全境界](../05_Autonomous_Operation.md#14-pocで確認する境界) | 意味契約の再確認後、代表利用者と判断場面を選定し、外部Effectを伴わない実証で判断価値と人間負荷を測定する |
| 常設・自律Operationの有用性／安全性評価 | Adopted | Unscheduled | [実行知の探索](../01_Discovery/Analysis/EXP-000030/exploration.md)、[参照Operation実証](../05_Autonomous_Operation.md#reference-operation-experiments) | 自律Operationを採用する版のRelease Gateとして、価値、費用、人間負荷、誤作動、回復負担および停止条件を実行知から評価する |
| Repository Tool／Capability Registry | 要求採用 | Unscheduled | [版の取り込みの探索](../01_Discovery/Analysis/EXP-000013/exploration.md)、[REQ-000033](../01_Discovery/Definitions/REQ-000033/requirement.md) | Capability Contractと組織・Repository固有Adapterを分ける必要が具体化した時点で、版と範囲を再評価する |
| macOS対応 | Held | Unscheduled | [Product候補登録](../01_Discovery/99_Product_Candidates.md) | 実機Macまたは正式なmacOS実行環境を利用可能になった時点で、価値、対象構成、完成条件および版を再評価する |
| Self-hosted Provider | Held | Unscheduled | [Product候補登録](../01_Discovery/99_Product_Candidates.md) | 既存Adapter・実行許可・隔離の根拠が得られた後に、価値、安全性、費用および責任主体を再評価する |
| 高度な実行・計画最適化 | Held | Unscheduled | [Product候補登録](../01_Discovery/99_Product_Candidates.md) | 自律Operationの参照実証と実行評価から、人間判断と停止条件を保てる範囲を再評価する |
| ドキュメントインデックス基盤の整備とFilesのDocuments View | Held | Unscheduled | [Product候補登録](../01_Discovery/99_Product_Candidates.md#保持中の候補) | 担当：Qual-Lab。台帳・相対リンクでの探索負担が増すか、横断検索・追跡の共通要件が具体化した時に、document-model・Checkerとの重複、差分更新、作業領域別の鮮度、権限、未完成文書の扱い、大規模時の費用を再評価する |
| 複数Projectの横断調整・最適化 | Held | Unscheduled | [Product候補登録](../01_Discovery/99_Product_Candidates.md) | v0.22の読み取り専用Portfolio投影と後続の実行Evidenceを基に、Project間の優先順位、Capacity、投資判断およびEffect Authorityを別能力として採否する |
| 動的Plugin探索・リモートPlugin配布 | Held | Unscheduled | [Product候補登録](../01_Discovery/99_Product_Candidates.md) | 固定の登録一覧で拡張が足りないことが実測された時に、発行元への信頼、配布、更新および任意のコード実行の境界を再評価する |
| 複数組織向けの共有サーバー・画面 | Held | Unscheduled | [Product候補登録](../01_Discovery/99_Product_Candidates.md) | 共有サーバーを実際に運用した後に、組織間の分離、法務、運用主体、課金および事故対応を再評価する |
| 汎用プロジェクト管理Database | Held | Unscheduled | [Product候補登録](../01_Discovery/99_Product_Candidates.md) | プロジェクトの運営をCRDD自身に適用して、不足が繰り返された時に、既存正本から投影できない情報と独立した責任者の要否を再評価する |
| 高度なWBS／リスク／Forecast投影 | Held | Unscheduled | [Product候補登録](../01_Discovery/99_Product_Candidates.md) | PMや経営・管理層の利用を観測した後に、必要な項目、正本の責任者および推定の許容範囲を再評価する |

長期研究候補のうち、[v0.19へ採用したProject Runtime境界](../01_Discovery/Analysis/EXP-000028/exploration.md)は完了根拠へ移した。有用性・照合費用の改善候補は、自律Operationの参照実証と実行評価または版未定の高度な最適化へ責務ごとに分けた。将来候補の存在は、版予約、実装許可またはRelease条件を意味しない。長期能力地平との比較は未完了Taskではなく、各VersionのRelease Readinessで行う定期評価である。

### 1.5. 採用先の編集フィードバックからの還元

2026-10-06、人間はCommunication採用先の30候補の棚卸しとRoadmap化、および実行知に関わる項目の今回対応を指定した。全数処置、情報源の固定Hash、今回対象と対象外は[還元棚卸しと③の計画](Changes/CHG-000082/Evidence/261006_execution-intelligence-phase3.md)を参照する。候補保持を全項目の採用、版予約、採用先への書込みまたは汎用性の証明にしない。

| 作業 | 判断状態 | 対応状態 | 情報源 | 次の処置／再評価契機 |
|---|---|---|---|---|
| v0.22 実行知の保存刷新・安全診断・実績割当 | 人間指定／同じCHGの③ | In Progress | [候補17・22〜25・28・30の処置](Changes/CHG-000082/Evidence/261006_execution-intelligence-phase3.md#2-還元候補の全数処置) | Taskと一般Operation、安全化診断、実際割当、欠測と使用量を公開契約・Store・Reader・試験へ接続する。旧形式移行はフロントAIが担当し、Runtime互換を残さない。承認済み30日整理と双方の期間設定を反証する。 |
| 会話・範囲・成熟度・主張強度・レビュー完了の改善 | Exploring | Unscheduled | [候補1〜5・10〜13](Changes/CHG-000082/Evidence/261006_execution-intelligence-phase3.md#2-還元候補の全数処置) | Documentation／Agent／Discovery／Communicationの既存規則との差分を確認し、重複追加せず不足だけ具体化する。 |
| 意味モデル・完成物・声・章間接続・視覚投影・編集還流 | Exploring | Unscheduled | [候補6〜8・14〜21](Changes/CHG-000082/Evidence/261006_execution-intelligence-phase3.md#2-還元候補の全数処置) | Communication工程再開または追加実証時に、規則と参照実装を一体評価する。局所語彙・画像Recipe・90%目標を無条件に標準化しない。 |
| 作業中の還元捕捉と任意能力の再評価 | Exploring | Unscheduled | [候補9・24](Changes/CHG-000082/Evidence/261006_execution-intelligence-phase3.md#2-還元候補の全数処置) | Maintenance／Discoveryへ照合する。Communicationへの実行知接続は採用先の別変更として、現在需要・重複・導入費用を再評価する。 |
| Schema責務地図・RuntimeとGitの境界・統合した判断入力 | Exploring | Unscheduled | [候補22・26・27](Changes/CHG-000082/Evidence/261006_execution-intelligence-phase3.md#2-還元候補の全数処置) | 対象Architecture再開時にOwner・Writer・Readerと現行能力へ照合する。全Schemaの新基盤を先行構築しない。 |
| 分岐から保証への逆照合・正式承認入口・使用APIの契約照合 | Exploring | Unscheduled | [候補28〜30](Changes/CHG-000082/Evidence/261006_execution-intelligence-phase3.md#2-還元候補の全数処置) | Quality／Architecture再開時に未網羅を試験不足・設計不足・冗長実装へ処置する。公開入口・公式契約・独立した期待結果を確認し、Mock成功と実Provider成立を分ける。 |

## 2. 版ごとにできるようになること

現在のマイルストーン: v0.22.0

| 版 | 利用者ができるようになること | 成立させる基盤 | この版では行わないこと |
|---|---|---|---|
| v0.22.0 | Objective・Taskとして作業を登録し、DirectとIsolationの作業領域でAIに編集させ、独立レビューと是正の周回を経た結果をマージ・コミット・Pushできる。競合の解消やサブモジュールの追従もAIの単発Taskで行える。受け付けた試行はServerが順に取り出して実行する。人間・チャットAI・Workbenchが単体または共有のREST／MCPから同じ操作と状態を扱い、共有ではログインとGitホストでの本人の権限で対象を制限する。Project Context、Topic、MeetingおよびPortfolioで現在地と判断を把握できる | 分割保存、Docker隔離、Coordinator、CRDD Server（REST・MCP・Workbench、作業領域ごとの取り出し役）、共有アクセス（OAuth・Gitホスト権限）、AI選定、Project Management Projection、Topic／Meeting | Workbenchでの作業の作成・編集画面、状態変化の画面・チャットAIへの通知、ログイン状態の自動維持、Linux常設運用、複数Server、自律Operation、Internet一般公開、Workbench内の第二正本・独自業務ロジック |
| v0.23.0 | Workbenchの画面から作業の作成・編集、ブランチの切替え、作業領域の派生関係の確認、PR作成まで行える。試行の状態の変化が画面とチャットAIへ届く。共有Serverでもログイン状態が保たれ、フロントAIの定期実行から無人で使える | Workbenchの作成・編集画面、試行の状態変化の通知、ログイン状態の維持、GitHub操作、Roadmap・Milestoneの編集入口 | Linux常設運用、複数Server、自律Operation、Internet一般公開 |
| v0.24.0 | v0.24以降の版で、共有ServerをLinuxへ常設し、複数のServerで同じ保存領域を扱える。CRDD自身の残件をCRDDで管理・実行できる | Linux配布／Service運用、状態を持たないServerと共有ストレージ、排他の差し替え | 各版の開始時に判断する |
| 将来版 | 自律Operation、Self-hosted Provider、macOS、より高度なCapability Routing／再計画、Project間の投資・優先順位・Capacity最適化を、先行版のEvidenceに基づいて選択的に追加できる | Provider／Platform Adapter、実行知、v0.22の複数Repository分離、v0.24以降の常設実行Evidence | 実環境の根拠がない対応表明、単一Scoreによる自動判断、人間または配置先所有者のAuthority代替 |

公開済みv0.21.0以前の到達点と移行情報は[CHANGELOG](../CHANGELOG.md)を正本とし、本書へ複製しない。発展の中心は、機能数ではなく人間が扱う抽象度である。v0.22は作業の実行と共同作業を一通り動かし、v0.23はWorkbenchの使い勝手と共同作業を仕上げ、v0.24以降は常設環境と複数Serverへ広げる。将来の複数Project横断調整・最適化は、複数Projectを読めることではなく、Project間の資源・優先順位・投資およびEffect Authorityを扱う能力として別に判断する。

```text
v0.22  作業の実行と共同作業を、単体・共有のREST／MCP／Workbenchで一通り動かす
   ↓
v0.23  Workbenchの使い勝手と共同作業を仕上げる
   ↓
v0.24- 共有ServerをLinuxへ常設し、複数Serverへ広げる
   ↓
将来    自律Operation、Provider／Platformの拡張、Evidenceに基づく組織最適化
```

## 3. 計画判断の履歴

| 日付 | 採用・変更した計画 | 現在の参照先 |
|---|---|---|
| 2026-09-05 | v0.20を、ローカル単一Projectの試験体系、実行知、Runtime責務分離、限定分散、状態投影、localhost MCPへ固定。Linux／Remoteは後続へ分離 | [v0.20.0公開記録](../CHANGELOG.md#v0200--2026-09-11) |
| 2026-09-06 | Project運営、Topic、Meeting、Trust Policy、Capability Registry、Remote MCP、共有サーバー、複数Projectの読み取り専用Portfolio投影、自律Operationを当時のv0.21へ採用。2026-09-22の再編後はv0.22 | [現在のv0.22未完了作業](#12-v0220--project運営複数repository) |
| 2026-09-07 | AI Runtime Registry／モデルProfile外部構成を当時のv0.21へ追加した。2026-09-22の再編後はv0.22 | AI Runtime変更容易性の探索、[現在のv0.22未完了作業](#12-v0220--project運営複数repository) |
| 2026-09-11 | Workbenchを先行せず、Repository、`.crdd`、Tool、構造化結果、MCPの共通契約を先に整える基盤を当時のv0.21へ追加した。共通基盤はv0.21で閉じ、Workbench／共有サーバー Capabilityは2026-09-22の再編後にv0.22へ移した | Runtime Data Ownershipの探索、[v0.21共通Gate](#11-v0210--設計構造化の共通gate)、[v0.22未完了作業](#12-v0220--project運営複数repository) |
| 2026-09-11 | Linux／Remote Runtime、耐久Queue／Scheduler、Remote Trigger、実行評価を当時のv0.22へ採用。2026-09-22の再編後はv0.23。macOSは実環境取得まで版未定 | [現在のv0.23未完了作業](#13-v0230--共有serverの常設運用耐久operation) |
| 2026-09-12 | `.crdd`整理を構造化基盤の最初の作業として明示し、現行Producerと物理残存を分けて棚卸ししたうえで、リポジトリ内と共有サーバー領域の分離、親子階層、`config/`および`tmp/`の限定用途を目標Architectureへ固定する | [当時のPath棚卸し（退役案内）](../06_Architecture/Details/domain-model/04_Storage_Path_Reality_Audit.md)、[目標Architecture](../06_Architecture/Details/execution-model/03_Repository_Storage.md) |
| 2026-09-12 | 固定3 Role方式や永続認証Sessionを採用せず、Bearer TokenをRequestごとにConnection Credentialへ照合し、`workspace_ids[]`と`system_admin`を分離する。Chat AgentとCoding Agentは同じCRDD正本から解決したOperating Contextを使い、構造化Handoffで判断待ちと再開を接続する | [共有方式の変更履歴](Changes/CHG-000082/change.md#workbench-pre-oauth-history) |
| 2026-09-12 | v0.21へ採用し利用形態・完成条件・対象外を固定したCapabilityは、既知の使い捨て中間構造を正式化せず、現在宣言した利用形態を端から端まで閉じる。内部の段階実装は維持し、Roadmap候補や将来の一般的便利さだけでは実装しない | [実装完結性と最小責務](../19_Maintenance.md#宣言済みcapabilityの実装完結性と最小責務) |
| 2026-09-12 | 長期能力地平との比較を単発の未完了Taskから外し、各VersionのRelease Readinessで到達、未到達、境界変化を評価する定期Gateへ移した。業務プロセス投影とOrganization Runtimeの候補名も、実際の対象が分かる名称へ変更した | [Release Readiness](../19_Maintenance.md#53-release-readiness)、[目的別投影の規則](../21_Discovery.md#37-progressive-process-views) |
| 2026-09-12 | 当時の共有Workbenchの最小実装と業務プロセス分析の目的別投影を当時のv0.21へ採用した。WorkbenchはProject／Portfolio、Source Coverage、Topic／Meeting／判断待ち、正本導線および既存定型操作までを対象とする。目的別投影は単発の図作成にせず、Discovery進展時の項目別／全体Viewの再評価、プレーンテキスト記法、現行性および非該当理由を工程規則とTemplateで保持する。2026-09-22の再編後はWorkbenchをv0.22、常設運用をv0.23とする | Runtime Data Ownershipの探索、[目的別投影の規則](../21_Discovery.md#37-progressive-process-views)、[v0.22未完了作業](#12-v0220--project運営複数repository)、[v0.23未完了作業](#13-v0230--共有serverの常設運用耐久operation) |
| 2026-09-22 | v0.21をGroup Aの設計・構造化共通Gateで閉じ、Project Operation、Workbench、共有サーバー、Remote MCPおよび限定実証をv0.22へ移した。従来のv0.22常設運用はv0.23へ移し、Group B以降の未実装Capabilityをv0.21のQuality GapまたはRelease Gateとして扱わない | [v0.21共通Gate](#11-v0210--設計構造化の共通gate)、[v0.22 Project運営](#12-v0220--project運営複数repository)、[v0.23常設運用](#13-v0230--共有serverの常設運用耐久operation) |
| 2026-09-26 | v0.22の完成範囲を、Repository内のProject運営、同一Projectの複数Repository Federation、複数Projectの読み取り専用PortfolioおよびAI Runtime設定までとした。自律Operationの意味契約と参照実証はv0.23へ分離した | v0.22 Scope探索、[Project横断の再確認](../01_Discovery/Analysis/EXP-000033/exploration.md) |
| 2026-09-26 | 本格Trust Policy管理をv0.22から外した。信頼要素を混同しない原則と既存署名検証は維持し、将来は独立CapabilityとしてAdapter経由で利用側へ局所反映する | 利用者所有Trustの探索 |
| 2026-12-03 | 版ごとの方向を、v0.22は作業の実行と共同作業を一通り動かす、v0.23はWorkbenchの使い勝手と共同作業の仕上げ、v0.24以降はLinux常設運用と複数Serverとした。作業領域間の取り込みはv0.22へ移し、CRDD自身の残件をCRDDで管理・実行する運用はv0.24以降とした | [v0.22](#12-v0220--project運営複数repository)、[v0.23](#13-v0230--共有serverの常設運用耐久operation)、[v0.24以降](#13-v024以降--常設運用と複数server) |
| 2026-12-03 | v0.23の耐久Operation Queueと再開Schedulerを、未対応の「待機中の試行の自動実行と、画面への状態反映」に絞った。保存・排他・重複防止・再入場はv0.22の分割保存で扱う。Linux配布と共有Serverの常設運用はv0.24以降へ移した | [v0.23](#13-v0230--共有serverの常設運用耐久operation)、[v0.24以降](#13-v024以降--常設運用と複数server) |
| 2026-12-03 | Remote Event受付と許可済みOperation継続を取り下げた。CRDDにPAT・サービスアカウント・Webhook受付等の専用の仕組みは作らず、定期的な自動実行はフロントAI（MCPクライアント）の定期実行からMCPを使う。共有MCPの無人利用に必要なログイン状態の維持はv0.23で扱う | [v0.23 ログイン状態の維持](#13-v0230--共有serverの常設運用耐久operation) |
| 2026-12-03 | 自律Operationの3項目とRepository Tool／Capability Registryを版未定へ移した。正式検証の安全なHeadless出力は、前提の公開入口が現行CLIにないため取り下げ、必要になれば現行の入口を前提に改めて起こす | [版未定・再評価待ち](#14-版未定再評価待ち) |
| 2026-12-03 | 旧Runtime Traceability Projectionの移行を、移行も作り直しもしない退役へ変えた。試行の段階ごとの経路は設計書と品質定義・試験の関係で追跡する。v0.21で未観測の品質項目22件は、v0.22の正式な品質の再評価で項目ごとに処置する | [v0.22 完成させる残作業](#完成させる残作業) |
| 2026-12-10 | 試行の連鎖中にServerの応答が止まる件で、v0.22では取り出し役の再確認と起動中の確認の読み直しを減らした（連鎖中のイベントループの最長停止 約42〜47秒（初回計測）→約41秒→約28秒。いずれも評価の間で制御を返す前の計測）。評価の間では制御を返し、残る一回の評価内の停止は残存リスクとして受容した。残る同期観測の費用削減は、採否を保留したままv0.23へ持ち越した | [v0.23 同期観測の費用削減](#12-v0230--workbenchの使い勝手と共同作業の仕上げ) |
| 2026-12-10 | 待機中の試行の自動実行（取り出し役）をv0.23からv0.22へ移した。v0.22の再設計で実装したため。状態の変化を画面・チャットAIへ届ける通知はv0.23に残す | [v0.22 待機中の試行の自動実行](#11-v0220--作業の実行と共同作業を一通り動かす)、[v0.23 状態変化の通知](#12-v0230--workbenchの使い勝手と共同作業の仕上げ) |
| 2026-12-13 | v0.22の全体独立レビュー後の是正で、Coordinatorのソース・試験の分割（B3）、JSON解析の共通パッケージ、Workbenchでの操作の履歴の表示、旧形式の記録の片付け、AI履歴の使用量の意味と残ったGroupをv0.23へ送った。旧名のDocker資源・記録の片付けは、新版を実環境で起動する前の人間判断としてv0.22に残した。Coordinator設計文書の日付付き経過節の整理は、当初は次版へ送る予定だったが、利用者の判断（D-R5）でv0.22で行う | [v0.22](#11-v0220--作業の実行と共同作業を一通り動かす)、[v0.23](#12-v0230--workbenchの使い勝手と共同作業の仕上げ)、[是正の範囲と判断](Changes/CHG-000082/change.md#rereview-remediation) |
| 2026-12-14 | 利用者の判断で、Workbenchでの操作の履歴の表示（EMの操作の履歴とEIのAI履歴の両方をWorkbenchで確認できるようにする）と、Claudeの使用量の意味の確認（公式の説明と、この後の実AIの手動検証で確かめる）をv0.22へ戻した。B3はCoordinatorとServerのソース自体の分割であり、試験ファイルの分割はそれに伴うものとして記述を改めた。使用量は、同日の実AIの手動検証で各段の報告値を記録できることを確認した（各API応答の合計と最終値の照合は未実施） | [v0.22](#11-v0220--作業の実行と共同作業を一通り動かす)、[是正の範囲と判断](Changes/CHG-000082/change.md#rereview-remediation) |
| 2026-12-14 | 利用者の判断（H4・H5）で、v0.23の残件としていた旧実行知の `history.jsonl`（33件）を変換せず削除し、v0.22の残件としていた旧ラベルのDocker資源（コンテナ7・ネットワーク4）を削除した。`.crdd/tests` の残骸の片付けはv0.23に、旧契約名の記録の棚卸しはv0.22に残す | [v0.22](#11-v0220--作業の実行と共同作業を一通り動かす)、[v0.23](#12-v0230--workbenchの使い勝手と共同作業の仕上げ)、[再レビュー第2回の判断](Changes/CHG-000082/change.md#rereview2-real-verification) |
| 2026-12-14 | v0.23の候補3件を閉じた。JSON解析の共通パッケージは、現状の分量（写しは約300行の関数1つ）では独立したパッケージにする理由がないため、需要が出た時に検討する。開いたまま残ったAI履歴のGroupは、是正前に記録したリポジトリごとの懸念であり、このリポジトリでは旧形式のAI履歴を削除したため残っていない（利用者の判断）。旧形式の記録の片付けは、利用者の許可を得て `.crdd-tmp/tests`（旧 `.crdd/tests` の残骸）と `.crdd-tmp/tmp` を削除し、R1の証拠だけを残して完了した | [v0.23](#12-v0230--workbenchの使い勝手と共同作業の仕上げ)、[再レビュー第2回の判断](Changes/CHG-000082/change.md#rereview2-real-verification) |
| 2026-12-14 | 2026-12-04の利用者判断でv0.23以降へ持ち越したSkill／Plugin配布が計画に載っていなかったため、v0.23以降の行として追加した。v0.22には含めない | [v0.23](#12-v0230--workbenchの使い勝手と共同作業の仕上げ) |

計画変更時は、変更理由、影響する利用側・完成条件、追加・除外・保留の処置および変更トレースを示し、過去の判断を遡及上書きしない。活動中の課題、仮説、価値および採用境界は[個別探索分析](../01_Discovery/Analysis)と[統合Discovery](../01_Discovery/01_Product_Discovery.md)、未成熟な候補は[Product候補登録](../01_Discovery/99_Product_Candidates.md)が所有する。Roadmapは具体的なSchema、Path、契約または実装順序を定義しない。

## 4. 境界

[限定分散と統合結果の評価](../01_Discovery/Analysis/EXP-000028/exploration.md)は、v0.19で成立したProject Runtime機能の実務評価としてv0.20へ再編した。実装済み機能を未実装として作り直さず、実証で確認する差分だけを変更トレースへ固定する。

- `Adopted`は作業意図の採用であり、実装完了、統合、リスク受容またはReleaseを意味しない。`Exploring`は候補の保持であり、着手、優先順位または実行許可を意味しない。CHG、保守契約または承認済み是正が実行根拠となる実行・参照項目には判断状態を適用せず、`—（非適用）`と表示して対応状態と実行根拠だけを保持する。
- `In Progress`、`Planned`および`Unscheduled`は作業の対応状態であり、判断状態と混同しない。
- 完了した実装部品、試験結果、監査結果および過去の固定改訂版を本書へ複製しない。現在の未完了境界に必要な最小の情報源だけを示す。
- 標準ProfileにおけるAPI key課金、従量APIへの自動fallback、追加credit購入、自動plan切替およびHost fallbackは禁止または非対応の境界であり、現在の残件ではない。将来扱う場合はユーザーの明示設定、対象Provider／Account、分離Credential、予算およびOperation Authorityを持つ別Profile／別Capabilityとして判断する。
- 一つの項目が恒久的な概念、要求、設計、検証または変更履歴へ育った場合、その責務を持つルート正本またはCHGへ移し、本書には未完了の次の処置だけを残す。
- 長期発展方針、完了した§7.3.1～§7.3.3の改善意図、および残る個別能力候補の採用を分ける。完了根拠はCHGへ残し、未採用の第2段階の実行観測候補と第3～第6段階は`Held / Unscheduled`を維持する。各段階の開始時に人間が再評価する。
