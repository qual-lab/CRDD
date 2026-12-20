# SPEC-000013のArchitecture分析

> [再編前のIA番号](../../../99_Roadmap/Changes/CHG-000083/ia-cutover.md)を使った旧引き渡し範囲。現行IAの同番号には対応しない。新しい定義での再分析・検証は未実施。

成果物種別: Architecture分析（SPEC観点）
分析単位: `SPEC-000013`
状態: Canonical

## 1. 正式入力

- SPEC定義: [SPEC-000013 Meeting・Topicを維持し候補を所有正本へ昇格する](../../../05_SPEC/Definitions/SPEC-000013/spec_definition.md)

このSPEC定義だけを正式入力とする。反対観点、上流工程、現行Architectureまたは実装から不足する意味を補わない。

## 2. Architectureへ引き継ぐSPEC契約

### 振る舞いの目的

TopicとMeetingを維持し、Meeting Outcomeを後続へ接続し、正当な履歴を保ったまま誤登録だけを安全に削除する。

### UX観点の分析結果

| UX分析 | 保持する利用者成果 |
|---|---|
| [UC-000034](../../../05_SPEC/Analysis/UC-000034/spec_analysis.md) | Meeting内容を候補化し採否を判断する |
| [UC-000035](../../../05_SPEC/Analysis/UC-000035/spec_analysis.md) | TopicとMeetingを一通り扱い、正当な履歴を残して誤登録だけを安全に除く |

### IA観点の分析結果

| IA分析 | 保持する情報構造 |
|---|---|
| [IA-000010](../../../05_SPEC/Analysis/IA-000010/spec_analysis.md) | Meeting・Topic・候補・採否 |

### 両観点の統合判断

Topicの現在状態とMeetingの時点記録を区別してCRUD・終了・訂正を行い、Meeting Outcomeを完了・Action・Topic・CHG・所有正本へ処置する。物理削除は誤登録だけに限定し、Relation影響を表示して人間が明示確認する。

### 契機・事前条件・Authority

| 項目 | 契約 |
|---|---|
| 契機 | Topic／Meetingの登録・変更・参照・終了・訂正・削除、またはMeeting Outcomeの処置を選ぶ時 |
| 事前条件 | 対象Identity、Owner Repository、現在改訂版、Relation、操作Authorityを確認できる |
| Authority | 通常更新、候補採否、物理削除を分ける。削除は影響表示後の人間による明示確認を必要とする |
| 判定不能 | 不足を既定値で補完せず、新しいEffectを発行せず現在状態と未解消義務を保持する |

### 振る舞い・状態・結果

```text
[Topic／Meeting] -> [登録／編集／取得／一覧]
       ├ Meeting Outcome -> [完了／Action／Topic／CHG／Owner正本／不採用]
       ├ 正当な履歴 -> [終了／撤回／訂正]
       └ 誤登録 -> [影響表示] -> [明示確認] -> [Relation整合＋物理削除]
```

- 振る舞い: Topicの現在状態とMeetingの時点記録を区別し、入口を変えても同じLifecycleと終了後状態を返す。
- 成功条件: Outcomeを全件処置し、未完了Actionの担当・期限・完了条件・追跡先を確定してMeetingを閉じられる。
- 継続調査・判断はTopicへ、採用済み変更はCHGへ接続し、Meeting当時の記録を現在状態で上書きしない。

### 失敗・回復・副作用

- 失敗: 競合改訂版、権限不足、部分更新、Relation不整合、削除結果不明を成功へ畳まない。
- 副作用: Topic／Meeting本文、Relation、候補処置、Action状態を更新し得る。物理削除では対象以外を連鎖削除しない。
- 回復: 部分成功では既知状態と再観測先を返し、削除前後のRelation整合を確認できなければ完了にしない。

### 受入条件と検証義務

| 観点 | 受入条件 |
|---|---|
| 正常 | Topic／Meetingの全操作とOutcome処置を同じ正本・Lifecycleで行い、Ownerと終了後状態を辿れる |
| 境界 | Topic／Meeting、時点記録／現在状態、終了／撤回／訂正／削除、未完了Action／未処置Outcomeを分ける |
| 失敗 | 競合・権限不足・部分成功・Relation不整合を隠さず、確認なしの物理削除と暗黙の連鎖削除を行わない |
| 観測不能 | 結果不明を完了へ丸めず既知の本文・Relation・処置状態と再観測先を返す |
| 対応UI | [UI-000009](../../../04_UI/Definitions/UI-000009/ui_definition.md)の操作・Feedbackと契機・結果・失敗が一致する |

### 対応するUI

- pairs_with: [UI-000009](../../../04_UI/Definitions/UI-000009/ui_definition.md)

### 制約

API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。

### 未確認事項・人間判断・戻り条件

正式入力に残る未確認事項を、解消済みとみなさず次のとおり継承する。

#### UC-000034から継承する確認事項

入力Definitionから継承した確認事項の由来: [UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md)

未確認事項は、統合元の要求ごとに次を保持する。

- REQ-000053: プロジェクト運営者／PMが「会議の内容を候補として整理し正本へつなぐ」を行う際の判断基準、許容負担、利用環境および失敗後の選択
- 現在判定: 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。
- 確認事項: REQ-000053: プロジェクト運営者／PMが「会議の内容を候補として整理し正本へつなぐ」を行う際の判断基準、許容負担、利用環境および失敗後の選択
- 判断者: プロジェクト運営者／PMを代表する利用者とQual-Lab。
- 未確認時の影響: 利用者成果、重要場面、失敗および品質期待を仮説として保持し、定量条件や実現方式を確定しない。
- Discoveryへ戻す条件: 想定した利用者、問題、望ましい変化または制約が誤っていると判明した場合。
- UX分析へ戻す条件: 利用場面、目的、得られる結果、重要場面、失敗または品質期待の統合判断が変わる場合。

再評価契機: 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。

#### IA-000010から継承する確認事項

入力Definitionから継承した確認事項の由来: [IA-000010](../../../03_IA/History/IA-000010/ia_definition.md)

| 入力UX | UXから継承する確認事項 | 判断者 | 現在判定 | 未確認時の影響 |
|---|---|---|---|---|
| UC-000034 | REQ-000053: プロジェクト運営者／PMが「会議の内容を候補として整理し正本へつなぐ」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | プロジェクト運営者／PMを代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 利用者成果、重要場面、失敗および品質期待を仮説として保持し、定量条件や実現方式を確定しない。 |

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
| [Topic・Meeting Lifecycleと正本への引渡しのArchitecture定義](../../Definitions/ARCH-000006/architecture_definition.md) | 文書モデルのTopic／Meeting責務 | 通常更新、候補採否、物理削除を分け、削除は影響表示後の人間による明示確認を必要とする | Topic／Meeting本文、Relation、候補処置、Action状態を更新し得る。対象外を連鎖削除しない | 競合改訂版、権限不足、部分更新、Relation不整合、削除結果不明を成功へ畳まない |

### 観点別評価

| 観点 | 判定 | 根拠・引渡し |
|---|---|---|
| Responsibility | 評価済み | [Topic・Meeting Lifecycleと正本への引渡しのArchitecture定義](../../Definitions/ARCH-000006/architecture_definition.md)へ入力Contractを意味変更せず渡す。 |
| Boundary／Component／Interface | 評価済み | 状態Ownerは文書モデルのTopic／Meeting責務。公開境界は入力定義のAuthority・Effect・制約を越えない。 |
| Data／State Ownership | 評価済み | 文書モデルのTopic／Meeting責務をOwner候補とし、UI表示またはSPEC結果と内部状態を同一視しない。 |
| Failure／Recovery | 評価済み | 部分成功では本文・Relation・処置結果の既知状態を返し、同じ対象を再観測する。削除前後のRelation整合を確認できなければ完了にしない。 |
| Security／Trust | 評価済み | 入力定義のAuthority、開示、Effect 0および非推定条件を保持する。 |
| Quality Constraint | 評価済み | 未観測・不明・制限・失敗を成功または不存在へ丸めない。 |
| Human Input | 継承あり | REQ-000053: プロジェクト運営者／PMが「会議の内容を候補として整理し正本へつなぐ」を行う際の判断基準、許容負担、利用環境および失敗後の選択。 |
| Open／Gap | 上流確認を継承 | 現在判定: 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。Architecture固有の追加Gapはない。 |
| Verification Intent | 評価済み | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |

Human Inputの判断者は「プロジェクト運営者／PMを代表する利用者とQual-Lab。」。再評価契機は「対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。」。Architectureはこれらを解消済みとせず、入力の意味が変わる場合はOwner工程へ戻す。

## 4. Architecture処置

| Architecture定義候補 | 処置 | 判断理由 |
|---|---|---|
| [Topic・Meeting Lifecycleと正本への引渡し](../../Definitions/ARCH-000006/architecture_definition.md) | Same | Topic／Meeting CRUD、Outcome処置、Action移管、Relation整合および安全な削除を同じLifecycleで成立させる。 |

## 5. UI観点との統合時に確認すること

- 対応候補: UI-000009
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
