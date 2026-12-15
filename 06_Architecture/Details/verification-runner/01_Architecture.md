# 試験の選定・計画と実施の境界

成果物種別: Architecture詳細設計
詳細設計領域: verification-runner
状態: Canonical
担当責任者: Qual-Lab
最終更新日: 2026-12-14
要求: [`REQ-000030`](../../../01_Discovery/Definitions/REQ-000030/requirement.md)
変更: [`CHG-000082`](../../../99_Roadmap/Changes/CHG-000082/change.md)

## 基本設計との関係

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000003](../../Definitions/ARCH-000003/architecture_definition.md) | 試験の台帳・選定・計画と、実施者が観測して記録する結果を区別する。 | Covered |

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | 台帳・計画・実施を所有者で分ける。 | [責務と配置](#責務と配置) |
| Interface Model | Required | Checkerの計画出力は試験結果と分ける。 | [計画と実行結果](#計画と実行結果) |
| Data Flow | Required | 台帳と変更集合を計画へ渡す。 | [責務と配置](#責務と配置) |
| State Model | Required | 計画、未実施、結果と観測不能を区別する。 | [計画と実行結果](#計画と実行結果) |
| Sequence | Required | 計画の順序と実施側の停止条件を区別する。 | [計画と実行結果](#計画と実行結果) |
| Failure／Recovery | Required | 観測できない変更や失敗した試験を成功にしない。 | [計画と実行結果](#計画と実行結果) |
| Deployment | Required | CheckerのCLIと対象ごとの試験入口へ配分する。 | [責務と配置](#責務と配置) |
| Observability | Required | 選んだ試験、計画理由、実施の有無を識別する。 | [計画と実行結果](#計画と実行結果) |
| Security Boundary | Required | 計画・条件宣言を実行許可へ読み替えない。 | [計画と実行結果](#計画と実行結果) |
| Implementation Structure | Required | 選定・計画と実行資源の境界を明示する。 | [実装構造](#implementation-structure) |

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | 計画は他の要求の実行状態を引き継がず、実施記録は対象の改訂版を区別する。 | [計画と実行結果](#計画と実行結果) |
| Timing | PASS | 高負荷の計画条件と、実行時に強制する上限を区別する。 | [計画と実行結果](#計画と実行結果) |
| Resource Lifecycle | PASS | 試験プロセスと一時領域はCheckerの計画で管理せず、試験の所有者が終了を確認する。 | [責務と配置](#責務と配置) |
| External Boundary | PASS | Git・ファイルからの読取りと試験の発行は別に扱う。 | [計画と実行結果](#計画と実行結果) |
| Failure／Recovery | PASS | 台帳・入力・観測の異常を計画成功へ、試験未実施を合格へ補完しない。 | [計画と実行結果](#計画と実行結果) |
| State／Consistency | PASS | 選定した項目と段階、実施側の証拠を混ぜない。 | [計画と実行結果](#計画と実行結果) |
| Observability | PASS | 計画の試験ID、必要条件と試験未起動を返す。 | [計画と実行結果](#計画と実行結果) |
| Security／Trust | PASS | 台帳、計画、許可を示す入力だけで試験を起動しない。 | [計画と実行結果](#計画と実行結果) |

- `PASS`: 詳細設計上の処置と根拠がそろった状態。実装・試験の合格ではない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。
- `OPEN`: 未解決の設計事項が残る状態。
- `FAIL`: 必須設計と矛盾するか、必要な設計が未充足の状態。

## 責務と配置

この領域は、[ARCH-000003](../../Definitions/ARCH-000003/architecture_definition.md)のうち、試験の選定、計画、実施記録を分ける境界を具体化する。独立した試験実行パッケージや一括実行CLIは提供しない。

| 責務 | 所有者と入出力 | 所有しないこと |
|---|---|---|
| 試験台帳 | 文書モデルの `test-catalog/inspect.ts` が台帳の形式、所有者、段階、パス、実在、関係を検査する。 | 変更に応じた選定、試験起動、実施済みの判断 |
| 変更観測と選定 | Checkerの `cli/test-catalog.ts` が対象とモードを受け付ける。基準指定時の変更集合はVersion Controlから取得し、`test-catalog/selection.ts` が台帳の所有者と利用側から試験を選ぶ。 | ソース本文から試験の意味や実行許可を推定すること |
| 段階計画 | Checkerの `test-catalog/plan.ts` が選定済み試験を段階へ配置する。公開CLIは選定理由、試験ID、パス、所有者、実施条件を返す。 | 実行コマンドの生成、子プロセスによる試験起動、結果収集 |
| 実行と記録 | 実行者が[品質保証の回帰手順](../../../16_Quality_Assurance.md#17-test-levels-and-regression)と[Checkerの操作手順](../../../19_Workflows/02_Checker.md#試験台帳と回帰計画)に従い、対象プロジェクトの入口を使って同じ改訂版の結果を記録する。 | Checkerの計画結果を合格、実行許可、統合やリリースの承認にすること |

## 計画と実行結果

1. 台帳検査だけなら、検査結果を返して終了する。明示した変更、基準からの差分、または全件を指定したときに計画を作る。
2. 計画は静的検査、単体、結合、システム、受入の順とし、必要なWindows専用段階を結合の後に示す。条件付き試験と人間の入力が必要な試験は、計画の実施条件を確認する。
3. 計画成功時も `testExecution: "not_started"`、`effectIssued: false` を返す。これは試験を起動していないことを示し、計画のためのGitやファイルの読取りまで否定する値ではない。
4. 実行者は先行段階の失敗で後続を止め、合格・失敗・未実施・観測不能を分ける。各試験の子プロセス、外部資源、一時領域はその試験の所有者が回収を確認する。計画には回収や実施結果を保存しない。

台帳が不正、対象が観測不能、変更の入力が不正な場合は、成功した計画を返さない。計画の「自動」は試験種別の表示であり、その試験を開始したことや実行権限を意味しない。高負荷試験（PT／LT）は条件がそろってもCheckerでは計画のみとし、別に明示承認した範囲で実施する。外部サービス、実環境、Windows専用条件、人間の合否判断も計画作成から許可を推定しない。

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `verification-runner.catalog-closure` | Flow／Consistency | 台帳と変更からの回帰選定 | 台帳と実在の所有者・段階・パスが一致し、正しい試験を選ぶ | 欠落、重複、不一致、観測不能 | UT／IT | Adjacent 1 Block | 集合差、選定理由と診断 | 試験未起動 | 変更の意味による検証範囲の妥当性は別に確認 |
| `verification-runner.stage-execution` | Sequence | 回帰計画と実行者の記録 | 段階順を計画に保持し、計画と実施結果を区別する | 先行失敗後の未実施を記録しない、計画を合格とする | UT／IT | Adjacent 1 Block | 単体で段階順、結合で公開結果、実施側の順序と停止は別の記録で確認 | 計画時は試験未起動 | 実施側の順序と停止は計画だけでは証明しない |
| `verification-runner.resource-intensive-gate` | Interface／Security Boundary | 高負荷の計画条件 | 不足時は拒否し、全条件がそろっても計画のみ | 不足の見落とし、条件充足だけで実行済みとする | IT／ST | Direct Boundary | 条件判定、拒否理由、計画専用結果 | 実PT／LT未起動 | 実項目の選定、上限の強制と実行は別に確認 |
| `verification-runner.boundary-progression` | Sequence／Implementation Structure | 局所、直接境界、隣接する処理、公開入口の試験 | 下位条件を確認してから後続の境界を実施する | 後段の成功から未観測の取消・回収を推定する | IT／ST | System/E2E | 各段階の開始・結果・未実施とその理由 | 段階ごとの資源の回収を観測する | 現行の実施順・停止と実環境差は未確認 |

導出キーは[品質統合](../../../07_Quality/04_Quality_Integration.md)からの参照を保つため維持する。設計上の境界を示すもので、品質項目の合格を表さない。

## Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | 通常・Windows専用・人間確認・高負荷で必要条件が異なる。 | 台帳の段階と実行プロファイルを別に宣言する。 | 条件が異なる試験を同じ入口で自動発行しない。 | 条件追加時は台帳・計画と起動する側を再照合する。 | `verification-runner.stage-execution` |
| Common Contract | Required | 選定と実施は同じ試験IDを使う。 | 文書モデルの台帳をCheckerへ渡し、役割ごとの結果を残す。 | 計画を実行済みにしない。 | 台帳形式の変更は選定と実施記録へ波及する。 | `verification-runner.catalog-closure` |
| Creation／Selection | Required | 入力に応じて計画対象が変わる。 | 明示変更、基準差分、全件から一つを選ぶ。 | 観測不能な差分を空と見なさない。 | 選定変更は欠落・不必要な試験を生まないか確認する。 | `verification-runner.catalog-closure` |
| State-dependent Behavior | Required | 台帳のみ、計画、実施結果で返す情報が違う。 | CLIは検査または計画を返し、実施者は別に結果を記録する。 | 試験未起動や失敗を合格へ補完しない。 | 状態変更は出力の利用側へ波及する。 | `verification-runner.stage-execution` |
| Composition／Recursion | Required | 台帳、変更集合、選定済み試験から計画を作る。 | 受理した台帳と変更集合を同じ呼出しで使用する。 | 部分的な観測だけで全体計画の成立を示さない。 | 各観測の失敗は計画の合否に反映する。 | `verification-runner.catalog-closure` |
| Lifecycle Ownership | Required | 計画の読取りと試験の実行資源の所有者が違う。 | 対象試験の所有者が起動・終了・回収を確認する。 | Checkerの計画は実行資源を発行しない。 | 回収未確認は成功へ補完せず実施記録に引き渡す。 | `verification-runner.boundary-progression` |
| External Boundary | Required | 実行条件と実環境の開始は別に確認する。 | 高負荷はCheckerでは計画のみとし、適用先で実行許可を得る。 | 条件の記入だけで実行を許可しない。 | 対象条件の変更は直接境界と公開入口で別々に確認する。 | `verification-runner.resource-intensive-gate` |

## 現行実装との照合

Checkerの台帳・段階計画への接続は[Checker設計](../checker/01_Architecture.md#試験台帳モデルと回帰計画の境界)に示す。現行の品質項目への適用、実施結果と未観測範囲は[品質統合](../../../07_Quality/04_Quality_Integration.md)を参照する。設計適合を試験の成功に数えない。

## 上流UI／SPEC Detailとの関係

| Detail Source | UI／SPEC Definition | この領域が担当するSCR／PRT／Interaction／BHV | Relation状態 | 未解決Gap／戻し先 |
|---|---|---|---|---|
| [UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md) | ARCH-000003のSource Definition | 同Traceability表で上記ARCH-IDへ接続された全Detail ID | Covered | Detailの意味変更はUI／SPECへ、配置責務の変更は該当ARCH定義へ戻す |

担当Interaction Relation: `PRT-000015.spec-000020`。

試験計画、実施結果、未確認事項を区別し、画面や記録から新しい実行許可を発行しない。

## 退役した一括実行

当時の独立パッケージ、段階実行、結果集約の設計は[切替前のGit版](https://github.com/qual-lab/CRDD/blob/a6dd7e8c17158dc0633e49f866caac72ed914064/06_Architecture/Details/verification-runner/01_Architecture.md)で参照できる。旧試験と実行結果は当時の保証に限り、現在の計画や実行手順の成功根拠にしない。

## Checklist

- [x] 関連するARCH-IDと担当する責務断面を明示した
- [x] 10種類の詳細成果物を全数Applicability判定した
- [x] Requiredを実在する節または成果物へ接続した
- [x] N/AにArchitecture上の理由を記録した
- [x] 8種類のEngineering Concernを全数評価した
- [x] PASSを設計済みの意味に限定した
- [x] Component、Interface、Data／StateおよびSequenceを必要な粒度で具体化した
- [x] Failure／Recovery、ObservabilityおよびSecurity Boundaryを具体化した
- [x] 7種類のImplementation Structure観点を全数Applicability判定した
- [x] 二つ目の具象実装がある責務で、共通契約への昇格または非昇格理由を評価した
- [x] Qualityへ渡す設計項目を局所的な導出キーまたは同等に一意な参照へ接続した
- [x] Qualityへ対象、正常条件、反証する失敗、観測および終了後条件を渡した
- [x] Human Inputの必要性とOpen／Gapを評価した
- [x] 現行実装との照合をReality Auditとして分離した
- [x] Source構造をCanonical詳細設計へ逆輸入していない
