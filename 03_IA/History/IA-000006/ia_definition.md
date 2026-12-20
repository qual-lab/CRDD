# IA-000006 Project・Repository・Binding・読取り投影（Projection）

> 再編前の判断根拠。現行の同番号とは別の定義。[移行先](../../../99_Roadmap/Changes/CHG-000083/ia-cutover.md)

成果物種別: IA定義
IA ID: `IA-000006`
状態: Canonical
維持責任者: Qual-Lab

## 意味と利用者成果

論理Projectを一つに見ながら、情報源、物理Root、不完全性を取り違えず現在地を判断する。

### 利用場面

| 入力UC | 利用者／場面 | 保持する対象 | 区別する状態 | 根拠・判断への導線 |
|---|---|---|---|---|
| [UC-000030](../../Analysis/UC-000030/ia_analysis.fixed.md) | プロジェクト運営者／PM／プロジェクト状況を確認する時 | プロジェクト（Project）、プロジェクト項目、読取り投影（Projection）、情報源（Source）、改訂版（Revision）、観測時点（Observed At）、対象範囲（Coverage）、競合 | complete／partial／開示制限（restricted）／stale／競合あり（conflicting）／不明（unknown） | プロジェクト→現在投影→不足・競合→情報源→次の判断 |
| [UC-000031](../../Analysis/UC-000031/ia_analysis.fixed.md) | プロジェクト運営者／PM／参照または操作対象を選ぶ時 | プロジェクト（Project）、リポジトリ（Repository）、リポジトリの基点フォルダ（Repository Root）、結合情報（Binding） | 確認済み（verified）／未確認（unverified）／曖昧（ambiguous）／利用不能（unavailable） | Project→Repository→Binding→検証済みRoot |
| [UC-000039](../../Analysis/UC-000039/ia_analysis.fixed.md) | 経営・管理層／複数プロジェクトの一覧の優先度を判断する時 | プロジェクト概要（Project Summary）、比較軸、対象範囲（Coverage）、観測時点（Observed At）、公開関係（Exposure）、情報源（Source） | complete／partial／開示制限（restricted）／stale／競合あり（conflicting） | Portfolio→差→対象範囲（Coverage）→Project→情報源（Source） |
| [UC-000027](../../Analysis/UC-000027/ia_analysis.fixed.md) | 開発者／Project運営者／Projectの状況から作業対象へ進む時 | リポジトリ（Repository） | 確認済み／未確認／利用不能 | Project Context→次の仕事→Repository→作業状態 |

この表は入力UCごとの意味保持先である。共有定義へ統合しても、各行の対象・状態・導線を共通語だけへ丸めない。

## 対象・識別・関係

### 分析ObjectからCanonical Objectへの対応

| Source Analysis Object | Canonical Object | 処置 | 判断理由 |
|---|---|---|---|
| UC-000030: プロジェクト | プロジェクト | Same | 同じ論理Projectの識別を保持する |
| UC-000030: 読取り投影 | 読取り投影 | Same | 複数正本を観測時点付きでまとめたRead Modelを保持する |
| UC-000030: 項目 | プロジェクト項目 | Rename | Project内の状態・Topic・Change等を一般化して保持する |
| UC-000030: 網羅範囲 | 対象範囲 | Rename | 投影が含む／含まない範囲を保持する |
| UC-000031: プロジェクト | プロジェクト | Same | 同じ論理Projectの識別を保持する |
| UC-000031: リポジトリ | リポジトリ | Same | 物理的な正本境界として保持する |
| UC-000031: 結合情報 | 結合情報 | Same | ProjectとRepositoryの検証済み関係を保持する |
| UC-000039: プロジェクト | プロジェクト | Same | 同じ論理Projectの識別を保持する |
| UC-000039: 読取り投影 | 読取り投影 | Same | 比較に使う要約をRead Modelとして保持する |
| UC-000039: 網羅範囲 | 対象範囲 | Rename | 投影が含む／含まない範囲を保持する |
| UC-000027: Repository | リポジトリ | Same | Project判断に対応する作業対象Repositoryとして保持する |

`Same`は意味を維持した名称統一、`Rename`は意味を変えないCanonical表示、`Merge`は同一の利用者成果を支える情報の統合、`Split`は一つの分析候補に含まれていた別Identityの分離を表す。正式入力から導けない`New`はここで追加せず、該当IA分析を再開する。

### Identity／Relationの変換

| Source Analysis Object | AnalysisのIdentity／Relation | Canonical Object | CanonicalのIdentity／Relation | 処置と理由 |
|---|---|---|---|---|
| UC-000030: プロジェクト | プロジェクト識別子（Project ID） | プロジェクト | プロジェクト識別子（Project ID） | Same。同じ論理Projectの識別を保持する |
| UC-000030: 読取り投影 | Project ID＋対象範囲＋観測時点で識別する | 読取り投影 | Project ID＋対象範囲＋観測時点で識別し、各情報源（Source）と改訂版（Revision）へ結ぶ | Same。複数正本を観測時点付きでまとめたRead Modelを保持する |
| UC-000030: 項目 | リポジトリと項目固有の識別情報で結ぶ | プロジェクト項目 | リポジトリと項目固有の識別情報で結ぶ | Rename。Project内の状態・Topic・Change等を一般化して保持する |
| UC-000030: 網羅範囲 | 対象、判定時点、情報源で識別し、不明を正常へ丸めない | 対象範囲 | 対象、判定時点、情報源で識別し、情報源（Source）集合と状態を保持する | Rename。投影が含む／含まない範囲を保持する |
| UC-000031: プロジェクト | プロジェクト識別子（Project ID） | プロジェクト | プロジェクト識別子（Project ID） | Same。同じ論理Projectの識別を保持する |
| UC-000031: リポジトリ | リポジトリ識別子（Repository ID） | リポジトリ | リポジトリ識別子（Repository ID） | Same。物理的な正本境界として保持する |
| UC-000031: 結合情報 | 結合識別子（Binding ID） | 結合情報 | 結合識別子（Binding ID） | Same。ProjectとRepositoryの検証済み関係を保持する |
| UC-000039: プロジェクト | プロジェクト識別子（Project ID） | プロジェクト | プロジェクト識別子（Project ID） | Same。同じ論理Projectの識別を保持する |
| UC-000039: 読取り投影 | Project ID＋対象範囲＋観測時点で識別する | 読取り投影 | Project ID＋対象範囲＋観測時点で識別し、各情報源（Source）と改訂版（Revision）へ結ぶ | Same。比較に使う要約をRead Modelとして保持する |
| UC-000039: 網羅範囲 | 対象、判定時点、情報源で識別し、不明を正常へ丸めない | 対象範囲 | 対象、判定時点、情報源で識別し、情報源（Source）集合と状態を保持する | Rename。投影が含む／含まない範囲を保持する |
| UC-000027: Repository | Repository IDと検証済みRoot | リポジトリ | リポジトリ識別子（Repository ID）＋検証済みRoot | Same。Project判断と作業対象を結ぶ |

Object名だけでなく、同じものと別のものを区別するIdentity、およびObject間のRelationがAnalysisからどう変換されたかを明示する。CanonicalなIdentityまたはRelationを利用側で再解釈しない。

| 対象 | 利用者にとっての意味 | 識別・関係 |
|---|---|---|
| プロジェクト（Project） | 論理的な案件・活動 | プロジェクト識別子（Project ID） |
| リポジトリ（Repository） | Projectの一部を所有する正本境界 | リポジトリ識別子（Repository ID） |
| 結合情報（Binding） | Repositoryと検証済みRootの結合 | 結合識別子（Binding ID） |
| プロジェクト項目 | リポジトリが正本として所有する文書その他の項目 | リポジトリと項目固有の識別情報で結ぶ |
| 読取り投影（Projection） | 正本から導出した読取りView | Project ID＋対象範囲＋観測時点で識別し、各情報源（Source）と改訂版（Revision）へ結ぶ |
| 対象範囲（Coverage） | 投影が扱えた範囲 | 対象、判定時点、情報源で識別し、情報源（Source）集合と状態を保持する |

```text
[O: プロジェクト（Project）] --構成される--> [O: リポジトリ（Repository）]
[O: リポジトリ（Repository）] --結合される--> [O: 結合情報（Binding）]
[O: リポジトリ（Repository）] --所有する--> [O: プロジェクト項目]
[O: プロジェクト項目] --投影される--> [O: 読取り投影（Projection）]
[O: 読取り投影（Projection）] --宣言する--> [O: 対象範囲（Coverage）]
```

上表は複数の入力UCを横断して利用する中心対象を示す。入力固有の対象は「利用場面」の対応表にも保持し、中心対象へ統合できない意味を欠落として扱う。

## 状態・可視性・時間的な意味

入力UCで必要とされた状態は次のとおりである。状態実値を採用する場合は、下流工程で対応関係を定義し、この利用者向け区分を上書きしない。

- `UC-000030`: complete／partial／開示制限（restricted）／stale／競合あり（conflicting）／不明（unknown）
- `UC-000031`: 確認済み（verified）／未確認（unverified）／曖昧（ambiguous）／利用不能（unavailable）
- `UC-000039`: complete／partial／開示制限（restricted）／stale／競合あり（conflicting）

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
| UC-000030 | Repository正本を管理する主体がRepositoryとBindingを保ち、プロジェクト運営主体がProject項目を更新し、読取り投影を生成する責任が投影を作る | 論理プロジェクトの結合を確定する主体が論理Projectへの結合を、Repository正本を管理する主体が公開可能範囲を確定する |
| UC-000031 | Repository正本を管理する主体がRepositoryとBindingを保ち、プロジェクト運営主体がProject項目を更新し、読取り投影を生成する責任が投影を作る | 論理プロジェクトの結合を確定する主体が論理Projectへの結合を、Repository正本を管理する主体が公開可能範囲を確定する |
| UC-000039 | Repository正本を管理する主体がRepositoryとBindingを保ち、プロジェクト運営主体がProject項目を更新し、読取り投影を生成する責任が投影を作る | 論理プロジェクトの結合を確定する主体が論理Projectへの結合を、Repository正本を管理する主体が公開可能範囲を確定する |
| UC-000027 | Repository正本を管理する主体が作業対象のIdentityと検証済みRootを保つ | 利用者が作業対象を選び、Repository Ownerが対象範囲を確定する |

責任と判断権限が同じ主体に属する場合も、情報を正確に保つ責任と、意味・状態・次の行動を確定する権限を同一視しない。各利用場面の導線は「利用場面」の対応表を正とし、結果なし、判断待ち、失敗、状態不明の場合も、根拠または安全な戻り先へ接続する。

ここで示す主体は、情報契約上必要な機能責任を表し、特定の人物・組織・Componentへの割当を確定しない。後続工程は、この責任境界を保ったまま実際の主体へ割り当てる。

## 失敗・制約・未確認事項

### 重要な失敗

- `UC-000030`: 欠測や古い値を完全な現在値と誤認する
- `UC-000031`: 同名や近いパスを同じ対象と誤認する
- `UC-000039`: 単一Scoreや欠測した集計で健全性を断定する

### 制約・対象外


具体的な画面、UI部品、API、Schema、保存方式、Process構成は本定義で確定しない。正式な識別子や状態実値を用いる場合は平易な表示と対応付け、利用者が内部構造を知らなくても判断できるようにする。

## 検証意図

| 入力UC | 重要場面 | 避ける失敗 | 品質期待 |
|---|---|---|---|
| UC-000030 | 現在の表示を信じる直前 | 欠測や古い値を完全な現在値と誤認する | 根拠、不完全性、観測時点を同時に示す |
| UC-000031 | 外部作用（Effect）対象を確定する直前 | 同名や近いパスを同じ対象と誤認する | 各識別情報と物理基点フォルダの結合を明示する |
| UC-000039 | 要約から優先判断へ進む直前 | 単一Scoreや欠測した集計で健全性を断定する | 比較値から根拠・古さ・不足へ戻れる |
| UC-000027 | Project上の次の仕事から作業対象へ進む時 | 別RepositoryのTreeや差分を同じ作業として扱う | ProjectとRepositoryを区別して対象を選べる |

各利用場面で、重要な失敗を避けながら品質期待を満たせることを確認する。具体的な試験項目と実行方法はQuality工程で設計する。

### 人間判断・未確認事項・戻り条件

| 入力UC | UXから継承する確認事項 | 判断者 | 現在判定 | 未確認時の影響 |
|---|---|---|---|---|
| UC-000030 | REQ-000029: プロジェクト運営者／PMが「プロジェクトの現在地を根拠と不完全性付きで理解する」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000056: プロジェクト運営者／PMが「複数リポジトリを不完全性付きで一つのプロジェクトとして見る」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | プロジェクト運営者／PMを代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 利用者成果、重要場面、失敗および品質期待を仮説として保持し、定量条件や実現方式を確定しない。 |
| UC-000031 | REQ-000056: プロジェクト運営者／PMが「プロジェクト・リポジトリ・基点フォルダを区別して対象を確認する」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000056: プロジェクト運営者／PMが「複数リポジトリを不完全性付きで一つのプロジェクトとして見る」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000049: プロジェクト運営者／PMが「境界を越えた結果を同じタスクへ受け取る」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | プロジェクト運営者／PMを代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 利用者成果、重要場面、失敗および品質期待を仮説として保持し、定量条件や実現方式を確定しない。 |
| UC-000039 | REQ-000054: 経営・管理層が「複数プロジェクトを根拠付きで比較する」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 経営・管理層を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 利用者成果、重要場面、失敗および品質期待を仮説として保持し、定量条件や実現方式を確定しない。 |
| UC-000027 | 役割別情報量、対象Repository選択および既存Toolとの比較価値 | 開発者、Project運営者／PMおよびQual-Lab | 後続確認が必要 | Screen、Navigationおよび自動選択方式を確定しない |

IA固有の追加人間判断はない。これは入力UCの未確認事項が解消済みという意味ではない。正式入力にないObject、情報境界、所有責任または状態を追加する必要が生じた場合は人間の決定権限者へ戻す。UI／SPEC分析またはQuality Analysis / IAで対象・同一性・関係・状態・可視性・時間的な意味の不足または競合が判明した場合はIAを再開する。

## 後続工程との関係

| 接続先 | 保持する意味 |
|---|---|
| UI（UX＋IAの正式入力） | 情報の優先度、可視性、状態差、まとまり、見つけ方および関係の理解を保持する。 |
| SPEC（UX＋IAの正式入力） | 対象の識別、関係、状態、可視条件、責任および時間的な意味を保持する。 |
| Quality Analysis / IA（伴走） | 「論理Projectを一つに見ながら、情報源、物理Root、不完全性を取り違えず現在地を判断する。」の成立条件、重要な失敗および検証意図を保持する。 |

ArchitectureやSourceへ直接引き渡さない。UI／SPECはUC DefinitionとIA Definitionの双方を正式入力として分析し、「利用場面」の各行を受入単位として扱う。

## 情報源

- [UC-000030のIA分析](../../Analysis/UC-000030/ia_analysis.fixed.md)
- [UC-000031のIA分析](../../Analysis/UC-000031/ia_analysis.fixed.md)
- [UC-000039のIA分析](../../Analysis/UC-000039/ia_analysis.fixed.md)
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
