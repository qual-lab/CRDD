# 全体レビュー指摘B5：識別子の切替対応表（2026-12-13）

決定の記録は[変更記録](../change.md)を正本とする。対象は `a6dd7e8c1` とステージ済みの候補を起点に、退役試験と実装トレースを整理した後の作業ツリー。照合した試験・シンボルの識別子、助言理由15件、定義元が確定した契約名8件（下表の保存契約4件を含む）とDockerラベル3件（診断Probe・通常試行・認証）を適用した。下表の状態欄（適用済み・未適用・退役・廃止）を正とする。運用上の切替や検証完了を示さない。

## 照合方法

- 試験IDは試験台帳の `owner` を、シンボルIDは登録ファイルの `subsystem` を現行の持ち主とする。廃止された登録は改名せず、残る登録と有効な参照だけを対応付ける。
- 同じ接頭辞へ移るMCPとHTTPの実行定義試験には、入口を表す区別を残す。MCPのシンボルには `crdd-server.mcp.` を使う。Coordinatorの公開パッケージ入口は `coordinator.public-entry` として、製品APIの `coordinator.public-api` と区別する。
- 台帳の依存関係、試験選定、シンボルの検証関係、品質台帳・現行設計が参照する値を追従する。品質定義の安定ID、機能や設計要素のID、過去の検証記録の引用、MCPツール名や操作の入力は置換しない。
- 350試験IDのうち98件、1,027シンボルIDのうち350件を改名。適用前に両集合で変更後の衝突が0件であり、対象のJSON内で旧値を参照する項目が台帳・実装トレースに限られることを確認した。選定・トレースの追従はCheckerと対応する試験で確認する。

## 保存・実行時の識別子（適用前の確認事項）

| 変更前 | 変更後の候補 | 適用前に確認する範囲 |
| --- | --- | --- |
| `crdd.coordinator.runtime` | `crdd.executor.runtime`（適用済み） | 旧版の終端記録が保持期間中に残ると、同じHomeの新規試行と一部の回復観測が停止する。新版は旧ラベルを読み替えず、旧記録を自動変換せず、保全条件も緩めない |
| `crdd.coordinator.authentication` | `crdd.executor.authentication`（適用済み） | 旧版で終わった認証も同じHomeの `settled` 記録を残し、新版はラベルの不一致で次の認証を始められない。旧記録を自動移行しない |
| `crdd.coordinator.probe` | `crdd.executor.probe`（適用済み） | 現行Doctorの隔離診断に到達する。既存の明示回復は元の記録の完全なラベルを照合する |
| `crdd.coordinator.distribution` | `crdd.docker-isolation.distribution`（適用済み） | Docker Isolationの明示試験だけの識別子。製品にはない |
| `workbench_ai_*` | `ai_adapter_advice_*`（適用済み。先頭の `advice_` は二重にしない） | 実装のAdvice出力、Executorの受理、実行モデルの保存と診断。固定値と組み立てる値の双方 |
| `dynamic_fake_provider_*` | Executorの現行出力は `executor_probe_*`、Coordinatorの未要求は `docker_probe_not_requested`、代役だけの結果は `simulated_provider_*` | 退役する経路は改名しない。残る検証器・試験・台帳の名前を `simulated-provider` に統一し、履歴の名称は当時の記録として扱う |
| `crdd-coordinator/docker-cli-trust` → `crdd-docker-isolation/docker-cli-trust` | 改名は経緯。D-R8で試験専用の契約名・版・説明関数を撤去した | 固定パス、元の実体・内容の照合と、操作間に更新できることは現行関数の試験で確認する |
| Docker隔離のネットワーク方針の `policyHash` の区切り `crdd-docker-network-policy-v1\0` と、ハッシュ入力の配列の先頭の版 `1` | 区切りは `crdd-docker-network-policy\0`、配列は用途・Provider・整列Host集合・443・`CONNECT` だけに切替済み（D-R8） | 同じ方針でも値は旧版と異なる。Proxyは起動時に同じHashを再照合するため、Proxy Imageを一緒に作り直す（D-R9）。旧版の試行は切替前に当時の版で閉じる |
| Docker隔離のネットワーク方針の `contractRevision: 1` | 削除（D-R8） | 方針値・試験・Proxyの検査から外す。追加Hostの検査、固定Hostとの合成、443／CONNECTの制限は維持する |
| Proxy ImageのDigest `sha256:4270d4dc5c3cddd9733712eb202309a51250b858a53e68882889edc88f413766` | `sha256:a43346cba61256663476196c0caee3977485666f7b2d955c562a20412b9ddd37`（作り直し済み、D-R9）。Proxy実装の `sourceSha256` は `8c2e829390c8580f5d08485b685cebad3a971ee70bcfe08d68fb300b4d7ac14a` | `image/assets.ts`・`images/build-inputs.json`・試験の固定値を更新。`buildDefinitionSha256` は不変。旧イメージは削除していない |
| `crdd-coordinator/provider-billing-policy` → `crdd-ai-adapter/provider-billing-policy` | 改名は経緯。D-R8で課金方針の記述から形式名・版欄を撤去した | サブスクリプション限定、追加支出や暗黙の切替の禁止など、Provider計画とCoordinatorの診断が使う方針値は維持する |
| `crdd-coordinator/provider-lifecycle`、`crdd-coordinator/provider-home`、`crdd-coordinator/provider-home-adapter` | Doctorの方針から形式名と版欄を撤去。既存JSONの `providerLifecycle` には現行方針だけを残す | 過去の実装状態を表す固定値は外し、今回のProbeの観測は `fakeProviderLifecycle` に分ける。認可・隔離・取消・回収処理は変更しない |
| `reportVersion`（診断結果）、`crdd-coordinator/provider-authentication` と改訂番号（認証結果） | 廃止（D-R8） | 診断モードと各観測、認証状態・終了値と元の回復参照を維持する。認証回復記録の読取り・書込みは変更しない |
| `crdd/ai-model-catalog` と改訂番号 | 廃止（D-R8）。正規化した `models` だけの本文を照合するため内容ハッシュが変わる | AI Adapter、設定のHTTP／OpenAPI、Workbenchの読取りと配布物を一緒に切り替える。旧版の試行は当時の版で終結・回復し、保存されたハッシュは変換しない |
| `crdd-version-control/fixed-revision-identity/v1`、`crdd-version-control/repository-local-ignore/v1` と各改訂番号 | 廃止（D-R8）。結果の形式専用の値だけを外す | Commit・Treeとリポジトリ実体の照合規則、ローカル除外の確認・清掃状態と `repository-local-ignore.…` 回復参照を維持する。結果欄の削除自体はハッシュを変えない |
| `crdd-version-control/local-change-set/v1` と改訂番号 | 廃止（D-R8）。変更四区分と観測状態を維持する | Gitの観測結果、HTTPの `/status` とOpenAPI、Workbenchの読取りと配布物をそろえる。MCPの変更一覧の結果は変更しない |
| ハッシュの区切り `crdd-logical-repository-v1`、`crdd-repository-instance-v1` | それぞれ `crdd-logical-repository`、`crdd-repository-instance` に切替済み（D-R8） | 同じ実体でも値は旧版と異なる。Commit・Treeは変更しない。旧版の試行・回復は切替前に当時の版で閉じる |
| `crdd-coordinator/workbench-ai-advice-provider-command` → `crdd-ai-adapter/advice-provider-command` | 改名は経緯。D-R8で助言起動計画から形式名と改訂番号を撤去 | AI Adapterの計画生成、Executorへの搬送、両Providerの結果検証を維持する |
| `crdd-coordinator/capabilities` → `crdd-server/capabilities` | 改名は経緯。D-R8で能力一覧から形式名と改訂番号を撤去 | B6で移管したServer CLIの目録と、一覧が実行許可を発行しない条件は維持する |
| `crdd-coordinator/operation-identity/v6`、`docker-repair-identity/v3`、`docker-restart-request/v1`、`docker-restart-scope/v2`（同じ接頭辞） | `crdd-execution-model/` への改名は経緯。現行ではD-R8により固定操作・Docker修復は版欄なし。再起動要求・対象範囲は版なしの区切りでダイジェストを求める | 生成、保存、読出し、回復参照への影響を対応付ける。ダイジェスト用の区切りは公開契約名ではない |
| 認証不存在根拠のハッシュの区切り `crdd-coordinator/authentication-unknown-absence` | `crdd-execution-model/authentication-unknown-absence` に切替済み（D-R8） | 旧版で保存した、認証作成結果が不明な限定終了の記録は新版で照合が一致しない。旧名の記録を認識しない扱いと同じで、自動変換しない |
| `crdd-coordinator/current-runtime-repair`、`crdd-coordinator/docker-restart-for-recovery` | 退役（D-R6。改名せず2値を削除し、CLIは受け付けた操作種別で整形を選ぶ） | 現行の生成元はなく、サーバー側の旧CLI整形にだけ残っていた。操作・残りのJSON項目・終了コードは維持する |
| `crdd-coordinator/external-send-policy/v3`（外部送信方針の `schema` の値） | 廃止（D-R3。版の欄ごと削除し、改名しない） | 構成モデルの検査・`policyHash`（区切り文字列も版なしの `crdd-external-send-policy\0`）、ひな型、このリポジトリの設定。版の欄を含む旧形式は未知キーとして `external_send_policy_invalid` で止まり、自動変換しない |
| 試験台帳 `contractRevision: 12`、各 `symbol.json` の `contractRevision: 1`、意味照合（`semantic-coverage-pilot.json`・意味IR）の `contractRevision: 0` | 廃止（D-R8・H1。欄ごと削除し、改名しない） | 文書モデルの閉じたキー集合の検査、templateのファイルとJSON Schema、このリポジトリの台帳・全15パッケージの `symbol.json`・意味照合ファイル。欄の残るファイルは未知キーとして不正になり、自動移行しない |
| 回帰計画の出力（`crdd/regression-test-plan`）の `contractRevision: 4` | 廃止（D-R8・H1） | `crdd-check --test-catalog` の計画出力。段階・選択・警告の内容は変えない |
| `crdd-version-control/repository-location/v1` | `crdd-version-control/repository-location`（D-R8・H1） | Version Controlの所在結果と、それを受け取らない実行モデルの拒否の試験。Root検証の規則は変えない |
| `crdd/visual-preview/v1`、`crdd/visual-browser-zoom-verification/v1`、`crdd/local-web-visual-verification/v1` | 末尾の `/v1` を外した値（D-R8・H1） | visual-previewのCLI・プレビューServer・ブラウザー検証の出力。検証の内容は変えない |

Coordinatorの認証・回復の条件は維持する。外部送信方針の読取り・検査の持ち主は構成モデルであり、方針Fileの版の欄はD-R3で廃止した（上表）。D-R8では一度改名した固定操作・Docker修復の保存上の版欄を撤去し、再起動要求・範囲の区切りは版のないダイジェスト入力へ移した。診断Probeの理由は生成元に合わせ、Executorは `executor_probe_*`、Coordinatorの未要求は `docker_probe_not_requested` とした。旧名の資源・保存記録を読み替えたり、自動で移行したりしない。切替前に旧資源と記録をそれぞれの所有版で観測し、回収や利用制止の手順を示す。

<a id="legacy-applied-decision"></a>
D-R7で、判断の適用時に試行の開始者を適用者（`appliedBy`）へ置き換えるようにした。この項目がない、D-R7より前に適用を始めた・適用済みの継続判断（レビュー上限からの再開を含む）は、新版では適用者を確認できず、その判断から試行を起動・取消しない（適用結果は確認不能として止まる）。保存値を変換せず、切替前に当時の版で試行を終結させる。手順は[切替手順](../../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)に従う。

<a id="legacy-label-cleanup"></a>
旧ラベル（`crdd.coordinator.runtime`・`crdd.coordinator.authentication`）を持つ実Dockerの資源と、旧契約名で保存した回復・終端記録は、新版を実環境で起動する前に、人間の許可を得て棚卸しし、旧版の手順で回収・片付ける必要がある。新版はこれらを自動で読み替え・移行・削除しない。今回の作業は実Dockerの資源と実環境の `.crdd` に触れていない。

<a id="executor-attempt-reason-cutover"></a>

## Executorの試行理由コードの対応

現行の発行元はExecutor。旧の接頭辞は `docker_process_controller_` で、表の左列はその後ろに続く値を示す。状態、回復ID、清掃の成立条件、Provider Homeの排他の取得・解放条件は変えない。保存済みの旧値を読み替えず、元の版で対象の回復を終えてから切り替える。

| 旧値の末尾 | 新値 | 関係する境界 |
|---|---|---|
| `plan_invalid` | `executor_attempt_plan_invalid` | 起動前拒否と未発行の保存 |
| `start_failed_closed` | `executor_attempt_start_failed_closed` | 起動失敗の公開結果 |
| `started` | `executor_attempt_started` | 起動成立の公開結果 |
| `recovery_unavailable` | `executor_provider_home_lock_unavailable` | Home排他取得前後と未発行の保存 |
| `home_lock_initialization_failed` | `executor_provider_home_lock_initialization_failed` | Home排他準備と未発行の保存 |
| `home_lock_descriptor_close_unconfirmed` | `executor_provider_home_lock_descriptor_close_unconfirmed` | Home排他の保全とCoordinatorの停止判断 |
| `provider_start_failed` | `executor_provider_start_unconfirmed` | 下位で開始を確認できないときの一次失敗 |
| `provider_start_observation_failed` | `executor_provider_start_observation_failed` | 開始観測の失敗と一次失敗の保存 |
| `execution_failed_closed` | `executor_attempt_failed_closed` | 技術実行の失敗側確定と一次失敗の保存 |
| `cleanup_unconfirmed` | `executor_attempt_cleanup_unconfirmed` | 清掃が未確認の公開完了結果 |
| `execution_restricted` | 廃止 | 旧実装だけが生成しており、現行の保存許可集合から外す。起動前の保護条件は維持 |

実行モデルの公開定数は `workAttemptExecutionFailureReasons`。現行の通知と保存を検査する試験 `coordinator:integration:lifecycle-notice-boundary` と、試行の結果を検査する `executor:unit:attempt-result` は、対象を変えず、登録名・ファイル名を現行の責務に合わせた。Executorの実装トレースは `executor.source.src.lifecycle.attempt-control` に接続する。

## 助言の理由コードの対応

AI Adapterが作る理由15件を、Executorの発行制限、実行モデルの保存語彙・非秘密診断と同じ対応で切り替える。旧値を新値として読み替えない。正常な助言結果、拒否条件、診断の項目と情報開示の条件は変えない。

| 変更前 | 変更後 |
| --- | --- |
| `workbench_ai_advice_references_invalid` | `ai_adapter_advice_references_invalid` |
| `workbench_ai_advice_result_identity_invalid` | `ai_adapter_advice_result_identity_invalid` |
| `workbench_ai_advice_result_input_invalid` | `ai_adapter_advice_result_input_invalid` |
| `workbench_ai_advice_result_items_invalid` | `ai_adapter_advice_result_items_invalid` |
| `workbench_ai_advice_result_schema_invalid` | `ai_adapter_advice_result_schema_invalid` |
| `workbench_ai_claude_completion_invalid` | `ai_adapter_advice_claude_completion_invalid` |
| `workbench_ai_claude_envelope_invalid` | `ai_adapter_advice_claude_envelope_invalid` |
| `workbench_ai_claude_metadata_invalid` | `ai_adapter_advice_claude_metadata_invalid` |
| `workbench_ai_claude_structured_output_invalid` | `ai_adapter_advice_claude_structured_output_invalid` |
| `workbench_ai_claude_turn_count_invalid` | `ai_adapter_advice_claude_turn_count_invalid` |
| `workbench_ai_codex_completion_invalid` | `ai_adapter_advice_codex_completion_invalid` |
| `workbench_ai_codex_final_message_invalid` | `ai_adapter_advice_codex_final_message_invalid` |
| `workbench_ai_codex_output_invalid` | `ai_adapter_advice_codex_output_invalid` |
| `workbench_ai_codex_tool_event_forbidden` | `ai_adapter_advice_codex_tool_event_forbidden` |
| `workbench_ai_provider_output_invalid` | `ai_adapter_advice_provider_output_invalid` |

## 試験台帳の対応

### access-management

| 変更前 | 変更後 |
| --- | --- |
| `crdd-domain-library:integration:filesystem-store-root` | `access-management:integration:filesystem-store-root` |
| `runtime-data:unit:path-resolver` | `access-management:unit:path-resolver` |

### ai-adapter

| 変更前 | 変更後 |
| --- | --- |
| `ai-runtime:integration:catalog-store` | `ai-adapter:integration:catalog-store` |
| `ai-runtime:unit:profile-catalog` | `ai-adapter:unit:profile-catalog` |
| `coordinator:unit:claude-structured-result` | `ai-adapter:unit:claude-structured-result` |
| `coordinator:unit:codex-structured-result` | `ai-adapter:unit:codex-structured-result` |
| `coordinator:unit:provider-billing-policy` | `ai-adapter:unit:provider-billing-policy` |
| `domain-model:unit:advice-result` | `ai-adapter:unit:advice-result` |
| `domain-model:unit:task-result` | `ai-adapter:unit:task-result` |

### checker

| 変更前 | 変更後 |
| --- | --- |
| `runtime-data:integration:consumer-closure` | `checker:integration:consumer-closure` |
| `semantic-coverage:unit:public-boundary` | `checker:unit:public-boundary` |

### configuration-model

| 変更前 | 変更後 |
| --- | --- |
| `domain-model:integration:network-policy` | `configuration-model:integration:network-policy` |
| `domain-model:unit:ai-selection:validation` | `configuration-model:unit:ai-selection:validation` |
| `runtime-data:integration:repository-paths` | `configuration-model:integration:repository-paths` |
| `runtime-data:integration:tool-runtime-config` | `configuration-model:integration:tool-runtime-config` |
| `runtime-data:unit:contract` | `configuration-model:unit:contract` |

### coordinator

| 変更前 | 変更後 |
| --- | --- |
| `orchestrator:integration:public-operation` | `coordinator:integration:public-operation` |
| `orchestrator:integration:public-owner-boundary` | `coordinator:integration:public-owner-boundary` |
| `orchestrator:integration:runtime-activity` | `coordinator:integration:runtime-activity` |
| `orchestrator:unit:task-requests` | `coordinator:unit:task-requests` |
| `coordinator:integration:orchestrator-platform-independence` | `coordinator:integration:task-platform-independence`（D-R14） |
| `coordinator:unit:orchestrator-execution-host-adapter` | `coordinator:unit:task-execution-host-adapter`（D-R14） |
| 統合ブロック `orchestrator:objective-task-lifecycle`・`orchestrator:decision-recovery`・`orchestrator:workspace-to-git` | `coordinator:objective-task-lifecycle`・`coordinator:decision-recovery`・`coordinator:workspace-to-git`（D-R14） |
| 外部境界 `orchestrator_public_contract` | `coordinator_public_contract`（D-R14） |

### crdd-server

| 変更前 | 変更後 |
| --- | --- |
| `mcp:integration:access-capabilities` | `crdd-server:integration:access-capabilities` |
| `mcp:integration:access-management-results` | `crdd-server:integration:access-management-results` |
| `mcp:integration:execution-tools` | `crdd-server:integration:execution-tools` |
| `mcp:integration:runtime-activity-adapter` | `crdd-server:integration:runtime-activity-adapter` |
| `mcp:integration:runtime-definition` | `crdd-server:integration:mcp-runtime-definition` |
| `mcp:integration:topic-meeting` | `crdd-server:integration:topic-meeting` |
| `mcp:integration:transport-lifecycle` | `crdd-server:integration:transport-lifecycle` |
| `mcp:system:stdio` | `crdd-server:system:stdio` |
| `mcp:system:streamable-http` | `crdd-server:system:streamable-http` |
| `mcp:unit:project-context` | `crdd-server:unit:project-context` |
| `workbench-server:integration:ai-verification` | `crdd-server:integration:ai-verification` |
| `workbench-server:integration:ai-verification-client` | `crdd-server:integration:ai-verification-client` |
| `workbench-server:integration:execution-activity-source` | `crdd-server:integration:execution-activity-source` |
| `workbench-server:integration:workspace-attempt-run` | `crdd-server:integration:workspace-attempt-run` |
| `workbench:integration:artifact-http` | `crdd-server:integration:artifact-http` |
| `workbench:integration:http-transport` | `crdd-server:integration:http-transport` |
| `workbench:integration:management` | `crdd-server:integration:management` |
| `workbench:integration:node-dependency-closure` | `crdd-server:integration:node-dependency-closure` |
| `workbench:integration:production-shell` | `crdd-server:integration:production-shell` |
| `workbench:integration:project-surface` | `crdd-server:integration:project-surface` |
| `workbench:integration:public-origin` | `crdd-server:integration:public-origin` |
| `workbench:integration:repository-action` | `crdd-server:integration:repository-action` |
| `workbench:integration:repository-action-http` | `crdd-server:integration:repository-action-http` |
| `workbench:integration:runtime-definition` | `crdd-server:integration:http-runtime-definition` |
| `workbench:integration:work-maintenance` | `crdd-server:integration:work-maintenance` |
| `workbench:system:parallel-work-attempts` | `crdd-server:system:parallel-work-attempts` |
| `workbench:system:public-entry` | `crdd-server:system:public-entry` |

### document-model

| 変更前 | 変更後 |
| --- | --- |
| `crdd-domain-library:integration:quality-change-control` | `document-model:integration:quality-change-control` |
| `crdd-domain-library:integration:reality-repository` | `document-model:integration:reality-repository` |
| `crdd-domain-library:system:quality-change-control` | `document-model:system:quality-change-control` |
| `crdd-domain-library:unit:repository-observation` | `document-model:unit:repository-observation` |
| `domain-model:integration:project-context-read` | `document-model:integration:project-context-read` |
| `domain-model:integration:project-portfolio` | `document-model:integration:project-portfolio` |
| `domain-model:unit:artifact-anchors` | `document-model:unit:artifact-anchors` |
| `domain-model:unit:artifact-architecture` | `document-model:unit:artifact-architecture` |
| `domain-model:unit:artifact-change` | `document-model:unit:artifact-change` |
| `domain-model:unit:artifact-checklist` | `document-model:unit:artifact-checklist` |
| `domain-model:unit:artifact-discovery` | `document-model:unit:artifact-discovery` |
| `domain-model:unit:artifact-document` | `document-model:unit:artifact-document` |
| `domain-model:unit:artifact-ia` | `document-model:unit:artifact-ia` |
| `domain-model:unit:artifact-inspection` | `document-model:unit:artifact-inspection` |
| `domain-model:unit:artifact-links` | `document-model:unit:artifact-links` |
| `domain-model:unit:artifact-markdown` | `document-model:unit:artifact-markdown` |
| `domain-model:unit:artifact-phase-diagrams` | `document-model:unit:artifact-phase-diagrams` |
| `domain-model:unit:artifact-quality-analysis` | `document-model:unit:artifact-quality-analysis` |
| `domain-model:unit:artifact-quality-definition` | `document-model:unit:artifact-quality-definition` |
| `domain-model:unit:artifact-quality-state` | `document-model:unit:artifact-quality-state` |
| `domain-model:unit:artifact-spec` | `document-model:unit:artifact-spec` |
| `domain-model:unit:artifact-ui` | `document-model:unit:artifact-ui` |
| `domain-model:unit:artifact-ux` | `document-model:unit:artifact-ux` |
| `domain-model:unit:artifact-ux-handoff` | `document-model:unit:artifact-ux-handoff` |
| `domain-model:unit:artifact-ux-inputs` | `document-model:unit:artifact-ux-inputs` |
| `domain-model:unit:outcome` | `document-model:unit:outcome` |
| `domain-model:unit:project-context-inspection` | `document-model:unit:project-context-inspection` |
| `domain-model:unit:reality-catalog` | `document-model:unit:reality-catalog` |
| `domain-model:unit:semantic-coverage` | `document-model:unit:semantic-coverage` |
| `domain-model:unit:test-catalog` | `document-model:unit:test-catalog` |
| `project-operation:integration:candidate-adoption` | `document-model:integration:candidate-adoption` |
| `project-operation:integration:project-projection` | `document-model:integration:project-projection` |
| `project-operation:integration:repository-project-context` | `document-model:integration:repository-project-context` |
| `project-operation:integration:topic-meeting-application` | `document-model:integration:topic-meeting-application` |
| `project-operation:integration:topic-meeting-record` | `document-model:integration:topic-meeting-record` |
| `project-operation:integration:topic-meeting-repository` | `document-model:integration:topic-meeting-repository` |
| `semantic-coverage:integration:bundle-publisher` | `document-model:integration:bundle-publisher` |

### execution-model

| 変更前 | 変更後 |
| --- | --- |
| `coordinator:unit:restart-checkpoint` | `execution-model:unit:restart-checkpoint` |
| `crdd-domain-library:unit:public-boundary` | `execution-model:unit:public-boundary` |
| `domain-model:integration:runtime-kernel-lock` | `execution-model:integration:runtime-kernel-lock` |
| `domain-model:integration:runtime-repository` | `execution-model:integration:runtime-repository` |
| `domain-model:unit:resource-book` | `execution-model:unit:resource-book` |

### workbench-ui

| 変更前 | 変更後 |
| --- | --- |
| `workbench:integration:artifact-presentation` | `workbench-ui:integration:artifact-presentation` |
| `workbench:integration:browser-connection` | `workbench-ui:integration:browser-connection` |
| `workbench:integration:browser-query` | `workbench-ui:integration:browser-query` |
| `workbench:integration:browser-runtime-closure` | `workbench-ui:integration:browser-runtime-closure` |
| `workbench:integration:profile-presentation` | `workbench-ui:integration:profile-presentation` |
| `workbench:integration:topic-meeting-presentation` | `workbench-ui:integration:topic-meeting-presentation` |
| `workbench:integration:view-response` | `workbench-ui:integration:view-response` |
| `workbench:system:actual-browser-visual` | `workbench-ui:system:actual-browser-visual` |
| `workbench:system:shared-access-browser` | `workbench-ui:system:shared-access-browser` |

## シンボル台帳の対応

### access-management

| 変更前 | 変更後 |
| --- | --- |
| `crdd-domain-library.test.integration.filesystem-store-root` | `access-management.test.integration.filesystem-store-root` |
| `domain-model.filesystem-store-root` | `access-management.filesystem-store-root` |
| `runtime-data.test.unit.path-resolver` | `access-management.test.unit.path-resolver` |

### ai-adapter

| 変更前 | 変更後 |
| --- | --- |
| `ai-runtime.catalog` | `ai-adapter.catalog` |
| `ai-runtime.public-api` | `ai-adapter.public-api` |
| `ai-runtime.test.catalog` | `ai-adapter.test.catalog` |
| `ai-runtime.test.catalog-store` | `ai-adapter.test.catalog-store` |
| `ai-runtime.types` | `ai-adapter.types` |
| `coordinator.source.src.security.claude.execution.plan` | `ai-adapter.source.src.security.claude.execution.plan` |
| `coordinator.source.src.security.codex.execution.plan` | `ai-adapter.source.src.security.codex.execution.plan` |
| `coordinator.source.src.security.provider.billing.policy` | `ai-adapter.source.src.security.provider.billing.policy` |
| `coordinator.source.src.security.workbench.ai.advice.provider.command` | `ai-adapter.source.src.security.workbench.ai.advice.provider.command` |
| `coordinator.source.src.security.workbench.ai.advice.provider.output` | `ai-adapter.source.src.security.workbench.ai.advice.provider.output` |
| `coordinator.test.unit.claude-structured-result` | `ai-adapter.test.unit.claude-structured-result` |
| `coordinator.test.unit.codex-structured-result` | `ai-adapter.test.unit.codex-structured-result` |
| `coordinator.test.unit.provider-billing-policy` | `ai-adapter.test.unit.provider-billing-policy` |
| `domain-model.attempt.advice` | `ai-adapter.attempt.advice` |
| `domain-model.attempt.task-result` | `ai-adapter.attempt.task-result` |
| `domain-model.test.unit.advice-result` | `ai-adapter.test.unit.advice-result` |
| `domain-model.test.unit.task-result` | `ai-adapter.test.unit.task-result` |

### checker

| 変更前 | 変更後 |
| --- | --- |
| `runtime-data.test.integration.consumer-closure` | `checker.test.integration.consumer-closure` |
| `semantic-coverage.test.unit.public-boundary` | `checker.test.unit.public-boundary` |

### configuration-model

| 変更前 | 変更後 |
| --- | --- |
| `ai-adapter.output.unambiguous-json-document` | `configuration-model.output.unambiguous-json-document` |
| `coordinator.selection.types` | `configuration-model.selection.types` |
| `coordinator.storage.ai-selection` | `configuration-model.storage.ai-selection` |
| `coordinator.test.integration.ai-selection-store` | `configuration-model.test.integration.ai-selection-store` |
| `domain-model.ai-selection.validation` | `configuration-model.ai-selection.validation` |
| `domain-model.configuration-entry` | `configuration-model.configuration-entry` |
| `domain-model.configuration-types` | `configuration-model.configuration-types` |
| `domain-model.configuration.network-policy` | `configuration-model.configuration.network-policy` |
| `domain-model.runtime-data-paths` | `configuration-model.runtime-data-paths` |
| `domain-model.storage.network-policy` | `configuration-model.storage.network-policy` |
| `domain-model.test.integration.network-policy` | `configuration-model.test.integration.network-policy` |
| `domain-model.test.integration.tool-runtime-config` | `configuration-model.test.integration.tool-runtime-config` |
| `domain-model.test.unit.ai-selection.validation` | `configuration-model.test.unit.ai-selection.validation` |
| `domain-model.tool-runtime-config` | `configuration-model.tool-runtime-config` |
| `runtime-data.source.src.core.runtime.data.contract` | `configuration-model.source.src.core.runtime.data.contract` |
| `runtime-data.test.integration.repository-paths` | `configuration-model.test.integration.repository-paths` |
| `runtime-data.test.unit.contract` | `configuration-model.test.unit.contract` |

### coordinator

| 変更前 | 変更後 |
| --- | --- |
| `ai-runtime.test.consumers` | `coordinator.test.consumers` |
| `coordinator.test.integration.orchestrator-platform-independence` | `coordinator.test.integration.task-platform-independence`（D-R14） |
| `coordinator.test.unit.orchestrator-execution-host-adapter` | `coordinator.test.unit.task-execution-host-adapter`（D-R14） |
| `executor.test.integration.attempt-host` | `coordinator.test.integration.attempt-host` |
| `executor.test.integration.provider-real-cli` | `coordinator.test.integration.provider-real-cli` |
| `executor.verification.attempt-host` | `coordinator.verification.attempt-host` |
| `executor.verification.provider-real` | `coordinator.verification.provider-real` |
| `orchestrator.activity.cursor` | `coordinator.activity.cursor` |
| `orchestrator.activity.read` | `coordinator.activity.read` |
| `orchestrator.activity.types` | `coordinator.activity.types` |
| `orchestrator.activity.validate` | `coordinator.activity.validate` |
| `orchestrator.application.public` | `coordinator.application.public` |
| `orchestrator.execution-diagnostics` | `coordinator.execution-diagnostics` |
| `orchestrator.execution-observation-port` | `coordinator.execution-observation-port` |
| `orchestrator.identity.repository-binding` | `coordinator.identity.repository-binding` |
| `orchestrator.public-api` | `coordinator.public-entry` |
| `orchestrator.queue-core` | `coordinator.queue-core` |
| `orchestrator.source.src.ports.clock.identity` | `coordinator.source.src.ports.clock.identity` |
| `orchestrator.source.src.ports.execution.port` | `coordinator.source.src.ports.execution.port` |
| `orchestrator.source.src.ports.lease.port` | `coordinator.source.src.ports.lease.port` |
| `orchestrator.source.src.ports.process.safety.port` | `coordinator.source.src.ports.process.safety.port` |
| `orchestrator.source.src.ports.task.recovery.port` | `coordinator.source.src.ports.task.recovery.port` |
| `orchestrator.source.src.public.contract.repository.relative.path` | `coordinator.source.src.public.contract.repository.relative.path` |
| `orchestrator.storage.public` | `coordinator.storage.public` |
| `orchestrator.storage.types` | `coordinator.storage.types` |
| `orchestrator.task.request-composition` | `coordinator.task.request-composition` |
| `orchestrator.test.integration.public-operation` | `coordinator.test.integration.public-operation` |
| `orchestrator.test.integration.runtime-activity` | `coordinator.test.integration.runtime-activity` |
| `orchestrator.test.public-owner-boundary` | `coordinator.test.public-owner-boundary` |
| `orchestrator.test.task-requests` | `coordinator.test.task-requests` |

### crdd-server

| 変更前 | 変更後 |
| --- | --- |
| `coordinator.test.integration.repository-workspace-runtime` | `crdd-server.test.integration.repository-workspace-runtime` |
| `coordinator.workspace.git` | `crdd-server.workspace.git` |
| `mcp.access-management.adapter` | `crdd-server.mcp.access-management.adapter` |
| `mcp.configuration.server` | `crdd-server.mcp.configuration.server` |
| `mcp.public-api` | `crdd-server.mcp.public-api` |
| `mcp.request.access-resolver` | `crdd-server.mcp.request.access-resolver` |
| `mcp.request.discover` | `crdd-server.mcp.request.discover` |
| `mcp.runtime-activity-adapter` | `crdd-server.mcp.runtime-activity-adapter` |
| `mcp.runtime-definition` | `crdd-server.mcp.runtime-definition` |
| `mcp.source.src.adapters.application.adapter` | `crdd-server.mcp.source.src.adapters.application.adapter` |
| `mcp.source.src.adapters.orchestrator.adapter` | `crdd-server.mcp.source.src.adapters.orchestrator.adapter` |
| `mcp.source.src.adapters.project.context.adapter` | `crdd-server.mcp.source.src.adapters.project.context.adapter` |
| `mcp.source.src.adapters.topic.meeting.adapter` | `crdd-server.mcp.source.src.adapters.topic.meeting.adapter` |
| `mcp.source.src.protocol.orchestrator.protocol` | `crdd-server.mcp.source.src.protocol.orchestrator.protocol` |
| `mcp.source.src.transports.request.handler` | `crdd-server.mcp.source.src.transports.request.handler` |
| `mcp.source.src.transports.stdio.transport` | `crdd-server.mcp.source.src.transports.stdio.transport` |
| `mcp.source.src.transports.streamable.http.transport` | `crdd-server.mcp.source.src.transports.streamable.http.transport` |
| `mcp.test.integration.access-capabilities` | `crdd-server.mcp.test.integration.access-capabilities` |
| `mcp.test.integration.access-management-results` | `crdd-server.mcp.test.integration.access-management-results` |
| `mcp.test.integration.protocol` | `crdd-server.mcp.test.integration.protocol` |
| `mcp.test.integration.runtime-activity-adapter` | `crdd-server.mcp.test.integration.runtime-activity-adapter` |
| `mcp.test.integration.runtime-definition` | `crdd-server.mcp.test.integration.runtime-definition` |
| `mcp.test.integration.topic-meeting` | `crdd-server.mcp.test.integration.topic-meeting` |
| `mcp.test.integration.transport-lifecycle` | `crdd-server.mcp.test.integration.transport-lifecycle` |
| `mcp.test.system.stdio` | `crdd-server.mcp.test.system.stdio` |
| `mcp.test.system.streamable-http` | `crdd-server.mcp.test.system.streamable-http` |
| `mcp.test.unit.project-context` | `crdd-server.mcp.test.unit.project-context` |
| `mcp.work-attempt.adapter` | `crdd-server.mcp.work-attempt.adapter` |
| `orchestrator.workspace.commands` | `crdd-server.workspace.commands` |
| `orchestrator.workspace.operations` | `crdd-server.workspace.operations` |
| `workbench-server.scripts.ai-verification-client` | `crdd-server.scripts.ai-verification-client` |
| `workbench-server.scripts.ai-verification-http` | `crdd-server.scripts.ai-verification-http` |
| `workbench-server.source.scripts.runtime-data` | `crdd-server.source.scripts.runtime-data` |
| `workbench-server.source.src.server.request.parse-json` | `crdd-server.source.src.server.request.parse-json` |
| `workbench-server.test.integration.ai-verification-client` | `crdd-server.test.integration.ai-verification-client` |
| `workbench-server.test.integration.work-maintenance` | `crdd-server.test.integration.work-maintenance` |
| `workbench-server.test.system.parallel-work-attempts` | `crdd-server.test.system.parallel-work-attempts` |
| `workbench-server.verification.access-store` | `crdd-server.verification.access-store` |
| `workbench.application.ai-profile-surface` | `crdd-server.application.ai-profile-surface` |
| `workbench.application.owner-artifact-surface` | `crdd-server.application.owner-artifact-surface` |
| `workbench.application.project-plan-surface` | `crdd-server.application.project-plan-surface` |
| `workbench.application.project-surface` | `crdd-server.application.project-surface` |
| `workbench.application.runtime-activity` | `crdd-server.application.runtime-activity` |
| `workbench.application.shared-access` | `crdd-server.application.shared-access` |
| `workbench.cli` | `crdd-server.cli` |
| `workbench.cli.command` | `crdd-server.cli.command` |
| `workbench.cli.node-version` | `crdd-server.cli.node-version` |
| `workbench.configuration.server` | `crdd-server.configuration.server` |
| `workbench.http.ai-selection` | `crdd-server.http.ai-selection` |
| `workbench.http.application` | `crdd-server.http.application` |
| `workbench.http.assets` | `crdd-server.http.assets` |
| `workbench.http.connection` | `crdd-server.http.connection` |
| `workbench.http.execution-runtime` | `crdd-server.http.execution-runtime` |
| `workbench.http.lifecycle` | `crdd-server.http.lifecycle` |
| `workbench.http.management` | `crdd-server.http.management` |
| `workbench.http.record` | `crdd-server.http.record` |
| `workbench.http.repository` | `crdd-server.http.repository` |
| `workbench.http.repository-view` | `crdd-server.http.repository-view` |
| `workbench.http.security` | `crdd-server.http.security` |
| `workbench.http.shared-view` | `crdd-server.http.shared-view` |
| `workbench.http.types` | `crdd-server.http.types` |
| `workbench.http.workspace` | `crdd-server.http.workspace` |
| `workbench.http.write-outcome` | `crdd-server.http.write-outcome` |
| `workbench.management.operations` | `crdd-server.management.operations` |
| `workbench.presentation.client-model` | `crdd-server.presentation.client-model` |
| `workbench.presentation.portfolio` | `crdd-server.presentation.portfolio` |
| `workbench.presentation.project` | `crdd-server.presentation.project` |
| `workbench.presentation.record` | `crdd-server.presentation.record` |
| `workbench.presentation.state` | `crdd-server.presentation.state` |
| `workbench.project.access-reader` | `crdd-server.project.access-reader` |
| `workbench.project.repository-action` | `crdd-server.project.repository-action` |
| `workbench.public-api` | `crdd-server.public-api` |
| `workbench.runtime-definition` | `crdd-server.runtime-definition` |
| `workbench.server` | `crdd-server.server` |
| `workbench.shared.repository-validation` | `crdd-server.shared.repository-validation` |
| `workbench.shared.repository.types` | `crdd-server.shared.repository.types` |
| `workbench.test.execution-activity-source` | `crdd-server.test.execution-activity-source` |
| `workbench.test.http.write-outcome` | `crdd-server.test.http.write-outcome` |
| `workbench.test.integration.ai-verification` | `crdd-server.test.integration.ai-verification` |
| `workbench.test.integration.artifact-http` | `crdd-server.test.integration.artifact-http` |
| `workbench.test.integration.http-transport` | `crdd-server.test.integration.http-transport` |
| `workbench.test.integration.management` | `crdd-server.test.integration.management` |
| `workbench.test.integration.node-dependency-closure` | `crdd-server.test.integration.node-dependency-closure` |
| `workbench.test.integration.production-shell` | `crdd-server.test.integration.production-shell` |
| `workbench.test.integration.project-surface` | `crdd-server.test.integration.project-surface` |
| `workbench.test.integration.public-origin` | `crdd-server.test.integration.public-origin` |
| `workbench.test.integration.repository-action` | `crdd-server.test.integration.repository-action` |
| `workbench.test.integration.repository-action-http` | `crdd-server.test.integration.repository-action-http` |
| `workbench.test.integration.runtime-definition` | `crdd-server.test.integration.runtime-definition` |
| `workbench.test.integration.workspace-attempt-run` | `crdd-server.test.integration.workspace-attempt-run` |
| `workbench.test.system.public-entry` | `crdd-server.test.system.public-entry` |
| `workbench.topic-meeting.action` | `crdd-server.topic-meeting.action` |
| `workbench.verification.workspace-attempt-evidence` | `crdd-server.verification.workspace-attempt-evidence` |
| `workbench.verification.workspace-attempt-run` | `crdd-server.verification.workspace-attempt-run` |
| `workbench.verification.workspace-output` | `crdd-server.verification.workspace-output` |

### docker-isolation

| 変更前 | 変更後 |
| --- | --- |
| `ai-adapter.claude.distribution` | `docker-isolation.claude.distribution` |
| `ai-adapter.codex.advice-distribution` | `docker-isolation.codex.advice-distribution` |
| `ai-adapter.codex.distribution` | `docker-isolation.codex.distribution` |
| `coordinator.docker-runtime.provider-docker-command-plan` | `docker-isolation.docker-runtime.provider-docker-command-plan` |
| `coordinator.source.src.security.docker.container.init.observation` | `docker-isolation.source.src.security.docker.container.init.observation` |

### document-model

| 変更前 | 変更後 |
| --- | --- |
| `coordinator.test-support.source-declaration` | `document-model.test-support.source-declaration` |
| `crdd-domain-library.artifact-entry` | `document-model.artifact-entry` |
| `crdd-domain-library.quality-change-control-entry` | `document-model.quality-change-control-entry` |
| `crdd-domain-library.reality-traceability-entry` | `document-model.reality-traceability-entry` |
| `crdd-domain-library.repository-entry` | `document-model.repository-entry` |
| `crdd-domain-library.source.src.index` | `document-model.source.src.index` |
| `crdd-domain-library.source.src.quality.change.control.quality.gate` | `document-model.source.src.quality.change.control.quality.gate` |
| `crdd-domain-library.source.src.reality.traceability.symbol.graph` | `document-model.source.src.reality.traceability.symbol.graph` |
| `crdd-domain-library.source.src.reality.traceability.symbol.manifest.model` | `document-model.source.src.reality.traceability.symbol.manifest.model` |
| `crdd-domain-library.source.src.repository.observation.filesystem.repository.observer` | `document-model.source.src.repository.observation.filesystem.repository.observer` |
| `crdd-domain-library.source.src.repository.observation.reality.symbol.repository.observer` | `document-model.source.src.repository.observation.reality.symbol.repository.observer` |
| `crdd-domain-library.test.integration.quality-change-control` | `document-model.test.integration.quality-change-control` |
| `crdd-domain-library.test.integration.reality-repository` | `document-model.test.integration.reality-repository` |
| `crdd-domain-library.test.system.quality-change-control` | `document-model.test.system.quality-change-control` |
| `crdd-domain-library.test.unit.repository-observation` | `document-model.test.unit.repository-observation` |
| `domain-model.activity-federate-relations` | `document-model.activity-federate-relations` |
| `domain-model.activity-markdown` | `document-model.activity-markdown` |
| `domain-model.activity-operation-types` | `document-model.activity-operation-types` |
| `domain-model.artifact-anchors` | `document-model.artifact-anchors` |
| `domain-model.artifact-architecture` | `document-model.artifact-architecture` |
| `domain-model.artifact-architecture-details` | `document-model.artifact-architecture-details` |
| `domain-model.artifact-architecture-relations` | `document-model.artifact-architecture-relations` |
| `domain-model.artifact-architecture-types` | `document-model.artifact-architecture-types` |
| `domain-model.artifact-architecture-validation` | `document-model.artifact-architecture-validation` |
| `domain-model.artifact-change` | `document-model.artifact-change` |
| `domain-model.artifact-checklist` | `document-model.artifact-checklist` |
| `domain-model.artifact-discovery` | `document-model.artifact-discovery` |
| `domain-model.artifact-document-header` | `document-model.artifact-document-header` |
| `domain-model.artifact-ia` | `document-model.artifact-ia` |
| `domain-model.artifact-identity` | `document-model.artifact-identity` |
| `domain-model.artifact-links` | `document-model.artifact-links` |
| `domain-model.artifact-markdown` | `document-model.artifact-markdown` |
| `domain-model.artifact-phase-diagrams` | `document-model.artifact-phase-diagrams` |
| `domain-model.artifact-quality-analysis` | `document-model.artifact-quality-analysis` |
| `domain-model.artifact-quality-definition` | `document-model.artifact-quality-definition` |
| `domain-model.artifact-quality-readiness` | `document-model.artifact-quality-readiness` |
| `domain-model.artifact-quality-templates` | `document-model.artifact-quality-templates` |
| `domain-model.artifact-quality-types` | `document-model.artifact-quality-types` |
| `domain-model.artifact-release` | `document-model.artifact-release` |
| `domain-model.artifact-spec` | `document-model.artifact-spec` |
| `domain-model.artifact-types` | `document-model.artifact-types` |
| `domain-model.artifact-ui` | `document-model.artifact-ui` |
| `domain-model.artifact-ux` | `document-model.artifact-ux` |
| `domain-model.artifact-ux-handoff` | `document-model.artifact-ux-handoff` |
| `domain-model.artifact-ux-inputs` | `document-model.artifact-ux-inputs` |
| `domain-model.artifact-verification-tables` | `document-model.artifact-verification-tables` |
| `domain-model.discovery-parse` | `document-model.discovery-parse` |
| `domain-model.discovery-types` | `document-model.discovery-types` |
| `domain-model.meeting-application` | `document-model.meeting-application` |
| `domain-model.meeting-entry` | `document-model.meeting-entry` |
| `domain-model.meeting-markdown` | `document-model.meeting-markdown` |
| `domain-model.meeting-markdown-update` | `document-model.meeting-markdown-update` |
| `domain-model.meeting-types` | `document-model.meeting-types` |
| `domain-model.project-context-entry` | `document-model.project-context-entry` |
| `domain-model.project-context-read` | `document-model.project-context-read` |
| `domain-model.project-context-types` | `document-model.project-context-types` |
| `domain-model.project-portfolio` | `document-model.project-portfolio` |
| `domain-model.reality-catalog` | `document-model.reality-catalog` |
| `domain-model.repository-observation` | `document-model.repository-observation` |
| `domain-model.repository-types` | `document-model.repository-types` |
| `domain-model.semantic-coverage` | `document-model.semantic-coverage` |
| `domain-model.semantic-ir` | `document-model.semantic-ir` |
| `domain-model.semantic-publish` | `document-model.semantic-publish` |
| `domain-model.semantic-relations` | `document-model.semantic-relations` |
| `domain-model.test-catalog` | `document-model.test-catalog` |
| `domain-model.test.integration.project-context-read` | `document-model.test.integration.project-context-read` |
| `domain-model.test.integration.project-portfolio` | `document-model.test.integration.project-portfolio` |
| `domain-model.test.unit.artifact-anchors` | `document-model.test.unit.artifact-anchors` |
| `domain-model.test.unit.artifact-architecture` | `document-model.test.unit.artifact-architecture` |
| `domain-model.test.unit.artifact-change` | `document-model.test.unit.artifact-change` |
| `domain-model.test.unit.artifact-checklist` | `document-model.test.unit.artifact-checklist` |
| `domain-model.test.unit.artifact-discovery` | `document-model.test.unit.artifact-discovery` |
| `domain-model.test.unit.artifact-document` | `document-model.test.unit.artifact-document` |
| `domain-model.test.unit.artifact-ia` | `document-model.test.unit.artifact-ia` |
| `domain-model.test.unit.artifact-inspection` | `document-model.test.unit.artifact-inspection` |
| `domain-model.test.unit.artifact-links` | `document-model.test.unit.artifact-links` |
| `domain-model.test.unit.artifact-markdown` | `document-model.test.unit.artifact-markdown` |
| `domain-model.test.unit.artifact-phase-diagrams` | `document-model.test.unit.artifact-phase-diagrams` |
| `domain-model.test.unit.artifact-quality-analysis` | `document-model.test.unit.artifact-quality-analysis` |
| `domain-model.test.unit.artifact-quality-definition` | `document-model.test.unit.artifact-quality-definition` |
| `domain-model.test.unit.artifact-quality-state` | `document-model.test.unit.artifact-quality-state` |
| `domain-model.test.unit.artifact-spec` | `document-model.test.unit.artifact-spec` |
| `domain-model.test.unit.artifact-ui` | `document-model.test.unit.artifact-ui` |
| `domain-model.test.unit.artifact-ux` | `document-model.test.unit.artifact-ux` |
| `domain-model.test.unit.artifact-ux-handoff` | `document-model.test.unit.artifact-ux-handoff` |
| `domain-model.test.unit.artifact-ux-inputs` | `document-model.test.unit.artifact-ux-inputs` |
| `domain-model.test.unit.outcome` | `document-model.test.unit.outcome` |
| `domain-model.test.unit.project-context-inspection` | `document-model.test.unit.project-context-inspection` |
| `domain-model.test.unit.reality-catalog` | `document-model.test.unit.reality-catalog` |
| `domain-model.test.unit.semantic-coverage` | `document-model.test.unit.semantic-coverage` |
| `domain-model.test.unit.test-catalog` | `document-model.test.unit.test-catalog` |
| `domain-model.topic-application` | `document-model.topic-application` |
| `domain-model.topic-entry` | `document-model.topic-entry` |
| `domain-model.topic-markdown` | `document-model.topic-markdown` |
| `domain-model.topic-markdown-update` | `document-model.topic-markdown-update` |
| `domain-model.topic-types` | `document-model.topic-types` |
| `project-operation.application.topic-meeting` | `document-model.application.topic-meeting` |
| `project-operation.domain.candidate-lifecycle` | `document-model.domain.candidate-lifecycle` |
| `project-operation.domain.project-projection` | `document-model.domain.project-projection` |
| `project-operation.domain.repository-project-context` | `document-model.domain.repository-project-context` |
| `project-operation.domain.repository-quality-projection` | `document-model.domain.repository-quality-projection` |
| `project-operation.domain.repository-release-projection` | `document-model.domain.repository-release-projection` |
| `project-operation.repository.topic-meeting` | `document-model.repository.topic-meeting` |
| `project-operation.test.integration.candidate-adoption` | `document-model.test.integration.candidate-adoption` |
| `project-operation.test.integration.project-projection` | `document-model.test.integration.project-projection` |
| `project-operation.test.integration.repository-project-context` | `document-model.test.integration.repository-project-context` |
| `project-operation.test.integration.topic-meeting-application` | `document-model.test.integration.topic-meeting-application` |
| `project-operation.test.integration.topic-meeting-record` | `document-model.test.integration.topic-meeting-record` |
| `project-operation.test.integration.topic-meeting-repository` | `document-model.test.integration.topic-meeting-repository` |
| `semantic-coverage.public-entry` | `document-model.public-entry` |
| `semantic-coverage.source.src.compilation.index` | `document-model.source.src.compilation.index` |
| `semantic-coverage.source.src.infrastructure.filesystem.semantic.bundle.publisher` | `document-model.source.src.infrastructure.filesystem.semantic.bundle.publisher` |
| `semantic-coverage.test.integration.bundle-publisher` | `document-model.test.integration.bundle-publisher` |

### execution-model

| 変更前 | 変更後 |
| --- | --- |
| `coordinator.source.src.execution.types` | `execution-model.source.src.execution.types` |
| `coordinator.source.src.storage.lock` | `execution-model.source.src.storage.lock` |
| `coordinator.state-storage.restart-checkpoint` | `execution-model.state-storage.restart-checkpoint` |
| `coordinator.test.unit.restart-checkpoint` | `execution-model.test.unit.restart-checkpoint` |
| `crdd-domain-library.test.unit.public-boundary` | `execution-model.test.unit.public-boundary` |
| `docker-isolation.cleanup.recovery-identity` | `execution-model.cleanup.recovery-identity` |
| `docker-isolation.test.unit.repair-checkpoint` | `execution-model.test.unit.repair-checkpoint` |
| `domain-model.attempt.repair-types` | `execution-model.attempt.repair-types` |
| `domain-model.attempt.repair-validation` | `execution-model.attempt.repair-validation` |
| `domain-model.src.repository.path` | `execution-model.src.repository.path` |
| `domain-model.storage.runtime-kernel-lock` | `execution-model.storage.runtime-kernel-lock` |
| `domain-model.storage.runtime-repository` | `execution-model.storage.runtime-repository` |
| `domain-model.test-fixture.runtime-kernel-owner` | `execution-model.test-fixture.runtime-kernel-owner` |
| `domain-model.test.integration.runtime-kernel-lock` | `execution-model.test.integration.runtime-kernel-lock` |
| `domain-model.test.integration.runtime-repository` | `execution-model.test.integration.runtime-repository` |
| `domain-model.test.unit.resource-book` | `execution-model.test.unit.resource-book` |

### executor

| 変更前 | 変更後 |
| --- | --- |
| `coordinator.execution.provider-observation` | `executor.execution.provider-observation` |
| `coordinator.execution.provider-result-reasons` | `executor.execution.provider-result-reasons` |
| `coordinator.provider.execution-plan` | `executor.provider.execution-plan` |
| `coordinator.source.src.security.docker.effect.runtime` | `executor.source.src.security.docker.effect.runtime` |
| `coordinator.source.src.security.docker.process.controller` | `executor.source.src.security.docker.process.controller` |
| `coordinator.source.src.security.provider.task.structured.result` | `executor.source.src.security.provider.task.structured.result` |
| `coordinator.source.src.security.workbench.ai.advice.result` | `executor.source.src.security.workbench.ai.advice.result` |

### workbench-ui

| 変更前 | 変更後 |
| --- | --- |
| `workbench.management.contract` | `workbench-ui.management.contract` |
| `workbench.management.permissions` | `workbench-ui.management.permissions` |
| `workbench.presentation.ai-selection-response` | `workbench-ui.presentation.ai-selection-response` |
| `workbench.presentation.api-path` | `workbench-ui.presentation.api-path` |
| `workbench.presentation.browser-application` | `workbench-ui.presentation.browser-application` |
| `workbench.presentation.browser-client` | `workbench-ui.presentation.browser-client` |
| `workbench.presentation.components` | `workbench-ui.presentation.components` |
| `workbench.presentation.components.activity-panel` | `workbench-ui.presentation.components.activity-panel` |
| `workbench.presentation.components.ai-profiles` | `workbench-ui.presentation.components.ai-profiles` |
| `workbench.presentation.components.connection` | `workbench-ui.presentation.components.connection` |
| `workbench.presentation.components.portfolio-panel` | `workbench-ui.presentation.components.portfolio-panel` |
| `workbench.presentation.components.project-context` | `workbench-ui.presentation.components.project-context` |
| `workbench.presentation.components.records` | `workbench-ui.presentation.components.records` |
| `workbench.presentation.components.task-attempt-panel` | `workbench-ui.presentation.components.task-attempt-panel` |
| `workbench.presentation.components.work-definition-controls` | `workbench-ui.presentation.components.work-definition-controls` |
| `workbench.presentation.connection` | `workbench-ui.presentation.connection` |
| `workbench.presentation.current-milestone-panel` | `workbench-ui.presentation.current-milestone-panel` |
| `workbench.presentation.management-panel` | `workbench-ui.presentation.management-panel` |
| `workbench.presentation.mutations` | `workbench-ui.presentation.mutations` |
| `workbench.presentation.pages.access` | `workbench-ui.presentation.pages.access` |
| `workbench.presentation.pages.artifact` | `workbench-ui.presentation.pages.artifact` |
| `workbench.presentation.pages.overview` | `workbench-ui.presentation.pages.overview` |
| `workbench.presentation.pages.project` | `workbench-ui.presentation.pages.project` |
| `workbench.presentation.pages.record` | `workbench-ui.presentation.pages.record` |
| `workbench.presentation.profile-management-panel` | `workbench-ui.presentation.profile-management-panel` |
| `workbench.presentation.queries` | `workbench-ui.presentation.queries` |
| `workbench.presentation.react-shell` | `workbench-ui.presentation.react-shell` |
| `workbench.presentation.record-operation-panel` | `workbench-ui.presentation.record-operation-panel` |
| `workbench.presentation.repository-operation` | `workbench-ui.presentation.repository-operation` |
| `workbench.presentation.router` | `workbench-ui.presentation.router` |
| `workbench.presentation.start-document` | `workbench-ui.presentation.start-document` |
| `workbench.presentation.stylesheet` | `workbench-ui.presentation.stylesheet` |
| `workbench.presentation.topic-meeting` | `workbench-ui.presentation.topic-meeting` |
| `workbench.presentation.view-url` | `workbench-ui.presentation.view-url` |
| `workbench.presentation.view-validation` | `workbench-ui.presentation.view-validation` |
| `workbench.presentation.workspace-diff` | `workbench-ui.presentation.workspace-diff` |
| `workbench.presentation.workspace-panel` | `workbench-ui.presentation.workspace-panel` |
| `workbench.test.integration.artifact-presentation` | `workbench-ui.test.integration.artifact-presentation` |
| `workbench.test.integration.browser-connection` | `workbench-ui.test.integration.browser-connection` |
| `workbench.test.integration.browser-query` | `workbench-ui.test.integration.browser-query` |
| `workbench.test.integration.browser-runtime-closure` | `workbench-ui.test.integration.browser-runtime-closure` |
| `workbench.test.integration.profile-presentation` | `workbench-ui.test.integration.profile-presentation` |
| `workbench.test.integration.topic-meeting-presentation` | `workbench-ui.test.integration.topic-meeting-presentation` |
| `workbench.test.integration.view-response` | `workbench-ui.test.integration.view-response` |
| `workbench.test.system.actual-browser-visual` | `workbench-ui.test.system.actual-browser-visual` |
| `workbench.test.system.shared-access-browser` | `workbench-ui.test.system.shared-access-browser` |
| `workbench.test.unit.request-path` | `workbench-ui.test.unit.request-path` |
