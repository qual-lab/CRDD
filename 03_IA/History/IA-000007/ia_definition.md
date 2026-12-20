# IA-000007 手元の情報源と横断情報源

> 再編前の判断根拠。現行の同番号とは別の定義。[移行先](../../../99_Roadmap/Changes/CHG-000083/ia-cutover.md)

成果物種別: IA定義
IA ID: `IA-000007`
状態: Canonical
維持責任者: Qual-Lab

## 意味と利用者成果

一つのRepositoryで日常作業を完了し、必要な時だけ横断情報へ進む。

### 利用場面

| 入力UC | 利用者／場面 | 保持する対象 | 区別する状態 | 根拠・判断への導線 |
|---|---|---|---|---|
| [UC-000026](../../Analysis/UC-000026/ia_analysis.fixed.md) | 開発者／リポジトリで作業を始める時 | Repository-local 情報源（Source）、日常作業、横断情報源、履歴管理能力 | 手元で利用可能（local available）／横断情報源を利用不能（cross-source unavailable）でも継続可能 | Repository→手元の正本→作業、必要時だけ横断表示 |

この表は入力UCごとの意味保持先である。共有定義へ統合しても、各行の対象・状態・導線を共通語だけへ丸めない。

## 対象・識別・関係

### 分析ObjectからCanonical Objectへの対応

| Source Analysis Object | Canonical Object | 処置 | 判断理由 |
|---|---|---|---|
| UC-000026: 手元の情報 | 手元の情報 | Same | Repository内で直接利用できるContextを保持する |
| UC-000026: 日常作業 | 手元の作業 | Rename | Repository内で完結する作業として保持する |
| UC-000026: 履歴管理能力 | 履歴管理能力 | Same | Git等へ交換可能な履歴境界として保持する |
| UC-000027: 作業ツリー状態 | 履歴管理状態 | Rename | 差替可能な履歴管理能力の現在状態として保持する |
| UC-000027: 差分 | 変更差分 | Rename | Pathと比較基準に結び付く変更として保持する |
| UC-000027: Commit候補 | 変更集合 | Rename | Staged集合とMessageに結び付く共有前単位として保持する |
| UC-000027: Push対象 | 外部共有対象 | Rename | Remote、Branch、Commit集合を確認対象として保持する |
| UC-000027: 操作結果 | 履歴管理操作結果 | Rename | 要求、受理、拒否、終了後状態を区別する |
| UC-000026: リポジトリ横断情報源 | リポジトリ横断情報源 | Same | 手元の情報で不足するときだけ参照する別情報源を保持する |

`Same`は意味を維持した名称統一、`Rename`は意味を変えないCanonical表示、`Merge`は同一の利用者成果を支える情報の統合、`Split`は一つの分析候補に含まれていた別Identityの分離を表す。正式入力から導けない`New`はここで追加せず、該当IA分析を再開する。

### Identity／Relationの変換

| Source Analysis Object | AnalysisのIdentity／Relation | Canonical Object | CanonicalのIdentity／Relation | 処置と理由 |
|---|---|---|---|---|
| UC-000026: 手元の情報 | 検証済みリポジトリの基点フォルダ（Repository Root） | 手元の情報 | 検証済みリポジトリの基点フォルダ（Repository Root） | Same。Repository内で直接利用できるContextを保持する |
| UC-000026: 日常作業 | 対象Repositoryへ結ぶ | 手元の作業 | 対象Repositoryへ結ぶ | Rename。Repository内で完結する作業として表示を明確にする |
| UC-000026: 履歴管理能力 | 接続口（Port）／利用能力（Capability）で識別 | 履歴管理能力 | 接続口（Port）／利用能力（Capability）で識別 | Same。Git等へ交換可能な履歴境界として保持する |
| UC-000027: 作業ツリー状態 | Repository＋Path＋観測改訂版 | 履歴管理状態 | Repository＋Path＋観測改訂版 | Rename。現在状態と観測時点を保持する |
| UC-000027: 差分 | Repository＋Path＋比較基準 | 変更差分 | Repository＋Path＋比較基準 | Rename。比較対象を失わない |
| UC-000027: Commit候補 | 選択したStaged集合とMessage | 変更集合 | Staged集合＋Message | Rename。共有前に選んだ変更を保持する |
| UC-000027: Push対象 | Repository＋Remote＋Branch＋送信対象Commit | 外部共有対象 | Repository＋Remote＋Branch＋Commit集合 | Rename。人間確認する送信対象を保持する |
| UC-000027: 操作結果 | 操作Identityと終了後観測 | 履歴管理操作結果 | 操作Identity＋要求／受理／終了後観測 | Rename。要求発行とRemote反映を区別する |
| UC-000026: リポジトリ横断情報源 | 情報源Identityと許可範囲で識別する | リポジトリ横断情報源 | 情報源Identityと許可範囲で識別し、Access Stateを保持する | Same。手元の情報で不足するときだけ参照する別情報源を保持する |

Object名だけでなく、同じものと別のものを区別するIdentity、およびObject間のRelationがAnalysisからどう変換されたかを明示する。CanonicalなIdentityまたはRelationを利用側で再解釈しない。

| 対象 | 利用者にとっての意味 | 識別・関係 |
|---|---|---|
| 手元の情報（Local Context） | 現在Repositoryが所有する正本 | 検証済みリポジトリの基点フォルダ（Repository Root） |
| 手元の作業（Local Work） | 手元で開始・完了できる仕事 | 対象Repositoryへ結合 |
| リポジトリ横断情報源（Cross-repository Source） | 横断表示から得る追加情報 | 情報源Identityと許可範囲で識別し、Access Stateを保持する |
| 履歴管理能力（Version Control Capability） | 履歴を扱う差替可能な能力 | 接続口（Port）／利用能力（Capability）で識別 |
| 履歴管理状態 | Staged、Unstaged、Untracked、Conflict等の現在状態 | Repository＋Path＋観測改訂版 |
| 変更差分 | 変更前後の内容 | Repository＋Path＋比較基準 |
| 変更集合 | Commit候補として選ばれた変更 | Staged集合＋Message |
| 外部共有対象 | Remoteへ送るBranchとCommit集合 | Repository＋Remote＋Branch＋Commit集合 |
| 履歴管理操作結果 | 要求、受理、拒否および終了後状態 | 操作Identity＋終了後観測 |

```text
[O: 手元の情報（Local Context）] --支える--> [O: 手元の作業（Local Work）]
[O: 手元の作業（Local Work）] --要求する場合がある--> [O: リポジトリ横断情報源（Cross-repository Source）]
[O: 手元の情報（Local Context）] --利用する場合がある--> [O: 履歴管理能力（Version Control Capability）]
[O: 履歴管理能力（Version Control Capability）] --観測する--> [O: 履歴管理状態]
[O: 履歴管理状態] --比較して示す--> [O: 変更差分]
[O: 変更差分] --選択してまとめる--> [O: 変更集合]
[O: 変更集合] --送信対象にする--> [O: 外部共有対象]
[O: 外部共有対象] --結果を返す--> [O: 履歴管理操作結果]
```

上表は複数の入力UCを横断して利用する中心対象を示す。入力固有の対象は「利用場面」の対応表にも保持し、中心対象へ統合できない意味を欠落として扱う。

## 状態・可視性・時間的な意味

入力UCで必要とされた状態は次のとおりである。状態実値を採用する場合は、下流工程で対応関係を定義し、この利用者向け区分を上書きしない。

- `UC-000026`: 手元で利用可能（local available）／横断情報源を利用不能（cross-source unavailable）でも継続可能

重要な状態、不足、判断要否は次の行動と同じ文脈で示す。観測不能を不存在や正常へ丸めない。

現在値、古い値、履歴、不明および利用不能を、入力UCが要求する区別のまま保持する。観測不能を不存在や正常へ丸めず、状態実値を採用する場合も利用者向けの意味との対応を失わない。

## 情報の優先度・まとまり・見つけ方・責任

| 観点 | 定義 |
|---|---|
| 情報の優先度 | 最初に利用者の判断対象、状態、判断要否を示し、識別情報と根拠は必要時に辿れるようにする。 |
| 情報のまとまり | 「利用場面」の各行にある対象・状態・根拠・次の行動を、入力UC固有の文脈として保持する。 |
| 見つけ方 | 「利用場面」の根拠・判断への導線を正とし、結果なし、判断待ち、失敗または状態不明からも根拠か安全な戻り先へ到達できるようにする。 |


### 責任と判断権限

| 入力UC | 情報を作成・更新・提供する責任 | 意味・状態・次の行動を決める権限 |
|---|---|---|
| UC-000026 | Repository正本を管理する主体が手元の正本を保ち、許可された横断情報源を提供する責任が許可された横断情報源を提供し、履歴を運ぶ責任が履歴を運ぶ | 利用者が横断参照の要否を選び、Repository正本を管理する主体が外部公開可能範囲を決める |
| UC-000027 | 履歴管理能力が現在状態・差分・操作結果を提供する | 利用者がStage、CommitおよびPush対象を決め、接続CredentialだけからAuthorityを生成しない |

責任と判断権限が同じ主体に属する場合も、情報を正確に保つ責任と、意味・状態・次の行動を確定する権限を同一視しない。各利用場面の導線は「利用場面」の対応表を正とし、結果なし、判断待ち、失敗、状態不明の場合も、根拠または安全な戻り先へ接続する。

ここで示す主体は、情報契約上必要な機能責任を表し、特定の人物・組織・Componentへの割当を確定しない。後続工程は、この責任境界を保ったまま実際の主体へ割り当てる。

## 失敗・制約・未確認事項

### 重要な失敗

- `UC-000026`: 共有Server未設定で手元作業まで止まる

### 制約・対象外


具体的な画面、UI部品、API、Schema、保存方式、Process構成は本定義で確定しない。正式な識別子や状態実値を用いる場合は平易な表示と対応付け、利用者が内部構造を知らなくても判断できるようにする。

## 検証意図

| 入力UC | 重要場面 | 避ける失敗 | 品質期待 |
|---|---|---|---|
| UC-000026 | 横断利用へ切り替える判断 | 共有Server未設定で手元作業まで止まる | 手元を既定にし横断を任意に保つ |
| UC-000027 | 外部へPushする直前 | 誤ったRemote、BranchまたはCommitを送り、失敗状態を隠す | 送信対象を示し、人間確認と終了後状態を保つ |

各利用場面で、重要な失敗を避けながら品質期待を満たせることを確認する。具体的な試験項目と実行方法はQuality工程で設計する。

### 人間判断・未確認事項・戻り条件

| 入力UC | UXから継承する確認事項 | 判断者 | 現在判定 | 未確認時の影響 |
|---|---|---|---|---|
| UC-000026 | REQ-000051: 開発者が「現在リポジトリだけで日常作業を完結する」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000051: 開発者が「日常作業をCommit SHAや特定Git実装から切り離す」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 開発者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 利用者成果、重要場面、失敗および品質期待を仮説として保持し、定量条件や実現方式を確定しない。 |
| UC-000027 | 役割別情報量、部分Stage、Large Repository、認証失敗時の負担、既存Toolとの比較価値 | 開発者、Project運営者／PMおよびQual-Lab | 後続確認が必要 | Screen、Visual、性能条件および高度な操作を確定しない |

IA固有の追加人間判断はない。これは入力UCの未確認事項が解消済みという意味ではない。正式入力にないObject、情報境界、所有責任または状態を追加する必要が生じた場合は人間の決定権限者へ戻す。UI／SPEC分析またはQuality Analysis / IAで対象・同一性・関係・状態・可視性・時間的な意味の不足または競合が判明した場合はIAを再開する。

## 後続工程との関係

| 接続先 | 保持する意味 |
|---|---|
| UI（UX＋IAの正式入力） | 情報の優先度、可視性、状態差、まとまり、見つけ方および関係の理解を保持する。 |
| SPEC（UX＋IAの正式入力） | 対象の識別、関係、状態、可視条件、責任および時間的な意味を保持する。 |
| Quality Analysis / IA（伴走） | 「一つのRepositoryで日常作業を完了し、必要な時だけ横断情報へ進む。」の成立条件、重要な失敗および検証意図を保持する。 |

ArchitectureやSourceへ直接引き渡さない。UI／SPECはUC DefinitionとIA Definitionの双方を正式入力として分析し、「利用場面」の各行を受入単位として扱う。

## 情報源

- [UC-000026のIA分析](../../Analysis/UC-000026/ia_analysis.fixed.md)
- [UC-000027のIA分析](../../Analysis/UC-000027/ia_analysis.fixed.md)

## 補足分析

なし。必須情報は前節までに保持する。

## Checklist

- [x] IA定義だけで情報契約を理解できる
- [x] 全入力UCの利用者成果・場面・対象・状態・導線を保持した
- [x] 情報Objectと利用者にとっての意味を定義した
- [x] IdentityとRelationを定義した
- [x] Source Identity／RelationからCanonical Identity／Relationへの変換を明示した
- [x] 全Canonical ObjectをSource Analysis Objectへ対応付け、暗黙の改名・分離・統合を残していない
- [x] StateとVisibilityを定義した
- [x] Temporal Meaningを定義した
- [x] Priority・Grouping・Findabilityを定義した
- [x] ResponsibilityとAuthorityを分けて定義した
- [x] 機能責任と実際の人物・組織・Componentへの割当を区別した
- [x] Failure・Risk・Constraintを定義した
- [x] Human Inputの必要性を評価した
- [x] UXから継承するOpen・GapとIA固有事項を区別し、IAへ戻す条件を明示した
- [x] UI・SPEC・Quality Analysis / IAへの接続を区別した
- [x] Verification Intentを明示した
- [x] 画面・Component・DB・API・Classを先取りしていない
- [x] 現行UI・Architecture・Sourceを正本としていない
- [x] 補足分析へ必須情報を退避していない
