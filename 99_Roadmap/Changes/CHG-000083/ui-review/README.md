# UI工程の設計案｜何を試してから全体構成を決めるか

**Workbench：D案（trial.27）を正式採用。**　[案比較](../../../../04_UI/02_Visual_Design.html#trials)の下で4案の評価と選定理由を確認する。単体表示 → D → Workで4つの見方を切り替える。実物の下に設計意図・デザインシステム案・変更履歴。[動作確認と限界](review-results.md)。

**業務IDをたどる**　[案比較](../../../../04_UI/02_Visual_Design.html#trials) → Dの単体表示 → Summary・標準（D案内では「サマリー」）を選択 → 公開判断／宿題 → 計画と作業で「184」を検索。[操作手順](../../../../04_UI/02_Visual_Design.html#trials)・[前回の確認範囲（trial.21）](access-review.md)。事前登録と共通ログインは招待必須の正式要件と異なる試作。

[Visual Design](../../../../04_UI/02_Visual_Design.html) で案比較 → Dの単体表示 → Work・標準でExplorerからGraphへ切り替える。Summary・多件を選び「テーマ比較」で6種を照合。案の説明は単体の実物の下に表示する。[比較記録](../../../../04_UI/02_Visual_Design.html#trials)・[移行案](work-migration.md)・[実装契約と確認結果](work-contracts.md)は確認の根拠。

**レビュー候補。** ①操作環境の責務と設計単位、②上流7種類の分析から境界を導く手順、③試行を挟んだ全体設計と台帳への投影を扱う。共通の文書化・監査規則と現行UI台帳の案内を更新。製品の試行と閲覧入口はUI工程に先行移管済み。Workbenchの案選定は、正式UI規則の体系切替や既存IDの変更を含まない。

[規則案と実施フロー](25_UI.md) → [操作環境の定義案](template/04_UI/Definitions/UI-XXXXXX/ui_definition.md) → [台帳案](template/04_UI/01_User_Interface.md)

分析ひな型：[UC](template/04_UI/Analysis/UC-XXXXXX/ui_analysis.md)・[UX](template/04_UI/Analysis/UX-XXXXXX/ui_analysis.md)・[CH](template/04_UI/Analysis/CH-XXXXXX/ui_analysis.md)・[IA](template/04_UI/Analysis/IA-XXXXXX/ui_analysis.md)・[LIF](template/04_UI/Analysis/LIF-XXXXXX/ui_analysis.md)・[REL](template/04_UI/Analysis/REL-XXXXXX/ui_analysis.md)・[MAP](template/04_UI/Analysis/MAP-XXXXXX/ui_analysis.md)

[試行・比較・選定のひな型](template/04_UI/02_Visual_Design.html#trials)では、比較のために固定する条件と、案ごとに変える仮説を分ける。選定は人が行う。

## まず確認するもの

**D・話題から報告の確認へ**　[Visual Design](../../../../04_UI/02_Visual_Design.html#trials) → 単体表示 → D → Meetings → 標準。第13回の「報告 #02」から、確認と完了の違いを試す。[操作順](../../../../04_UI/02_Visual_Design.html#trials)／[上流・実装の差分と移行判断](topic-meeting-gap.md)／[検証記録](review-results.md)。

ここに残すのは正式化前のひな型と、[フォルダ命名](03_Documentation.md)・UI工程の改定案を含むレビュー記録だけ。製品試作はUI工程から開く。

1. [規則案](25_UI.md)と[新旧対応・検証結果](review-results.md)を読み、全体試行と正本の分け方を確認する。
2. [汎用ひな型の試行例](template/04_UI/02_Visual_Design.html)をブラウザで直接開く。「Board」で設計見本へ。採用版がある製品は試行パネルの data-default を外し、採用版を標準入口にする。
3. [Workbenchで目指す体験](../../../../04_UI/Definitions/UI-000021/Trials/workbench-intent.md)と[CHGの実装差・版の比較](workbench-gap.md)を別々に確認する。人間レビューを経て製品の模擬試行に進んだ。

[HTML入口のひな型](template/04_UI/02_Visual_Design.html)・[共通](template/04_UI/Design_System/design_system.html)・[部品](template/04_UI/Design_System/CMP-XXXXXX/component_definition.html)・[パターン](template/04_UI/Design_System/PAT-XXXXXX/pattern_definition.html)・[画面](template/04_UI/Definitions/SCR-XXXXXX/screen_definition.html) は記入用。ひな型だけで実物の表示・比較を試せる。まずBoardで「全体」を選び、分類・密度を切り替える。画面名からDocsを開き、幅と状態を選んで「比較軸 → 全テーマ」へ。Panは移動後に解除する。

## 別製品への適用

1. ひな型の04_UIを一式で複製する。閲覧用の [共通資材](template/04_UI/Assets/Viewer/) は変更しない。見本や配布先の同名資材はこの複製で、独自に保守しない。[表示設定](template/04_UI/Assets/Brand/identity.js)は対象名・対象版・種類を指定し、任意のロゴは同階層に配置する（ファイル名は半角英数字・`_`・`.`・`-` のみ、PNG／JPEG／WebP。不要なら空欄）。資料版は各HTMLの data-version。CRDDの公式画像・名称を他製品に持ち込まない。
2. [テーマ一覧](template/04_UI/Design_System/Themes/options.js)のキーと表示名、[値](template/04_UI/Design_System/Tokens/values.css)、[製品のスタイル](template/04_UI/Design_System/Assets/Styles/appearance.css)を定める。キーは英字始まりの一意な短名、既定は順序によらず `default`（Default）。テーマなしの製品は既定1件にする。
3. 該当する定義フォルダの仮IDを置き換え、説明と main.product の中身を記入する。状態・種類・データは data-state-choices、data-variant-choices、data-data-choices にキーとラベルの空でないJSONオブジェクトを置く。使わない属性は外す。選択結果は同じ要素の data-state、data-variant、data-data、data-theme で利用する。模擬操作は定義側で閲覧用スクリプトの後に読み込み、単体表示時だけ実行する。遷移先に渡す値は許可したキーだけとする。
4. 02の各 article.tile に定義から名称とリンクを投影し、画面は data-ui と data-area も付ける。共通側に画面一覧を置かない。未使用の仮行は除く。現段階ではこの投影は手動。画面がない場合も共通側から製品を読まない。
5. 一式を別の場所に展開して02を直接起動し、定義単体・比較・戻り・初期化を確認する。独立移送には Design_System と Assets（Brandの設定、Viewerとその書体・利用条件） を同階層で渡す。

## 試行を02に表示する

[共通操作](25_UI.md#試行を閲覧する場合)は変更しない。ひな型02の `.trialSources` にUI-ID・名称、画面、データセット、案を登録する。案の `entry` は実物への固定相対参照1件。実物の版は `data-version` 属性で示し、`previews` は画面→開始条件（文字列）を指定し、対象の全データを共通適用する。画面キーなしは「画面無し」。旧形式（画面→データ→開始条件）は移行時の欠落（未試作）・明示的な null（該当なし）も判別する。操作を示すキーや任意のHTML、旧版の入口は登録せず、現行の参照を置換する。案全体の意図と表現はひな型の本文項目に投影する。共通原則と実例への参照は対象単位で共有する。

比較・選定記録は[02のHTML自体を正本](25_UI.md#設計の正本と参照方向)とする。対象のUI-IDに対応する `.trialRecord` の「比較と選定」に評価時の版・条件・観察・人の判断を記入し、各案の `history` には単体表示末尾の変更履歴を新しい順で記す。Boardの更新時に記録を消さず、別のMarkdownには転記しない。

試作側は `mode=preview` と `theme` を受け取り、共通スクリプトで起動を通知する。開始条件は `scene`、製品共通のデータIDは `data` で渡す。ひな型は同一画面で標準と長い名称を比較できる。リポジトリ直下で `node 99_Roadmap/Changes/CHG-000083/ui-review/viewer-contract.test.cjs`（Windows・Edge）を実行し、[検証範囲](review-results.md)を確認する。閲覧にはブラウザ以外不要。

## 操作環境全体の試行

[A 基準](../../../../04_UI/Definitions/UI-000021/Trials/A/index.html)・[B 並列作業](../../../../04_UI/Definitions/UI-000021/Trials/B/index.html)・[C 判断の書架](../../../../04_UI/Definitions/UI-000021/Trials/C/index.html)・[D 計画と作業を統合](../../../../04_UI/Definitions/UI-000021/Trials/D/index.html)で、遅れの発見から根拠の確認、案件への復帰までを比較する。[評価者用の条件・観察・選定記録](../../../../04_UI/02_Visual_Design.html#trials)は初見の操作後に読む。

## 代表場面での読み合わせ

[承認記録](../channel-review/decisions.md#approval)のUX側113件とIA側655件を合わせると、UI分析は768件が対象になる。以下は規則の適用例。製品の[全件分析とベース設計](../../../../04_UI/01_User_Interface.md#environments)と試行案の採用は区別する。

### 局所試行の例：依頼者が宿題の報告を読む

[UC-000037](../../../../02_UX/Definitions/UC-000037/uc_definition.md)の専用操作画面で、同じ利用段階でも組Bは担当者の状況確認、組Cは依頼者の作業状況の照会、組Dは依頼者の確認記録。[REL-020006](../../../../03_IA/Definitions/REL-020006/rel_definition.md)の適用は組C・UX-000111/K008に限られ、作業を読めることが前提。組Cの試行でB・Dまで検証したことにはならない。

- **ベース設計**：依頼者が報告と停止理由を比べる。会議と元の報告に戻れること、閲覧だけで確認済みにならないことを固定する。
- **試行**：同じ依頼者・権限・報告と作業を使い、停止理由を報告の隣に要約する案と、作業側で詳細を確認して戻る案を比べる。判断に要る情報の不足と、戻ったときの探し直しを観察する。どちらも閲覧できない内容を見せない。
- **選定後**：仮に併置を選んだ場合、該当領域・配置・復帰条件はUI定義へ。要約は既存資産を優先する。開示制限や状態表現を独立に検証する必要があれば単独利用でも部品として登録・採用できる。他の利用先での成立は別に確認する。個別画面の確認で問題が出たら、その原因を持つ設計へ戻す。

### 画面を開けないときの確認

[UC-000075](../../../../02_UX/Definitions/UC-000075/uc_definition.md)では、ホスト運用者の稼働確認（組A）を、画面での確認（組B・Cはそれぞれの範囲のサービスと自分の仕事、組Dは利用者資格のあるホスト運用者自身の仕事の実行可否）に統合すると、画面を取得できない場合に運用判断が止まる。利用案内（組E）を、稼働を直接確認する機能ともみなさない。

ここから分かるのは、画面に依存しない入口の必要性まで。単体ツールと運用コマンドの体系を分けるかは、開始前提・実行場所・権限・回復方法を共通の体系で扱えるかで別に判断する。Workbench、単体ツールCLI、導入・運用・保守CLIの3環境は仮説のままとする。

## 正式化前に照合する差分

[旧視覚基準2件の移行対応](visual-migration.md)で、継承する原則・当時の評価・旧契約の参照先と、切替前に残る確認事項を区別する。

| 現行の持ち主 | 改定時の扱い |
|---|---|
| [現行規則](../../../../25_UI.md)・[現行ひな型](../../../../template/04_UI/01_User_Interface.md) | UC・IAだけの分析から7種類へ。現行02の領域、03の操作と状態、04の視覚・アクセシビリティ、Detailsの一覧・個別設計・視覚基準を、環境・個別・共通・試行の各責務へ対応付ける。移行確認前には廃止しない |
| [既存のUI台帳](../../../../04_UI/01_User_Interface.md) | 旧UI-000001は「事前検査と意味レビューへの案内」。Workbenchに転用しない。旧UI・画面・部品・部分への参照は意味単位に照合し、分割・統合先と旧版参照を確かめてから移す |
| 情報モデルと文書モデル、Checker | 工程固有ID、操作と表現の定義、旧詳細設計への参照、分析対象の探索と台帳検査を一緒に変更する。条件が一つ欠けた場合、対象外の根拠がない場合、定義にない対応を投影した場合を契約試験で検出する |
| 試行の収束と移管 | 従来の全体案比較・人の再選定・別場面確認を維持。改善で固有の価値が消えないよう派生元と得失を比較し、選定を事項別に分離。CHGで移管対象・影響・実施状況を追い、採用先から試行資材への依存と候補の混入を検査する |
| 検査の移行 | 旧詳細契約を変更する前に、案記号の再利用・複数派生元、未確定版の除外、採用後の標準入口、記録・履歴への到達性と旧版の混入防止を正負例で確認する。価値の維持と選定の妥当性は人が確認する |
| [UIとSPECの照合](../../../../24_UI_Behavior_Specification.md)・基本設計・品質保証 | 旧05の存廃と引き渡し先は保留。操作・状態・例外の対応と検証義務を新しい参照先へ伝播できることが前提。IAからSPECへの改訂版の移行は承認済みとみなさない |

正式化時は、現行規則の部品・パターン契約、参照実装、識別基準と昇格判定を同時に改定する。単独利用の採用で共通利用の確認を代替しない。CRDDの正本を外部へ移さない。Figma MCPの往復精度、個別・共通設計の詳細書式、見本の詳細仕様、工程移行条件は未確定。
