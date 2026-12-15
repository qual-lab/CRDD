# BHV-000021 送信先・範囲・認可を確認して外部へ送信する

成果物種別: SPEC Detail
Behavior ID: `BHV-000021`
状態: Canonical
維持責任者: Qual-Lab
最終更新日: 2026-12-15

## 1. 目的とSource Definition

- 目的: 送信先・範囲・認可を確認して外部へ送信する。
- Source SPEC: [SPEC-000021](../../Definitions/SPEC-000021/spec_definition.md)
- 対象利用側: UI-000016
- 対象外: Source SPECにない画面、実装技術、追加Authorityまたは新しい利用者成果

## 2. Detailed Behavior

| 観点 | 判定 | 契約／理由 |
|---|---|---|
| Trigger | Applicable | 情報を外部へ送る時 |
| Precondition | Applicable | 人間が依頼前に送信先、目的、作業領域全体の情報分類と契約条件を確認し、送信を許可する |
| Authority | Applicable | 当該依頼の認可は許可範囲内の送信Effectに限り、結果受領や候補採用へ流用しない |
| Input | Applicable | 依頼識別情報、試行、送信目的、選択したProvider・モデル、固定したTask定義・リポジトリ改訂、対象作業領域と役割 |
| Validation | Applicable | 選択したProvider・モデル、固定したTask定義・リポジトリ改訂との一致を確認し、不一致や確認不能なら送信しない。入力の完全性と現在性を検査し、認識した秘密を含む入力を拒否する。変更対象の一覧が空の場合や、変更対象・読取り対象の各一覧に空のパス、重複、絶対パスまたは親参照がある場合は送信前に拒否する。実行役に示すパスは作業指示であり、ファイルへのアクセスを制限しない。管理領域（`.git`・`.crdd`）を遮蔽し、確認役には入れ子のリポジトリ（確認済みのサブモジュールを除く）と既知の機密パス、認識済みの秘密を含むファイルも見せない。ルートの `.crdd-tmp` は覆わず内容も検査しない |
| State／Transition | Applicable | 送信直前に当該依頼の認可を再確認し、許可された送信先に必要最小限の情報だけを送る。 |
| Sequence | Applicable | Trigger→Precondition／Authority／Validation→State／Effect→Resultの順を保つ |
| Effect | Applicable | 許可範囲内で送信し、要求、外部Effect、結果を元の依頼識別情報・試行・送信範囲に対応付ける。 |
| Output | Applicable | 送信前検査、要求発行、要求受理、外部Effect成立、結果観測および結果搬送を区別し、元の依頼識別情報・試行・送信範囲および結果項目ごとの根拠参照を結果へ結合する。編集結果はTask／Attemptと対象Workspace・変更観測を結合する。Task完了をCandidate固定・採用・Git統合済みと表示しない。 |
| Failure | Applicable | 送信先・範囲・認可の条件が不成立または不明なら要求発行前にEffect 0で停止する。認可の失効・取消・確認不能を含む。 |
| Recovery | Applicable | 失敗・観測不能時は新しいEffectを暗黙に発行せず、同じIdentityと未解消義務を保持して安全な再確認先を返す。 |

## 3. Behavior Flow

```text
情報を外部へ送る時
  ↓
人間が依頼前に送信先、目的、作業領域全体の情報分類と契約条件を確認し、送信を許可する
  ↓
選択したProvider・モデル、固定したTask定義・リポジトリ改訂と入力を照合し、依頼の認可を確認
  ├─ 不足／不一致／失効／取消／確認不能 → Effect 0で理由と戻り先
  └─ 成立
       ↓
許可された送信先に必要最小限の情報だけを送る。
       ↓
Success／Reject／Failure／Unknownを同じContextで返す
```

判定不能時: 不足を既定値で補完せず、新しいEffectを発行せず現在状態と未解消義務を保持する

## 4. UI Detail対応

| SCR／PRT／Interaction | 表示・操作する意味 | Result／Failure／Recovery | Coverage |
|---|---|---|---|
| [SCR-000016／PRT-000016.spec-000021](../../../04_UI/Details/Areas/operation/SCR-000016/screen.md) | 外部送信の条件と操作・状態・結果を利用者へ示す | Success／Reject／Failure／Unknown／Recovery | Covered |

## 5. Verification Intent

| Condition | 観測可能な成立／不成立 | Qualityへの引き渡し |
|---|---|---|
| Normal | 送信前検査、要求発行、要求受理、外部Effect成立、結果観測および結果搬送を区別し、元の依頼識別情報・試行・送信範囲および結果項目ごとの根拠参照を結果へ結合する。 | Source SPECと同じ正常義務へ統合 |
| Boundary | 選択したProvider・モデル、固定したTask定義・リポジトリ改訂との一致を確認し、不一致や確認不能なら送信しない。許可した送信先の内外を分け、外側への通信を発行しない | 境界条件を独立観測する |
| Failure | 送信先・範囲・認可の条件が不成立または不明なら要求発行前にEffect 0で停止する。 | 失敗を成功・未実行・不存在へ畳まない |
| Unknown | 不足を既定値で補完せず、新しいEffectを発行せず現在状態と未解消義務を保持する。結果不明でも自動再送しない | 観測不能を正常値へ畳まず再観測可能にする |
| Recovery | 失敗・観測不能時は新しいEffectを暗黙に発行せず、同じIdentityと未解消義務を保持して安全な再確認先を返す。 | Recoveryが非該当の場合も安全な戻り先を確認する |

## 6. Architectureへの引き渡し

- 保持すべきBehavior Contract: Trigger、Authority、対象Identity、Validation、Effect、Result、FailureおよびRecoveryを分離する。
- 配置を固定してはならない事項: Process、Transport、保存方式、Class、FunctionおよびFrontend／Backend分割。
- Architectureで決める事項: ARCH-000015がComponent、Boundary、Data／State Owner、Failure Boundaryおよび実行環境への配置を所有する。

## 7. 未確認事項・戻り条件

| 項目 | 現在状態 | Owner | 影響 | 戻り条件／再評価契機 |
|---|---|---|---|---|
| 実装配置 | N/A | Architecture工程 | BHVの意味契約には影響しない | Architecture Detailで配置する時 |
| 実利用条件 | OPEN | Source SPECのOwner | 定量条件と利用頻度は未固定 | 対象利用者の実利用確認または前提変更時 |

## 補足分析

Source SPECの観測可能な意味を詳細化した。ArchitectureまたはSource実装から新しい意味を逆輸入していない。

## Checklist

- [x] 独立したTriggerまたはResultを持つ
- [x] Source SPECへ接続した
- [x] TriggerからRecoveryまで全観点を評価した
- [x] N/Aに理由、OPENにOwner・影響・戻り条件を記録した
- [x] Normal、Boundary、Failure、UnknownおよびRecoveryを評価した
- [x] UI認識が必要な結果をUI Detailへ接続した
- [x] Architecture方式やSource実装を先取りしていない
- [x] 新しいUX Outcome、IA Object、UI PresentationまたはAuthorityを創作していない
