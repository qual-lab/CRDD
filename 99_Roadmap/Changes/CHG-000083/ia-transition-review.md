# 情報設計（IA）の工程移行レビューと監査｜CHG-000083

[変更記録](change.md) › [番号と責務の移行](ia-cutover.md) › [台帳](../../../03_IA/01_Information_Architecture.md)

**独立レビュー・両監査合格後、Qual-Labが634定義の採用と媒体別の条件、通常移行を承認。** [決定記録](change.md#ia-ui-spec-approval)の範囲はUIへ634件、SPECへ630件。以下の候補・判断待ちはレビュー時点の状態であり、下流の検証実績やリリースを承認したものではない。

## 対象と変更経路

- 基準：codex/feature/v0.22、19fdfad1e888c37d2d63bdb3c83c8f59e9660e72 の未コミット変更を含む作業ツリー。再採番の指示はこの作業範囲に限る。
- 変更分類：複数工程・規則・検査に影響する番号再編。着手前に旧定義の意味、利用先、検査の互換、移行判断を分けて確認した。現在の[IA規則](../../../23_IA.md)とひな型・検査を合わせた。製品の振る舞い・準拠基準・準拠表明・リリースを変更しないため、準拠表明の監査とリリース監査は対象外。
- 再編時の対象改訂版：`c2c7e07c88c8ad0904886627917487583de447cd18edeae5fe56be3a9b86a9fe`（1,796ファイル）。次の条件で抽出した相対パスの昇順に、パス文字列（UTF-8、区切りは /）とファイル内容のバイト列を順に連結したSHA-256。改行の変更でも値は変わる。
- Gitの管理下および除外されていない未追跡の実在ファイルから、ルートの数字2桁で始まる工程・規則MD、PROJECT_CONTEXT、01_Discovery〜07_Quality、template、40_Developのchecker・document-model、変更記録57・63・65〜68・70・73・80・81・83を抽出。ux-review.md と本記録は除く。
- 移行の再判定対象：`175f06c4b3613b77de7b83bfff0b1629f657f86cf43d3d564e4c8927959e1345`（同じ抽出条件、1,796ファイル）。人の採用・移行判断前の版。判断を記録するときは、この版と決定後の変更を区別する。

## 何を見直したか

| 観点 | 結果 |
|---|---|
| 入力と分析 | UC別73件・UX別23件。165段階、段階とUCの対応233組を照合。独立の成果がない段階にUCを強制しない |
| 何を識別するか | [情報型](../../../03_IA/02_Information_Model.md)は成果物144、規則259、業務・実行159。各定義への入口と採否は台帳、意味・項目・制約は個別定義 |
| 状態と利用目的 | [状態定義](../../../03_IA/03_Information_Lifecycle.md)26件、[利用時の関連性](../../../03_IA/04_Information_Relationships.md)42件。宿題の完了、作業の終了、報告に対する依頼者の確認を別々に扱う |
| 俯瞰と引き渡し | [情報マップ](../../../03_IA/05_Information_Map.md)4件をUIでの配置・移動の検討材料とする。SPECでは図の線だけを取得・開示の許可や成立条件にしない |
| 例外と失敗 | 同じ設計番号で異なる改訂、再試行後に遅れて届いた前回の結果、媒体で省略された主張と訂正前の反応を区別する。これは設計上の区別であり動作保証ではない |

## 独立レビュー・監査の結果

各回とも独立工程レビュー・文書監査・変更影響監査を同一の版に対して実行。是正前に3者の結果を統合し、修正方針を再提示してから変更した。

| 対象版（先頭8桁） | 結果と処置 |
|---|---|
| 713e90e2 | 3件とも要是正。4系列の採否と受信先を[個別定義の台帳項目](../../../03_IA/Definitions/IA-000079/ia_definition.md)に統一。旧番号の誤接続、台帳の非表示行を拾う検査を是正。旧20型の分析は履歴に分け、現行の検証義務を新たに抽出 |
| 956e2a9e | 工程レビュー・変更影響監査は範囲内で合格。文書監査で旧分析の誤接続を検出。初回の探索から漏れた履歴ファイルを対象に加え、過去の判断を変更せず参照だけ修正 |
| c2c7e07c | 工程レビュー・文書監査（51）・変更影響監査（53）とも再編の対象範囲で合格。旧分析32件の41リンクは履歴からの逆参照と一致し、現行への混入0件 |
| 10574f46 | 要是正。旧集計と現行11品質定義を区別。採用だけでは移行できない例、管理一覧の閲覧時に本人の明示確認を欠く例と閲覧後の権限失効を追加。媒体別の適用範囲・代替操作の判断時点を工程移行時に修正 |
| 175f06c4 | 独立工程移行レビュー（専門品質を含む）・文書監査（51）・変更影響監査（53）はIAの引き渡し範囲で合格。4点とも是正済み。追加の要是正事項なし |

[検討時の条件対応](ia-condition-mapping.md)では統合先の表示が仮番号、リンク先が現行定義。125件は[再編対応表](ia-cutover.md)に一致。履歴を見る際は表示番号だけで検索しない。次回の案内更新時に担当者が注記を確認する。

## 再編時の検査結果と限界（c2c7e07c）

- 現行UX・IAの892文書で相対参照10,408件。履歴を含む944文書では10,586件を確認し、対象ファイル・検査対象の明示IDアンカーの不一致0件。文意の一致は別途レビューした。外部リンク先の稼働確認は含めない。
- 台帳・一覧・個別定義の照合：現行639文書とひな型9文書で指摘0件。Mermaidの状態遷移図41点・情報マップ4点はローカルで描画。全体表示では特にマップ2・4の文字が小さく、部分の読解には拡大が必要。利用者の理解や負担軽減の実証ではない。
- checkerとdocument-modelの各パッケージで `npm.cmd run check` 成功。checkerで `node --test --test-name-pattern="IA登録|Host Process: IA|工程基本図|Quality分析|Quality Analysis" tests/integration/crdd-check.contract.test.ts` は対象20件合格。全パッケージの回帰試験ではない。
- 全体の文書検査 `node 40_Develop/checker/bin/checker.ts --json --summary` は終了値1。当初23件からIAの4件と変更記録の参照書式8件を解消。旧版の試験結果と照合していた3種類の不一致が顕在化し、計14件。旧分析の参照修正前後で14件の内容は同一。

| 指摘 | 対象 | 比較 |
|---|---|---|
| `architecture-definition-contract-invalid` | 06_Architecture/Definitions/ARCH-000002/architecture_definition.md | 当初から検出 |
| `quality-canonical-mapping-coverage-mismatch` | 07_Quality/04_Quality_Integration.md | 当初から検出 |
| `quality-canonical-source-goal-duplicate` | 07_Quality/04_Quality_Integration.md | 当初から検出 |
| `quality-definition-source-relation-duplicate` | 07_Quality/Definitions | 当初から検出 |
| `quality-definition-source-test-level-closure-mismatch` | 07_Quality/04_Quality_Integration.md | 今回顕在化 |
| `quality-obligation-key-closure-mismatch` | 07_Quality/04_Quality_Integration.md | 当初から検出 |
| `quality-source-condition-closure-mismatch` | 07_Quality/04_Quality_Integration.md | 今回顕在化 |
| `quality-source-local-relation-closure-mismatch` | 07_Quality/04_Quality_Integration.md | 今回顕在化 |
| `quality-source-relation-duplicate` | 07_Quality/04_Quality_Integration.md | 当初から検出 |
| `quality-source-test-level-decomposition-mismatch` | 07_Quality/04_Quality_Integration.md | 当初から検出 |
| `spec-root-coverage-count-mismatch` | 05_SPEC/01_Behavior_Specification.md | 当初から検出 |
| `spec-ux-analysis-coverage-mismatch` | 05_SPEC/01_Behavior_Specification.md | 当初から検出 |
| `ui-spec-detail-downstream-coverage-invalid` | 06_Architecture/08_UI_SPEC_Detail_Traceability.md | 当初から検出 |
| `ui-ux-analysis-coverage-mismatch` | 04_UI/01_User_Interface.md | 当初から検出 |

## IAからの引き渡しの再判定（175f06c4）

[工程移行条件](../../../23_IA.md#phase-gate-criteria)のうち、IAが用意する設計と検証方法は両工程への引き渡しを推奨できる。レビュー時は人の判断待ち。その後の承認範囲は冒頭を参照。例外承認、実測、製品全体の合格を含まない。

- 現行UX・IAの892文書で相対参照10,416件。対象ファイルと検査対象の明示IDアンカーの不一致0件。台帳等の照合は現行639文書・ひな型9文書とも指摘0件。96分析、165段階・233組を再確認。
- [品質分析](../../../07_Quality/Analysis/IA/quality_analysis.md)と情報型の集合差・重複0件。31区分、各型に成功条件と反例を設け、[検証設計](../../../07_Quality/03_Verification_Design.md#ia-verification)に接続。受入のみ76型、結合も267型、総合も219型。型の数であり、試験の実施数ではない。
- 現行11品質定義の旧IA参照26行は履歴のまま。全体検査は終了値1、再編時と同じ14件。下記は受信後の再設計・品質統合で確認する事項であり、IA設計の是正漏れと区別する。

| 担当・再確認の時点 | 未完了の内容と扱い |
|---|---|
| 品質担当・品質統合時 | [IAの品質分析](../../../07_Quality/Analysis/IA/quality_analysis.md)の562型について検証方法を具体化。既存の検証項目への接続は全件OPEN。9件の品質指摘は、旧定義との試験段階・条件・項目の差のほか、従来からの重複やREQ-000045の段階不一致も含む。関連する定義と統合表を同じ版で突合し、再検査する |
| UX・IA・品質担当・利用確認時 | [UC-000036](../../../03_IA/Analysis/UC-000036/ia_analysis.md)なら「報告がある」と「依頼者が確認した」を見分けられるか。73件は実利用で確認し、必要な情報が足りなければIA、提示や判定の問題ならUI・SPECへ戻す |
| UI・SPEC担当・移行承認後の分析時 | 両工程の旧成果別分析は各32件。現在の73件を同番号で読み替えず、成立条件と参照先を比較して再分析する。UIでは4マップも照合する。UI・SPECの3件を再検査する |
| 基本設計担当・UIとSPECの対応確認後 | ARCH-000002の契約とUI・SPEC詳細の追跡を再確認し、品質担当と2件を再検査する。IAから実装へ直接渡さない |

### レビュー時の提案（3点とも承認済み）

1. 情報型562件・状態定義26件・関連性42件・情報マップ4件を、この版の内容で採用する。
2. [媒体別の範囲と代替操作](../../../03_IA/01_Information_Architecture.md#次工程で確認すること)を移行条件として確定する。Workbenchは主要操作・確認・取消・復帰をWCAG 2.2 AAの設計対象にする。CLIでは文字と読上げ順、MCP・HTTP APIでは構造化した結果と拒否理由で同じ意味を伝える。未決の範囲は移行しない。
3. 上記を満たした範囲をUI・SPECへそれぞれ正式入力として渡す。UIには情報マップ4件も渡し、SPECでは図を権限や操作の仕様と読み替えない。後続の検証項目の確定、実測、基本設計や実装への移行は含まない。

## 承認反映後の確認

承認を記録した版 `1c1e9281b2090ecfeb0bfee7d34def5ac53da404b3fb0f9acd58fb765a869df7` で、独立工程レビュー・文書監査（51）・変更影響監査（53）は承認反映範囲で合格。上記の抽出条件に README.md、99_Roadmap/01_Roadmap.md、同じ変更の ux-review.md を加えた1,799ファイル。本記録は除外した。

- 634件すべて採用。台帳の重複・移行先の不一致は0件。UIへ634件、SPECへ630件。マップ4件はUIのみ。媒体別の設計基準を受信先から参照でき、実測済みとはしていない。
- 全体検査は終了値1。承認前の14件に、UIとSPECで各1件（`ui-ia-analysis-coverage-mismatch`・`spec-ia-analysis-coverage-mismatch`）が追加された。旧版の分析では新しい正式入力を満たさないため。両工程の担当が再分析し、共通の達成条件と対応する情報を照合して再検査する。品質9件、UI・SPEC 5件、基本設計2件の計16件で、全体の合格やリリースの判断ではない。
