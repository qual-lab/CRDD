# 全体ドキュメント再設計・移行方針（利用者の提案原文） — 2026-12-15

2026-12-15に利用者がCHG-000083の大方針として示した提案の原文である。状態は提案（Proposed）であり、確定した方針ではない。Discoveryから順に、この観点に沿って見直す。見直しで採否・修正した内容は[変更トレース](../change.md)と各正本へ反映し、本書の原文は書き換えない。

---

## CRDD v0.22 — 全体ドキュメント再設計・移行方針

- Status: **Proposed / Design Agreement**（本書は移行実施前の合意仕様案）
- Scope: CRDD標準、各工程成果物、CHG／Evidence／Roadmap／Release／PROJECT_CONTEXT、Template、Checker、Agent／Skill
- Migration: **単一CHG**で実施。CHG番号は発行時に既存IDとの重複を確認する。
- Baseline: 移行開始時に対象Git Commit／Treeを固定する。現行Repositoryは未変更。

### 0. 結論・目的

CRDDの再設計は単なるファイル削減ではない。**人間が考えた背景・採用理由・重要な判断と、各工程で成立させる意味・QA検証義務を失わず、AIが安定した構造で成果物を作成・更新できるようにする**。

基本方針は次のとおり。

1. **構造はCRDDが規定する。観点は必ず評価する。内容は人間とAIが設計する。**
2. 各情報は一つの正本（Owner）へ帰属させ、索引・ダッシュボード・対応表は原則として参照／生成Viewにする。
3. Analysisに判断の根拠と変換理由、Definitionに現在有効な自己完結した契約を置く。
4. **思考と重要判断は残す。現在地は更新する。作業日誌は増殖させない。**
5. QAは全正式成果物を評価し、必要な検証義務を試験・Evidenceへつなぐ。試験数の維持・増加は目的にしない。
6. 移行は単一CHGの複数Phase／Gateとして進め、旧設計を意味・検証義務の移送前に削除しない。

### 1. Canonical Artifact Structure Contract（最上位の共通規則）

#### 1.1 固定する4要素

**成果物種別ごと**に以下を標準規約で明示し、TemplateとCheckerで拘束する。

| 固定対象 | 必須契約 | AIに禁止すること |
|---|---|---|
| Directory | 所有工程・配置・階層 | 独断の移動・統合・別階層作成 |
| File | 正式ファイル名、必須ファイル、正本責務 | ファイル省略・独自の正式ファイル追加 |
| Section | 必須見出し、順序、内容の配置先 | 別章へねじ込む、削除・統合・順序変更 |
| Evaluation Viewpoint | 評価すべき観点・成立条件・入力と出力 | 検討省略、暗黙のN/A、根拠のない充足判断 |

**全工程を同じ一枚のTemplateにするのではない。** REQ、UX、IA、NAV、SCR、BHV、QAなど**成果物種別ごとのTemplateを固定**し、同種の成果物は必ず同じ構造に従う。Architecture DetailはPackageにかかわらず、同じ固定7ファイル・固定章・固定観点に従う。

#### 1.2 必須観点の判定

- **Defined**: 根拠を伴う内容が記載されている。
- **N/A**: 適用有無を評価し、理由および必要なら責務Ownerを記した非適用。
- **OPEN**: 未評価、情報不足、未決。N/Aや完了に読み替えない。
- **Gap**: 必須情報・Relation・成立条件が不足。

上記は観点の充足判定であり、全成果物に新たな独立Lifecycle Statusを強制するものではない。必須SectionはN/Aの場合でも残す。Checkerは構造、N/A理由、参照解決を検査し、AI／人間レビューは意味的妥当性を確認する。

#### 1.3 標準構造の変更手続き

固定構造を変更する場合は、CHG上で影響と移行を明示し、人間の決定権限に従って採用する。更新対象は **標準規約 → Artifact Structure Matrix → Template → Checker → 既存成果物 → 工程間Relation／QA**。実装・既存ファイルを理由に標準を無断で追認しない。

#### 1.4 Artifact Structure Matrix（Phase 1の必須成果）

各成果物種別について `Artifact Type / Canonical Path / Required Files / Required Sections / Required Viewpoints / Owner / Inputs / Outputs / Relations / N/A Rule / Checker Rule / Migration Rule` を確定する。表自体が第二の仕様にならないよう、**構造契約の索引**とし、詳細な意味は該当する工程標準に保持する。初期案は第3〜9章に示すが、章見出し・ファイル名の完全な確定はPhase 1 Gateで実施する。

### 2. 全工程共通の正本・ID・検証原則

#### 2.1 正本境界

| 種別 | 所有するもの | 所有しないもの |
|---|---|---|
| Analysis | 観測、仮説、比較、Same／New／Merge／Split／N/A、判断理由、変換・Coverage | Definitionの最新版全文、作業日誌 |
| Definition | 現在有効な自己完結した意味、条件、制約、関係、下流への契約 | 詳細な検討経緯、実行結果 |
| 固定番号文書 | 工程全体の俯瞰、索引、共有モデル・Sitemap等の正本として必要な横断情報 | 各Definition全文、履歴ログ |
| Registry／Generated View | 一覧、差分、Coverage、現在の状態の集約 | 意味・判断・検証の第二正本 |
| CHG／Evidence | 変更判断と現在地／固定した検証事実 | 設計Definitionの代替 |

Analysisの詳細な思考は残しつつ、説明のために上流本文を大量複製しない。DefinitionはAnalysisなしで成立条件を理解できる。

#### 2.2 Identity

- Global IDは独立し長期参照される意味に発行し、Document／コードファイル／実行ログに機械的には発行しない。
- `K001`等の汎用Local Keyは、成果物内の**下流で参照・検証する意味ある条項**にだけ付ける。参照時は所有成果物ID／文書スコープを含める。構文はChecker確認後に固定。
- SCR要素 (`SCR-000101.BTN-001`等)、Semantic String (`STR_...`)、QA試験項目 (`<PREFIX>-UT|IT|ST|UAT-###`) は専用IDを使用し、重複する`K001`を強制しない。
- QAのObligationは上流Key参照を原則とし、同一上流条件から独立義務が複数生じる場合だけQuality Analysis側に固有Local Keyを設ける。
- 変更の通常運用ではID／Keyを不用意に再採番しない。大規模Identity再設計では、Mappingと参照検査を条件に明示的な移行を許可する。
- 旧ID・旧定義の全文をLive Treeへ無期限蓄積しない。Git、CHG、固定Evidenceで再識別可能にする。公開互換性は例外として評価する。

#### 2.3 工程間Handoff

- **Gate A**: 上流の重要条件すべてを下流Analysisで処置（採用・継承・統合・非適用・未決）。
- **Gate B**: 下流Analysisで抽出した必要条件が下流Definitionへ実際に反映。
- **Reverse Coverage**: 下流に新設された意味が上流の要求・判断に根拠を持つか。
- Coverageを機械的に照合し、意味の同値性はAI＋人間でレビューする。

### 3. Discovery／UX／IA

#### 3.1 Discovery

- `01_Product_Discovery.md`: EXP／REQの入口、主要原則・現在の索引。
- `02_Product_Candidates.md`: 採用前の製品価値候補。Roadmapとは分ける。
- EXP Analysis: 問題、起点、仮説、代替、採用・非採用理由。
- REQ Definition: 目的、要求、成立条件、制約、Source Relation、下流入力。
- 同じ成果物種別で必須章・観点を固定する。

#### 3.2 UX

- `UX-ID`: 一貫した利用者成果／JourneyのDefinition。
- `TP-ID`: Service Blueprint等のTouchpoint Registry。Workbench、CLI、AI assistant、文書など利用者接点を表し、内部技術プロトコルとは分ける。
- 固定文書: `01_User_Experience.md`入口、Personas、Experience Map、Service Blueprint等の工程全体View。どの文書が正本を所有するか固定。
- UX AnalysisはREQ由来の課題・Outcome・例外・非適用を検討し、UX Definitionへ伝播。

#### 3.3 IA

- `IA-ID`: 独立した概念的情報モデル（Entity、意味、属性、Identity、Relation、Cardinality、State）。
- `NAV-ID`: IA Usage。情報の組立て、探索・局所Navigation、利用文脈・TP差分を表す。Screenと1対1ではない。
- `01_Information_Architecture.md`: 索引・全体原則。
- `02_Information_Structure_and_Navigation.md`: Global Sitemap、Touchpoint別の到達経路・横断Navigation。
- 単一の巨大な図でIA Model／NAV／Sitemapを兼用しない。固定の章と観点を成果物別に設ける。

### 4. UI／SPEC

#### 4.1 UI（Surface、Screen、Part、Component）

- `UI-ID` = Surface。Touchpointと接続し、Surface共通のNavigation、Operation、Feedback、環境制約を所有。
- `SCR-ID` = 実際のLogical Screen。Layout、Element、表示状態、遷移、Interaction、Accessibilityを定義。
- `PRT-ID` = 複雑な独立責務を持つScreen固有領域にだけ発行。SCRから機械的に1対1で発行しない。
- `CMP-ID` = Design Systemの共有Main Component／Component Set。Property／State／Variantは同一CMP内に保持。
- Screen内の重要要素はSCRに所有されるLocal IDで参照。専用のSemantic String Catalogは `STR_...` を管理し、動的IAデータと固定UI文言を区別。
- Design SystemのToken／Variable／Visual Direction、Component表示契約、Screen配置・Overrideの正本を分ける。外部Figma Variableを正本とするPropertyは転記しない。
- UI AnalysisはUX、IA、NAVの異なる入力観点を必ず処置し、TPとGlobal SitemapもCoverage対象にする。
- 全Screenを共通PRTへ機械的分割したり、画面数に合わせてUI Surfaceを増やさない。

#### 4.2 SPEC（Surface／CoreとBHV）

- `Surface SPEC-ID`: UI Surfaceごとに対応する共通振る舞い契約。`UI-ID ⇔ Surface SPEC-ID`。
- `Core SPEC-ID`: Surfaceに依存しない共有・自律のDomain Behavior。UI-ID不要。
- `BHV-ID`: **各GUI SCR-IDと1対1で必須**。初期表示、各操作、入力・Validation、状態遷移、結果、失敗・取消・回復、Context保持を定義。
- 画面表示の所在はSCR、画面固有の処理契約はBHV。Coreの状態機械をBHVで重複定義しない。
- `01_Behavior_Specification.md` はSurface／Core依存を示すOverall System Behavior Mapと索引。旧大規模UI↔SPEC対応表はRelationからの生成Viewとする。
- CLI等SCRを持たないSurfaceの詳細Behavior表現は、Phase 1で専用の標準章・観点を定義する（未決を黙ってBHVへ流用しない）。

### 5. Architecture — 固定Detailと実装前レビュー

#### 5.1 Architecture全体

- `ARCH-ID`: まとまった技術責務・境界。SPECとN:N、Package命名に機械的には依存しない。
- ARCH Definitionは責務分割・所有者・許可依存・共有境界等の**全体間契約**を持つ。
- Architecture DetailsはSubsystem／Package内部の設計契約を持ち、複数ARCHとRelation接続する。
- 固定横断文書は原則 `01_Architecture.md`（System構造）、`02_Data_Flow.md`（主要Cross-ARCH Flow）、`03_Deployment.md`（Process・Trust・配置）の3ファイル案。全体Flow／Internal Sequence／Interface SchemaのOwnerを分離する。

#### 5.2 全Package共通・固定7ファイル

**対象Packageの複雑さにかかわらず、以下7ファイルを必須**とし、各ファイルの必須章・必須評価観点も固定する。AIによる省略、改名、別章への押込み、別ファイルへの統合は禁止。

```text
06_Architecture/Details/<package>/
├── 01_Architecture.md
├── 02_Component.md
├── 03_Interface.md
├── 04_Sequence.md
├── 05_Data_and_State.md
├── 06_Failure_and_Recovery.md
└── 07_Deployment.md
```

| ファイル | 必須評価観点（章・配置をPhase 1で固定） |
|---|---|
| `01_Architecture.md` | Package目的、外部責務、Scope／Non-scope、ARCH/SPEC関係、外部境界、設計原則・制約 |
| `02_Component.md` | **Logical Block Diagram**、Block Responsibility、許可／禁止依存、Block→Folder Mapping、**Expected Folder/File Responsibility Map**、Conformance方法 |
| `03_Interface.md` | 公開Port/API、Block間Interface、入出力Schema、Version、Error／Auth境界、提供者Owner |
| `04_Sequence.md` | 主要Use Flow、Block間Sequence、起動／終了／取消等のLifecycle、異常分岐 |
| `05_Data_and_State.md` | DataのOwner／変換、状態所有・遷移、Persistence、Atomicity／Concurrency、整合性 |
| `06_Failure_and_Recovery.md` | Failure分類、Timeout、Retry禁止条件、取消、Recovery、Cleanup、終了後条件 |
| `07_Deployment.md` | Process／実行環境、Build／Startup／Shutdown、設定、外部依存、権限・配布・観測境界 |

N/Aの場合も必須章を残し、根拠と責務Ownerを明記する。既存`Threat_Model.md`等の固有文書に意味ある内容がある場合は、標準7ファイル中の所有観点へ移し、必要な参照・保証を落とさない。固定7ファイル外へ独自の設計正本を勝手に追加しない。

#### 5.3 Logical → Physical → Actualの順序

1. **Logical Block Design**: 概念Block、責務境界、State Owner、依存、主要Lifecycleを設計。
2. **Physical Mapping**: Block→Folder、構造上重要なFile／Public Port／Composition／Storage／EffectのExpected責務を定義。小さな内部HelperやTestまで全Pathを固定しないが、追加可能範囲・禁止依存は拘束。
3. **Implementation Readiness Review**: 人間が構造・責務・分割妥当性を実装前に判断。
4. **AI Implementation**: Expectedに従って実装。構造変更は無断で正当化しない。
5. **Actual Inspection**: SourceからFolder、File、Import／Export、公開Port、状態所有候補、Testを抽出。
6. **Conformance Review**: Expected vs Actualの差を検出し、設計変更候補か実装修正かを処置。実装現状をExpectedへ自動上書きしない。

Structural Conformance（存在・配置・依存等）はChecker中心、Behavioral Conformance（意味・状態・Failure／Recovery）はQA／Test／EvidenceとAI・人間レビューで評価。構造レビューはリスクベースだが**7ファイル・全観点評価は免除しない**。

### 6. Quality — 全成果物の検証義務を保持

#### 6.1 QAの正式入力

REQ、UX、TP、IA、NAV、Global Sitemap、UI Surface、SCR、PRT、CMP、Visual、STR、Surface／Core SPEC、BHV、ARCH、Architecture Detail／Cross-cuttingを**すべて評価対象**とする。QA Analysisの物理Folderは工程単位（REQ／UX／IA／UI／SPEC／ARCH等）にまとめてもよいが、Coverageは成果物種別・ID・該当章／Local Keyまで追跡。NAV、SCR、BHVの抜けは正式なGap。

#### 6.2 QA正本と固定文書

- QA-IDは独立した品質目標。上流IDごとに無条件増殖させない。
- QA Analysisは必要義務を導出し、Same／New／Merge／N/Aと理由・結び付くQAとLocal Itemを保持。
- QA Definitionは検証目標、試験段階・条件、Local Item、Oracle、Evidence要件、判定・限界の**実行可能な正本**。上流の長文転載はしないが、試験手順は自己完結。
- Local Itemの条件分類、UT／IT／ST／UAT、刺激、観測、**Oracle**、事前・事後条件、Evidence要件、実行形態は劣化させない。
- 固定文書は `01_Quality_Center.md`（現況Projection）、`02_Quality_Strategy.md`（方針）、`03_Reality_Audit.md`（設計対実装）の3ファイル候補。横断統合HistoryはAnalysis／Evidenceへ移管。
- Quality Centerは設計Coverage／試験Coverage／Evidence適用／Release判断を混同せず、主要Blocker・Owner・次のActionを冒頭に提示。

#### 6.3 QA Migration Gate

1. 全正式Artifactの評価・処置（Artifact Coverage）。
2. 上流成立条件から必要な検証義務の抽出（Obligation Coverage）。
3. QA-IDおよびLocal Itemの観測・Oracleとの対応（Test Coverage）。
4. 下流→上流根拠の逆方向確認（Reverse Coverage）。
5. 対象Revision・環境に有効な実行結果（Evidence Coverage）。

**旧191 QA Local Itemは全件処置対象**（継承／統合／分割／削除理由を記録）とし、最終件数を191に固定しない。旧Local Itemだけに依存せず新体系から新たな必要義務も再導出する。部分UT成功を正式QA全体Passへ一般化しない。

### 7. CHG・Evidence・変更ファイル一覧

#### 7.1 一つの再設計CHG

```text
99_Roadmap/Changes/CHG-XXXXXX/
├── change.md
├── plan.md
├── changed_files.md
└── Evidence/
```

- `change.md`: 変更の目的／Scope、**Current Snapshot**、重要な**Decision History**、Impact／Propagation、検証・Releaseへの参照。重要な採否理由を残すが細かな実装日誌は残さない。
- `plan.md`: この大規模変更に適用するPhase／Gate、依存、現行WBSと次の作業。**最新有効計画**へ更新し、置換済み計画を追記し続けない。
- `changed_files.md`: **このCHGへ帰属する全変更Pathの累積索引**。Added／Modified／Renamed／Deleted、旧Path、設計／実装／試験等の区分を持ち、Gitから可能な限り自動生成。複数Commitは同一Pathを集約する。CHG帰属は推測しない。
- `Evidence/`: 固定対象、Revision、環境、入力・刺激、実観測、Oracle、判定、未確認範囲を保全。検証回数ごとにMarkdownを無制限生成しない。

#### 7.2 3つの情報処理

| 分類 | 更新方法 | 残す内容 |
|---|---|---|
| Current Snapshot | **置換更新** | 現在Phase・Gate、成立済み区切り、Blocked／OPEN、Next Action、次のGate |
| Decision History | **重要判断のみ追記** | 採否、理由、非採用の重要案、Active／Supersededの関係 |
| Evidence | **固定時点の事実** | 何を何の版で検証し、何を保証／未保証としたか |

意思決定に使われた確定Evidenceは後の実行結果で破壊的上書きしない。古いEvidenceを現在対象のPassとして自動再利用しない。復元可能な単純Git差分・小テストログ・作業日誌は追加文書を原則不要とする。

### 8. Roadmap／Release／PROJECT_CONTEXT

#### 8.1 Discovery ↔ Roadmap ↔ CHG

- **Discovery**: 解くべき問題、価値、仮説・REQを所有。
- **Roadmap**: Outcome、優先順位、順序、依存、予定Release／Milestoneを所有。EXP／REQへの参照必須、CHGとの関係はN:N。
- **CHG**: 採用済み変更の実施差分、現在地、判断、伝播と検証を所有。
- フィードバックにより問題自体が変わればDiscoveryへ戻す。優先順位／時期が変わればRoadmapを更新。変更方法が変わればCHGを更新。
- Roadmapの完了項目は現在一覧から外し、CHG／Release／Gitに結果を保持する。MilestoneはVersionと別軸で、Releaseとの関連を持てる。

#### 8.2 Release

- `01_Roadmap.md` = 現在と将来の価値・順序・計画。
- `02_Changes.md` = CHGから生成する索引。旧ID対応全文を無期限保持しない。
- `03_Releases.md` = 現在公開Baselineと次Releaseへの入口。
- `Releases/<version>/release.md` = 公開対象、承認、固定版、判断・結果。Git Tag／CHANGELOG／Evidenceとリンク。
- Release範囲の候補・変更完了・品質準備・公開承認は**異なる状態**として扱う。

#### 8.3 PROJECT_CONTEXT

既存の**5つの問いを固定章**として維持する。

1. 今どうなっているか。
2. 何が危ない／止まっているか。
3. 今、人間が決めることは何か。
4. なぜこの状態・判断になったか。
5. 次に何をすべきか。

Project ID／Repository ID／Roleは `.crdd/config/repository-manifest.json` から投影。Roadmap、CHG Snapshot／Decision、Quality Center／Evidenceを根拠に**現在値を再生成**し、履歴を本文へ積み上げない。各章は短い結論＋Owner Relationを基本とする。AIの新提案は保存済みNext Actionと区別。Ownerとの競合・古いRevisionを検知した場合は自動採用せず再投影または停止。

### 9. 標準規約・Template・Checker・Agent／Skill

#### 9.1 改訂すべき標準

- `03_Documentation.md`: Canonical Artifact Structure Contract、正本・ID・Local Key、Analysis／Definition、固定文書・Coverage。
- Discovery〜Architecture・QAの工程規約: 成果物種別別のDirectory／File／Section／Viewpoint、Handoff。
- `12_Change.md`: `change.md`、`plan.md`、`changed_files.md`、DecisionとSnapshot、Evidenceの境界。
- `13_Release.md`・`15_Progress.md`: Roadmap・CHG・Quality・Release・PROJECT_CONTEXTのOwnerと状態投影。
- `16_Quality_Assurance.md`: 新正式入力集合、QA Definition、Coverage、Quality Center。
- `10_Agent.md`・`11_Skill.md`・`14_Workflow.md`: 固定Template遵守、無断省略禁止、Checkpointと永続記録の分離、必要な判断のEscalation。

#### 9.2 Template

全正式成果物種別に対応する**固定Section／Viewpoint Template**を設置。必須章はN/Aでも維持する。テンプレートは標準の実装であり、独立した第二正本ではない。未使用の任意FileをAIが勝手に作ることは禁じるが、**Architecture Detailの7ファイルは必須**。

#### 9.3 Checker

- Identity／Path／File／Section／順序・必須Viewpoint／N/A理由。
- Local Key・専用ID・Relation解決と参照切れ。
- Analysis Input→Definition、SCR⇔BHV、Expected Block→Folder/File、Forbidden Dependency。
- QA Artifact／Obligation／Test／Evidence Coverage。
- CHG Snapshot・Decision・`changed_files.md`とGit差分、生成View整合。
- Legacy／Migrating／Newを移行Profileまたは移行対象一覧で区別。移行中だけの一時状態であり、各成果物に永続追加しない。

Checkerは構造・一意性・Graphを優先して判定。意味の同値性はAIレビュー／人間判断と併用。移行のために全ErrorをWarningへ下げず、New指定後の旧構造許容も禁止。

#### 9.4 AIの実行制約

AIは固定ファイル・章・評価観点を削除／別章へ移動／独自文書へ分離しない。設計案は提案可能だが、採用・権限・Risk受容を自己決定しない。Agent／Skillの細かな実行ログは永続Markdownへ機械的に増やさず、中断時の現在Revision・未完了処理・Next ActionをCheckpointとして保持する。

### 10. 単一CHGのMigration Plan（Phase 0〜7）

| Phase | 実施内容 | 通過Gate |
|---|---|---|
| **0. Preserve Baseline** | 固定Commit／全正式成果物／重要Decision／QA 191項目／既存Relation・Evidence・Template・Checkerを棚卸し | 旧内容と現在状態が再識別できる |
| **1. Canonical Contracts** | 全工程のArtifact Structure Matrix、標準7 Detail、Global／Local ID、Owner、固定章・観点・Handoffを確定 | 規約・Matrix・Template方針間に矛盾がない |
| **2. Tooling & Templates** | TemplateとCheckerの新旧認識・固定構造・移行Profile検査を整備 | 新旧を区別し、構造欠落と非適用を検出できる |
| **3. Discovery → SPEC** | EXP／REQ → UX／TP → IA／NAV → UI／SCR／CMP → Surface／Core SPEC／BHVを意味単位で移行 | Identity／Semantic／Handoffの各Gateを通過 |
| **4. Architecture** | ARCH定義、横断文書、全Package Detail固定7ファイル、Logical→Physical→Actual・重要IF／State／Recoveryを移行 | 実装前レビュー可能、Source Conformance可能 |
| **5. Quality** | 新全成果物から必要義務を再導出し、旧191 Local Itemと統合・比較、QA／Reality Audit／Quality Centerを更新 | 重要な義務・Oracleの欠落がない |
| **6. Operations** | CHG／Evidence／changed_files／Roadmap／Release／PROJECT_CONTEXT、Agent／Skill更新 | 現在地・重要判断・検証事実が一意に追える |
| **7. Closure** | 全参照・旧構造・実装・QA・Template・Checker横断検査と独立レビュー。旧ファイルの削除 | すべてのMigration Gateを通過し、旧構造を撤去可能 |

#### 10.1 Migration Gate

- **G1 Identity Preservation**: 旧→新Identity、Relation、削除理由・互換性を検証。
- **G2 Semantic Preservation**: Intent、採用理由、重要Decision、成立条件、例外が移送済み。
- **G3 Cross-phase Handoff**: Gate A／Gate B／Reverse Coverage成立。
- **G4 Quality Preservation**: 旧191件の処置、全新規義務のQA・Oracle・Evidence参照成立。
- **G5 Operational Closure**: 全正式構造、固定観点、Checker、Template、Agent、PROJECT_CONTEXTの実運用が成立。

Phase Gateの通過は同一CHGの局所成立であり、CHG全体完了／Release承認を意味しない。

#### 10.2 旧構造撤去ルール

- 「ファイルを縮めた」「ID数・QA試験数が一致した」だけではGateを通過しない。
- 旧ファイル内の意味・重要判断・QA義務のOwner移行とリンク検証後に削除。
- 重要な過去観測・Release証拠は固定Evidenceとして保持。Gitだけでは再現できない事実を消さない。
- Templateを機械的に当てはめて既存契約・安全保証を壊さない。
- 移行対象のLegacy許容を明示管理し、新体系へ切替後は解除。
- 大量FailはLegacy差分／移行未了／新仕様違反を区別。隠すためにCheckerを弱めない。

### 11. 受入のための反証シナリオ

以下を少なくとも確認する。

1. AIが必須Sectionを別章へ移した → 構造違反として検出。
2. Packageの`06_Failure_and_Recovery.md`を不要と判断して削除 → Fail。
3. N/Aに評価根拠がない、OPENをN/Aへ読み替えた → Fail。
4. 追加された重要Folderが承認済みBlock／依存規則に反する → Conformance Gap。
5. Source ActualからExpectedを自動更新して差分が消えた → 禁止。
6. SCRに対応BHVがない／SCR操作がBHVに未反映 → QA／Handoff Gap。
7. NAV・TP・Strings・CMP等がQA分析から抜けた → Artifact Coverage Gap。
8. 既存Oracleが移行中に弱化・削除 → QA Preservation Fail。
9. 局所UT PassをQuality Ready／Releaseへ昇格 → Fail。
10. 過去RevisionのEvidenceを現行RevisionのPassに流用 → Fail。
11. 完了済みの途中経過がCHG／PROJECT_CONTEXTに増殖 → 運用適合不良。
12. Roadmapの項目にDiscovery根拠がなく、CHGとの対応も不明 → Traceability Gap。
13. CHG単位の変更ファイル集合が未帰属・欠落・不明なまま完了 → Closure阻害。
14. Legacy Profileを利用して新移行済み成果物の構造違反を見逃す → Fail。

### 12. 未確定事項と実装前の確認

1. 全工程・全成果物種別の**正式なファイル名／必須章／必須評価観点の完全なMatrix**（Phase 1で確定）。
2. 汎用Local Keyの参照構文、Analysisファイルの名前空間、QA Obligation Keyの多義務対応（Checkerモデルと整合）。
3. CLI等の非GUI Surfaceの詳細Behaviorの必須構造。
4. 固定Architecture Detailへの既存Threat Model等の意味移送と、監査・規制による独立保全義務。
5. 移行中のLegacy／Migrating／NewのProfile選択と解除方法、既存Ruleの差分。
6. Release・外部参照から旧CHG／旧IDへ到達するための必要最小限の互換性。
7. `changed_files.md`を複数CHG混在Commitから正しく帰属させる手段。
8. CheckerのMeaning Coverage支援と、人間が最終判断する範囲。

**未確定事項はAIが独断で補完せず、該当PhaseのGateで明示処置する。**

---

### 最終原則

> **構造は標準化する。観点は保証する。内容は考える。**
>
> **思考と判断は残す。現在地は更新する。作業経過は必要以上に蓄積しない。**
>
> **設計意図からLogical Block、物理配置、実装、QA、Evidenceまで追跡可能にし、人間が判断できる形で提示する。**
