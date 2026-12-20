# SPEC-000011のArchitecture分析

> [再編前のIA番号](../../../99_Roadmap/Changes/CHG-000083/ia-cutover.md)を使った旧引き渡し範囲。現行IAの同番号には対応しない。新しい定義での再分析・検証は未実施。

成果物種別: Architecture分析（SPEC観点）
分析単位: `SPEC-000011`
状態: Canonical

## 1. 正式入力

- SPEC定義: [SPEC-000011 複数入口で同じ依頼・結果契約を保つ](../../../05_SPEC/Definitions/SPEC-000011/spec_definition.md)

このSPEC定義だけを正式入力とする。反対観点、上流工程、現行Architectureまたは実装から不足する意味を補わない。

## 2. Architectureへ引き継ぐSPEC契約

### 振る舞いの目的

複数入口で同じ依頼・結果契約を保つ。

### UX観点の分析結果

| UX分析 | 保持する利用者成果 |
|---|---|
| [UC-000028](../../../05_SPEC/Analysis/UC-000028/spec_analysis.md) | 入口を変えても同じ仕事を続ける |

### IA観点の分析結果

| IA分析 | 保持する情報構造 |
|---|---|
| [IA-000008](../../../05_SPEC/Analysis/IA-000008/spec_analysis.md) | 公開受付・通信方式・結果 |
| [IA-000023](../../../05_SPEC/Analysis/IA-000023/spec_analysis.md) | Consumer間で共用する標準Project Contextの情報契約 |

### 両観点の統合判断

stdio MCPまたはlocalhost HTTPから同じ仕事を依頼する時、通信方式を公開Application契約へ変換し、同じ入力・状態・結果・失敗分類を返す。

### 契機・事前条件・Authority

| 項目 | 契約 |
|---|---|
| 契機 | stdio MCPまたはlocalhost HTTPから同じ仕事を依頼する時 |
| 事前条件 | 公開Application契約へ適合する入力と利用可能なTransportがある |
| Authority | 呼出し元の既存Authorityだけを搬送する。TransportはAuthorityを追加しない |
| 判定不能 | 不足を既定値で補完せず、対象を変更せず理由と再確認先を返す |

### 振る舞い・状態・結果

```text
[stdio／localhost HTTP入力] -> [同じApplication Request]
 -> [同じ状態／結果／失敗分類]
```

- 振る舞い: 通信方式を公開Application契約へ変換し、同じ入力・状態・結果・失敗分類を返す。
- 成功条件: 入口の違いでAuthorityや結果の意味が変わらない。
- ここにない取消、再試行、回復または状態値を架空に追加しない。

### 失敗・回復・副作用

- 失敗: Transport固有値を意味契約へ混入せず、未対応入口を成立済みと表示しない。
- 副作用: Transport自体は意味を変更しない。下流Effectは同じApplication契約で制御する。
- 本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。

### 受入条件と検証義務

| 観点 | 受入条件 |
|---|---|
| 正常 | 入口の違いでAuthorityや結果の意味が変わらない |
| 境界 | 対応Transport／未対応Transport、同義入力／不正入力を分け、入口固有値で意味を変えない |
| 失敗 | Transport固有値を意味契約へ混入せず、未対応入口を成立済みと表示しない |
| 観測不能 | 不明を正常・不存在・完了へ丸めず、実際の副作用「Transport自体は意味を変更しない。下流Effectは同じApplication契約で制御する」と矛盾する結果を返さない |
| 対応UI | [UI-000007](../../../04_UI/Definitions/UI-000007/ui_definition.md)の操作・Feedbackと契機・結果・失敗が一致する |

### 対応するUI

- pairs_with: [UI-000007](../../../04_UI/Definitions/UI-000007/ui_definition.md)

### 制約

API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。

### 未確認事項・人間判断・戻り条件

正式入力に残る未確認事項を、解消済みとみなさず次のとおり継承する。

#### UC-000028から継承する確認事項

入力Definitionから継承した確認事項の由来: [UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md)

未確認事項は、統合元の要求ごとに次を保持する。

- REQ-000052: 開発者が「stdioとHTTPで同じ意味の操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択
- REQ-000052: プロジェクト運営者／PMが「入口が違っても同じプロジェクト操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択
- REQ-000014: 開発者が「入口が違っても同じCRDD正本と判断境界を使う」を行う際の判断基準、許容負担、利用環境および失敗後の選択
- 現在判定: 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。
- 確認事項: REQ-000052: 開発者が「stdioとHTTPで同じ意味の操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000052: プロジェクト運営者／PMが「入口が違っても同じプロジェクト操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000014: 開発者が「入口が違っても同じCRDD正本と判断境界を使う」を行う際の判断基準、許容負担、利用環境および失敗後の選択
- 判断者: 開発者を代表する利用者とQual-Lab。
- 未確認時の影響: 利用者成果、重要場面、失敗および品質期待を仮説として保持し、定量条件や実現方式を確定しない。
- Discoveryへ戻す条件: 想定した利用者、問題、望ましい変化または制約が誤っていると判明した場合。
- UX分析へ戻す条件: 利用場面、目的、得られる結果、重要場面、失敗または品質期待の統合判断が変わる場合。

再評価契機: 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。

#### IA-000008から継承する確認事項

入力Definitionから継承した確認事項の由来: [IA-000008](../../../03_IA/History/IA-000008/ia_definition.md)

| 入力UX | UXから継承する確認事項 | 判断者 | 現在判定 | 未確認時の影響 |
|---|---|---|---|---|
| UC-000028 | REQ-000052: 開発者が「stdioとHTTPで同じ意味の操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000052: プロジェクト運営者／PMが「入口が違っても同じプロジェクト操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000014: 開発者が「入口が違っても同じCRDD正本と判断境界を使う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 開発者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 利用者成果、重要場面、失敗および品質期待を仮説として保持し、定量条件や実現方式を確定しない。 |

IA固有の追加人間判断はない。これは入力UXの未確認事項が解消済みという意味ではない。正式入力にないObject、情報境界、所有責任または状態を追加する必要が生じた場合は人間の決定権限者へ戻す。UI／SPEC分析またはQuality Analysis / IAで対象・同一性・関係・状態・可視性・時間的な意味の不足または競合が判明した場合はIAを再開する。

再評価契機: 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。

#### SPEC固有の追加判断

現時点で追加の判断事項はない。これは上記の継承事項が解消済みという意味ではない。正式入力の意味、対応関係または成立条件に不足・競合が見つかった場合は、その意味を所有するUX／IAへ戻す。

### 検証意図

正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。

### 補足定義

なし。

この節にあるUX／IA／REQ参照は、正式入力である当該UI／SPEC Definitionが報告する来歴であり、Architectureの追加の正式入力ではない。

## 3. Architecture観点の分析

| 責務候補 | 状態Owner | 決定権限 | Effect／非該当 | 主な失敗境界 |
|---|---|---|---|---|
| [公開Transportの意味同一性のArchitecture定義](../../Definitions/ARCH-000012/architecture_definition.md) | MCP Server／運用CLI搬送Adapter | 呼出し元の既存Authorityだけを搬送する。TransportはAuthorityを追加しない | Transport自体は意味を変更しない。下流Effectは同じApplication契約で制御する。 | Transport固有値を意味契約へ混入せず、未対応入口を成立済みと表示しない。 |

### 観点別評価

| 観点 | 判定 | 根拠・引渡し |
|---|---|---|
| Responsibility | 評価済み | [公開Transportの意味同一性のArchitecture定義](../../Definitions/ARCH-000012/architecture_definition.md)へ入力Contractを意味変更せず渡す。 |
| Boundary／Component／Interface | 評価済み | 状態OwnerはMCP Server／運用CLI搬送Adapter。公開境界は入力定義のAuthority・Effect・制約を越えない。 |
| Data／State Ownership | 評価済み | MCP Server／運用CLI搬送AdapterをOwner候補とし、UI表示またはSPEC結果と内部状態を同一視しない。 |
| Failure／Recovery | 評価済み | Transport固有値を意味契約へ混入せず、未対応入口を成立済みと表示しない。Recoveryは入力定義にある場合だけ保持する。 |
| Security／Trust | 評価済み | 入力定義のAuthority、開示、Effect 0および非推定条件を保持する。 |
| Quality Constraint | 評価済み | 未観測・不明・制限・失敗を成功または不存在へ丸めない。 |
| Human Input | 継承あり | REQ-000052: 開発者が「stdioとHTTPで同じ意味の操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000052: プロジェクト運営者／PMが「入口が違っても同じプロジェクト操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000014: 開発者が「入口が違っても同じCRDD正本と判断境界を使う」を行う際の判断基準、許容負担、利用環境および失敗後の選択。 |
| Open／Gap | 上流確認を継承 | 現在判定: 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。Architecture固有の追加Gapはない。 |
| Verification Intent | 評価済み | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |

Human Inputの判断者は「開発者を代表する利用者とQual-Lab。」。再評価契機は「対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。」。Architectureはこれらを解消済みとせず、入力の意味が変わる場合はOwner工程へ戻す。

## 4. Architecture処置

| Architecture定義候補 | 処置 | 判断理由 |
|---|---|---|
| [公開Transportの意味同一性](../../Definitions/ARCH-000012/architecture_definition.md) | Same | 受付前／受付済／Effect前後の失敗／結果ありを入口間で同じ意味に保つ。Transport固有Schemaを公開意味契約として再定義しない。 |
| [Project・Portfolio状態投影と受入判断記録](../../Definitions/ARCH-000005/architecture_definition.md) | Same | Project Contextの取得結果をConsumer間で同じ意味に保ち、Consumer固有Store、Role外推測および独自の現在状態を作らない。 |

## 5. UI観点との統合時に確認すること

- 対応候補: UI-000007
- この分析にある状態、操作、Feedback、Authority、Effectの適用／非適用、失敗を、対応UIの契機と結果へ一つずつ照合する。
- 差分がある場合はArchitectureで推測せず、UI／SPEC対応レビューへ戻す。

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
