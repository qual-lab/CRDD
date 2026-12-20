# UX工程のQuality分析

最終更新日: 2026-12-20

成果物種別: Quality分析（UX観点）
分析Origin: `UX`
状態: Canonical
維持責任者: Qual-Lab

## 1. 目的

UX工程が定義した成立条件を全件処置し、成功の意味、失敗またはRisk、検証義務および統合候補を、後から推測せずQuality Integrationへ渡す。

### 現行のUC定義から導いた検証設計案

[体験マップ](../../../02_UX/03_Journey_Map.md)から利用の流れ（Journey）の個別定義をたどり、[利用者像](../../../02_UX/02_Personas.md)、流れのID（UX-ID）、段階（K番号）、そこで参照するUC-IDの組ごとに確かめる。
利用場面ごとに、その契機と前提だけで指定された段階から直接始められるか、分岐や中断後の復帰を経ても該当する終了条件を見分けられるかを確かめる。
同じ段階から始める別の場面や、前の段階から進んだ場合にしか得られない情報を前提にしていないかを比べる。
UC-IDを参照しない段階も、前後のつながりや回復を確かめる対象に含める。流れや段階を独立した利用者成果として数えない。
以下は各定義の「検証意図」と「下流への引き渡し」を基に、成功例だけでは見落とす差を示したものである。
場面に固有の分岐と共通の品質条件も対象とし、同じ定義でも立場や権限、利用手段で判断が変わる場合は分けて評価する。

<a id="ux-follow-up"></a>

UX担当は各定義の成立条件・反例と未確認事項を照らし、現在の選択に必要な根拠の不足はUX分析に戻す。
後でしか測れない効果は次のように追跡する。

- 品質担当は、対象の場面を再現できる最初の試作・実装で、下表のUC定義ごとに該当する確認を行う
  - 実際の利用環境や継続した運用が必要な効果は、その条件がそろった時点で別に評価する
  - 観測できない間は未評価とし、試作の結果だけで実利用の効果を保証しない
- 各定義の判断者とUX担当は、対象版、場面、成功例と反例、観測結果から条件を満たしたか判断する
  - 不成立ならUX分析へ戻し、要求の範囲や制約に関わる場合はDiscoveryに戻す
  - 品質担当は判断と根拠を検証結果に結び、影響先の再確認が済むまで未解決として追う

- UXの専門確認：作成時の想定を説明せず、利用者が接点で受け取れる材料だけから、成功時と下表の条件で次に選べる行動を再現し、誤認を招く箇所と不足する根拠を特定する
- 利用者受入試験（UAT）：対象の立場の人に同じ場面を提示し、選んだ行動と理由、迷い・やり直し・負担を記録して期待と比べる、改善や負担の比較では従来の方法でも同じ仕事を行う
- システム試験（ST）：送信・取消・記録・権限・回復が関わる場合は、提示した結果と実際の作用や残存状態を突き合わせる、利用者の理解だけから内部の成功を推定しない
- 判定：対象版と場面、利用者の立場、観測結果と根拠を結び、下表の判断ができない例は不成立、観測していない条件は未評価として区別する

統合候補は既存の目標を優先し、範囲が合わない場合は新規候補の意味だけを示す。
段階・種別は今回の体験条件に必要な確認の案であり、既存項目の段階を変更しない。
UCは全73件が採用済み。検証案は未評価。既存対応は旧版の調査先であり、試験結果を新版へ継承しない。

| UC定義 | 比べる場面・反証の条件 | 利用者の判断・結果として確かめること | 統合候補 | 段階・種別の候補 | 処置状態 |
|---|---|---|---|---|---|
| [UC-000001](../../../02_UX/Definitions/UC-000001/uc_definition.md) | 初回の仕事に導入例が当てはまらない | 利用条件へ戻り、適用できる範囲と次に調べることを選べる | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md) | 古い案内と現行の規則で説明が異なる | 適用する版を特定し、AI向けの補足で上書きしない | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000003](../../../02_UX/Definitions/UC-000003/uc_definition.md) | 初めて規則を読む人に短い説明だけを渡す | 専門語を理解し、照合に使う名前、例外と判断者を再現できる | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現） | 既存対応あり・改定差OPEN |
| [UC-000004](../../../02_UX/Definitions/UC-000004/uc_definition.md) | 解決策だけ示され、実際の困りごとが不明 | 根拠を確かめるまで機能案を課題として採用しない | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000005](../../../02_UX/Definitions/UC-000005/uc_definition.md) | 仕様を満たしたが、困る場面を試していない | 作成済みと解決未確認を別々に答えられる | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000006](../../../02_UX/Definitions/UC-000006/uc_definition.md) | 将来像と実施を承認した仕事を並べる | 構想から着手許可や公開決定を推測しない | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000007](../../../02_UX/Definitions/UC-000007/uc_definition.md) | 便利だが人が拒否できない案を現状と比べる | 負担の軽減だけで選ばず、判断が人に残る案を説明できる | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000008](../../../02_UX/Definitions/UC-000008/uc_definition.md) | 情報の置き方を替えて過去の決定を調べる | 当時の根拠と最新の見通しを取り違えない | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000009](../../../02_UX/Definitions/UC-000009/uc_definition.md) | 依頼後に無応答となり取消を求める | 未実行や取消済みと決めず、未決の条件を確かめる | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続 |
| [UC-000010](../../../02_UX/Definitions/UC-000010/uc_definition.md) | 操作条件が違う見本を並べる | 同じ条件にそろえるか、比較できない範囲を除いて選ぶ | 新規候補：媒体別の体験評価 | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000011](../../../02_UX/Definitions/UC-000011/uc_definition.md) | 新設案に対し既存の範囲で同じ目的を満たせる案を示す | 有力な代替を試し、推奨を覆す条件と専門的な不足を説明できる | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000012](../../../02_UX/Definitions/UC-000012/uc_definition.md) | 静止した見本は同じでも操作後だけ違う | 選択した版と実装版を照合し、未確認の状態を合格にしない | 新規候補：媒体別の体験評価 | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md) | 下流の指摘に担当だけが付いた | 上流の判断と再確認が済むまで解消としない | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md) | 工程概要が古く詳細の一部が未記入 | 現行の判断、根拠不足、理由のある非該当を区別できる | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000015](../../../02_UX/Definitions/UC-000015/uc_definition.md) | 別の版の合格と未評価の必須観点を混ぜる | 当該版の移行を保留し、不足を示せる | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000016](../../../02_UX/Definitions/UC-000016/uc_definition.md) | 作成者の結論を伏せ、例外の前提を変える | 元の資料から不足を導き、再評価が要る例外と専門外の観点を示す | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md) | 複数の監査結果がそろう前後に対象版を変える | 別の版の合格を引き継がず、同じ版で影響先まで確認する | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 既存対応あり・改定差OPEN |
| [UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md) | 引き継ぎに必要な図と判断根拠を一つずつ抜く | 要約から推測せず、不足と確認先を指摘できる | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現） | 既存対応あり・改定差OPEN |
| [UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md) | 軽微に見える修正に権限の変更が含まれる | 影響を見て確認範囲を広げ、省略の根拠も残す | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000020](../../../02_UX/Definitions/UC-000020/uc_definition.md) | 同じ不備を再確認し、一部の検査を実行できなくする | 同条件で指摘を再現し、代替確認・未確認・人の判断を区別する | [QA-000001](../../Definitions/QA-000001/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000021](../../../02_UX/Definitions/UC-000021/uc_definition.md) | 正常系だけの多数の成功例を見る | 取消・回収・回復を試していない境界を挙げられる | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 既存対応あり・改定差OPEN |
| [UC-000022](../../../02_UX/Definitions/UC-000022/uc_definition.md) | 判定基準の試験だけ通り、実製品は別の版 | 未評価の利用側と影響を示し、製品合格を断定しない | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md) | 一つの変更が複数工程に及ぶ | 元の記録から全影響先と現在の評価へ戻れ、写しを別の判断としない | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 既存対応あり・改定差OPEN |
| [UC-000024](../../../02_UX/Definitions/UC-000024/uc_definition.md) | 後回しの仕事に着手したが元の文書に反映されない | 候補・着手・反映済みを分け、追跡先に戻れる | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続 |
| [UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md) | 以前見送った案が再び出る | 当時の理由と現在変わった条件を比べて再検討できる | [QA-000004](../../Definitions/QA-000004/quality_definition.md) | UAT（判断の再現） | 既存対応あり・改定差OPEN |
| [UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md) | 共有設定がなく履歴も見られない | 影響のない手元の仕事を同じリポジトリで続けられる | [QA-000001](../../Definitions/QA-000001/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000027](../../../02_UX/Definitions/UC-000027/uc_definition.md) | 同名の枝で一部の差分を取り込む | 手元で確定した変更と残る差分を識別し、共有済みと扱わない | [QA-000007](../../Definitions/QA-000007/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md) | 同じ権限と状態で手段を替える、一つだけ一覧しか使えない、反映の有無が不明になる | 会議記録・論点の各5操作が画面・MCP・HTTP APIで可能で、依頼・拒否・取消・一部成功の意味と反映先が一致する、内部通知に頼らず結果を判断し、不明ならやり直さない。結果が明瞭でも無関係な管理通知を一律に返せば不成立とし、必要な障害・影響・回復情報や別途の診断と区別する | [QA-000009](../../Definitions/QA-000009/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 一部接続・残りOPEN |
| [UC-000029](../../../02_UX/Definitions/UC-000029/uc_definition.md) | 手元で確定後、送信の応答が途絶える | 送信先の版を確認し、未確認なら成功とせず重ねて送らない | [QA-000007](../../Definitions/QA-000007/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000030](../../../02_UX/Definitions/UC-000030/uc_definition.md) | 古い共有分析を訂正し会議後の宿題も変わる | 直接閲覧とAIへの質問で同じ範囲・時点の根拠と把握の限界をたどり、当時と現在を区別し、未訂正を確認済み・合意済みとしない | [QA-000004](../../Definitions/QA-000004/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md) | 同名の対象や複数の基点が見つかる | 発見順を替えても対象と版を取り違えず、不明なら操作しない | [QA-000007](../../Definitions/QA-000007/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000032](../../../02_UX/Definitions/UC-000032/uc_definition.md) | 版の期日だけを変更する | 作業個別の期日と元の日付を保ち、未決と期限なしを分ける | [QA-000004](../../Definitions/QA-000004/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000033](../../../02_UX/Definitions/UC-000033/uc_definition.md) | 期限なし、期限超過、判断材料不足を並べる | 危うさなしと未評価を分け、期限のために確認を省かない | [QA-000004](../../Definitions/QA-000004/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md) | 会議の提案が決定候補に紛れる | 候補を修正・拒否でき、直接整理する場合より確認負担が増えていないかを比べる | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000035](../../../02_UX/Definitions/UC-000035/uc_definition.md) | 決定を訂正して別の論点を更新する | 元の会議と訂正理由を残し、別の論点の履歴を書き換えない | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000036](../../../02_UX/Definitions/UC-000036/uc_definition.md) | 閲覧できる会議で同名の宿題を照会する | 当時の決定と現在の報告を区別し、報告だけで確認済みにしない | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000037](../../../02_UX/Definitions/UC-000037/uc_definition.md) | 報告後に依頼者の返事がない | 宿題の引受と進捗を元の会議に結び、依頼者の確認と区別する | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000038](../../../02_UX/Definitions/UC-000038/uc_definition.md) | 誤登録の削除が途中で止まる | 個別の明示確認前に削除せず、操作後も他の会議や履歴を保ち未反映を特定する | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000039](../../../02_UX/Definitions/UC-000039/uc_definition.md) | 閲覧制限と測定条件の違いが重なる | 非開示情報を漏らさず比較の限界を示し、点数で人を評価しない | [QA-000004](../../Definitions/QA-000004/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000040](../../../02_UX/Definitions/UC-000040/uc_definition.md) | 依頼後に送信先や編集範囲が変わる | 元の許可を広げず、新たな許可と人の採否を待つ | [QA-000003](../../Definitions/QA-000003/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000041](../../../02_UX/Definitions/UC-000041/uc_definition.md) | 承認した作業の途中に範囲外の案が出る | 範囲内は続け、越える部分だけを人に戻す | [QA-000003](../../Definitions/QA-000003/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続 |
| [UC-000042](../../../02_UX/Definitions/UC-000042/uc_definition.md) | 既に決めたことと別々に保留できる二つの判断を渡す | 決定済みを聞き直さず、影響と権限ごとに選べる | [QA-000013](../../Definitions/QA-000013/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000043](../../../02_UX/Definitions/UC-000043/uc_definition.md) | 全タスクが終わったが受入条件を一つ満たさない | 件数にかかわらず節目を未達と判断できる | [QA-000003](../../Definitions/QA-000003/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md) | チャットで相談した後、照会・取消だけに別画面を求められる、送信候補に秘密が混ざる、別の仕事の結果が戻る | 転記や別画面なしで許可された読み書きと開始・照会・取消ができ、必要分だけを送り、元の依頼と照合できない結果を採用しない | [QA-000009](../../Definitions/QA-000009/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000045](../../../02_UX/Definitions/UC-000045/uc_definition.md) | 途中でレビュー役だけが使えなくなる | 指摘と未了の段に戻れ、黙った交代・手送り・確認省略を強いられない | [QA-000003](../../Definitions/QA-000003/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続 |
| [UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md) | 途中経過だけが古いまま残る | 判断待ちと観測不能を区別し、全体完了にしない | [QA-000003](../../Definitions/QA-000003/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000047](../../../02_UX/Definitions/UC-000047/uc_definition.md) | 一部しか確認していない仕事の完了報告を読む | できた範囲、未確認、移行の可否を区別し、残りを特定できる | [QA-000002](../../Definitions/QA-000002/quality_definition.md) | UAT（判断の再現） | 未接続 |
| [UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md) | 実行したか分からない状態から回復する | 元の結果を確かめ、実行と作用を重ねない | [QA-000003](../../Definitions/QA-000003/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md) | チャットで依頼後に切断し、再接続までに権限が変わる | 元の相談から同じ依頼を特定し、現在の権限で確認できる範囲だけを示し、再発行しない | [QA-000003](../../Definitions/QA-000003/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md) | 読み取りだけ許可し、別の対象の権限を確認不能にする | 操作ごとの可否を区別し、非開示対象の存在・名前・件数を漏らさない | [QA-000007](../../Definitions/QA-000007/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 一部接続・残りOPEN |
| [UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md) | 初回設定が途中で止まる | 未設定と確認できる場合だけ権限者が明示的に開始し、不明時は元の処置を調べる | [QA-000007](../../Definitions/QA-000007/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000052](../../../02_UX/Definitions/UC-000052/uc_definition.md) | 管理中に権限が変わる | 受付方法にかかわらず本人の明示確認と現在の権限を照合し、範囲外を変更しない | [QA-000007](../../Definitions/QA-000007/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000053](../../../02_UX/Definitions/UC-000053/uc_definition.md) | 既存管理者が再びログインできなくなる | 同じ管理者とデータを保ち、旧接続の失効を確認し、初期化で代替しない | [QA-000007](../../Definitions/QA-000007/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000054](../../../02_UX/Definitions/UC-000054/uc_definition.md) | 招待を別人が開く、または再利用する | 招待された本人だけが許可された範囲で始められ、別人へ情報が漏れない | [QA-000007](../../Definitions/QA-000007/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000055](../../../02_UX/Definitions/UC-000055/uc_definition.md) | 取り込んだ版から起動する際に別の配布物を探す必要がある、環境不一致や未登録の能力がある | 対応するツールを探し直さずに起動でき、不一致・欠落・改変・未登録を見分けて止まれる | [QA-000001](../../Definitions/QA-000001/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md) | 候補の単体試験だけ通る | 影響する利用先での結果と差を照合し、不足すれば有効にしない | [QA-000001](../../Definitions/QA-000001/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000057](../../../02_UX/Definitions/UC-000057/uc_definition.md) | 選定後に使えるモデルが変わる | 変更前との違いを確認でき、利用不明のまま別のモデルを使わない | [QA-000006](../../Definitions/QA-000006/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md) | 更新が一部だけ反映され旧版に戻す | 戻した版と利用先の動作を照合できなければ復旧済みとしない | [QA-000001](../../Definitions/QA-000001/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md) | 認証・起動・取消・結果取得・回復を一段ずつ止め、取消と結果の両方が不明な例も比べる | 止まった段階と不明な点を説明し、影響のない仕事だけ続け、結果不明の仕事を重ねて実行しない | [QA-000006](../../Definitions/QA-000006/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md) | 取消後に別の仕事と似た資源が残る | 同じ仕事の対象だけ回収を確かめ、要求を出しただけで成功にしない | [QA-000003](../../Definitions/QA-000003/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000061](../../../02_UX/Definitions/UC-000061/uc_definition.md) | 古い記録に回復中や由来不明のものが混ざる | 必要な記録と対象外を保全し、経過日数だけで消さない | [QA-000008](../../Definitions/QA-000008/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000062](../../../02_UX/Definitions/UC-000062/uc_definition.md) | 記録の並行処理と再送で結果が不明になる | 元の実行を重複なく確認し、未計測と未記録を区別する、集計後の分析は対話するAIが担う | [QA-000012](../../Definitions/QA-000012/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000063](../../../02_UX/Definitions/UC-000063/uc_definition.md) | 同じ実行を別のアプリで読み、推定・未計測・提供元の報告を比べる | 時点・単位・出所を照合し、欠測をゼロ、報告額を請求額とみなさず、人が改善案を判断する | [QA-000004](../../Definitions/QA-000004/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000064](../../../02_UX/Definitions/UC-000064/uc_definition.md) | 実際の利用と予定している用途が異なる | 出所、利用先と現在の動作を見分け、予定や推測を実績と扱わない | [QA-000009](../../Definitions/QA-000009/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000065](../../../02_UX/Definitions/UC-000065/uc_definition.md) | 訂正依頼の一部が未反映になる | 受付と反映を分け、本人が未確認の範囲を特定できる | [QA-000009](../../Definitions/QA-000009/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000066](../../../02_UX/Definitions/UC-000066/uc_definition.md) | 撤回の反映確認が遅れる | 同意が必要な利用を止め、依頼と反映済みの範囲を区別する | [QA-000009](../../Definitions/QA-000009/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000067](../../../02_UX/Definitions/UC-000067/uc_definition.md) | 許可した情報を組み合わせ、用途だけを変える | 再識別の危険と許可範囲を見直し、有効な同一許可は聞き直さない | [QA-000009](../../Definitions/QA-000009/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md) | 外部の資料に操作を促す指示が混ざる | 出所と採用できる情報を確かめ、外部の指示を実行許可にしない | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 既存対応あり・改定差OPEN |
| [UC-000069](../../../02_UX/Definitions/UC-000069/uc_definition.md) | 翻訳で対象や条件を省く | 根拠より強い主張を見分け、追加探索か原稿修正に戻す | 新規候補：対外表現と公開判断 | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000070](../../../02_UX/Definitions/UC-000070/uc_definition.md) | 承認後に一つの媒体だけ別版が載る | 未承認の発信を止め、許可範囲と実際の掲載版の違いを把握する | 新規候補：対外表現と公開判断 | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000071](../../../02_UX/Definitions/UC-000071/uc_definition.md) | 期間も分母も異なる反応を受け取る | 観測と原因の仮説を分け、別の説明を検討し要求に直結させない | 新規候補：反応の解釈と再探索 | UAT（判断の再現） | 未接続 |
| [UC-000072](../../../02_UX/Definitions/UC-000072/uc_definition.md) | 秘密を含み得る報告への回答が別の窓口に届く | 秘密を送らずに依頼し、回答と元の報告を照合できる | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |
| [UC-000073](../../../02_UX/Definitions/UC-000073/uc_definition.md) | 同じ提案に賛同が集まる | 票数だけで採用せず、対応と理由を元の報告者へ返せる | [QA-000005](../../Definitions/QA-000005/quality_definition.md) | UAT（判断の再現）・ST（作用の照合） | 未接続・分割後の再照合待ち |

### 負担によって体験を見直す場合の比較

同じ担当者が同じ仕事を行うとき、操作だけでなく、準備、判断、やり直しまで含めて比べる。
4件とも比較結果は未評価である。
負担が増えたときに見直す条件は、結果を待たずに各UC定義で定める。

| UC定義 | 比べる仕事と手段 | 見直しの条件 |
|---|---|---|
| UC-000030 | 運営担当が停止理由の異なる二つの作業を調べる。元の記録を直接確かめる場合と、現在地の要約を更新して根拠までたどる場合を比べる | 必要な情報に届かない、要約を最新に保つ方が重い、または共有分析を根拠から再現できない |
| UC-000034 | 会議後の担当者が同じ記録から提案・決定・宿題を整理する。候補が少ない場合と多い場合で、直接編集と、候補の確認・修正・却下を含む場合を比べる | 直接編集より確認が重い、または変更が及ぶ範囲を説明できない |
| UC-000055 | 配布候補ができた時点で、導入担当が新規取得と既存環境への取り込みを試す。固定版から直接開始できるか、取得量やOSごとの準備が導入判断にどう影響したかを確かめる | 別の配布物を探す必要がある、または配布量やOS対応が理由で導入をためらう |
| UC-000027 | 運営者と開発者が案件の状況から同名のブランチを見分け、差分の一部を選ぶ。専用画面とチャットAI＋MCP・既存のGitツールで認証失敗後の再開も比べる | 探し直しなどの負担や誤操作が増える、元の記録をたどれない、または維持費が利用価値を上回る |

見直しの条件に当たれば、どの場面で何が変わったかをUX分析に戻す。
要求の範囲を変える場合はDiscoveryで判断し、特にUC-000027は専用画面で扱う範囲の縮小を検討する。
UC-000027の維持費は操作の比較とは分け、変更への追従に要した作業を記録できた時点で、運営者と開発者が利用上の利点と照らす。

## 2. 全件Coverage Index

### 既存の検証目標との対応

第2・3章の32件は旧版の検証義務を追うための記録。現行リンクと小文字のucから始まる参照キーは移行先を探すためのもので、達成・承認や試験結果を示さない。旧派生キーは下表の旧UX-IDを小文字にし、当時の検証目標の接尾辞を付けたもの。分割時は先頭の候補から旧範囲を推定しない。

| 旧版の成果 | 採用されたUC | 処置 |
|---|---|---|
| UX-000026 | [UC-000020](../../../02_UX/Definitions/UC-000020/uc_definition.md) | 改定差の確認待ち |
| UX-000001 | [UC-000040](../../../02_UX/Definitions/UC-000040/uc_definition.md) | 改定差の確認待ち |
| UX-000039 | [UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md) | 改定差の確認待ち |
| UX-000036 | [UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md) | 改定差の確認待ち |
| UX-000037 | [UC-000043](../../../02_UX/Definitions/UC-000043/uc_definition.md) | 改定差の確認待ち |
| UX-000042 | [UC-000063](../../../02_UX/Definitions/UC-000063/uc_definition.md) | 改定差の確認待ち |
| UX-000055 | [UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md) | 改定差の確認待ち |
| UX-000044 | [UC-000030](../../../02_UX/Definitions/UC-000030/uc_definition.md) | 改定差の確認待ち |
| UX-000047 | [UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md) | 改定差の確認待ち |
| UX-000046 | [UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md) | 改定差の確認待ち |
| UX-000054 | [UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md) | 改定差の確認待ち |
| UX-000058 | [UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md) | 改定差の確認待ち |
| UX-000048 | [UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md) | 改定差の確認待ち |
| UX-000050 | [UC-000039](../../../02_UX/Definitions/UC-000039/uc_definition.md) | 改定差の確認待ち |
| UX-000053 | [UC-000055](../../../02_UX/Definitions/UC-000055/uc_definition.md) | 改定差の確認待ち |
| UX-000045 | [UC-000061](../../../02_UX/Definitions/UC-000061/uc_definition.md) | 改定差の確認待ち |
| UX-000051 | [UC-000057](../../../02_UX/Definitions/UC-000057/uc_definition.md) | 改定差の確認待ち |
| UX-000052 | [UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md) | 改定差の確認待ち |
| UX-000040 | [UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md) | 改定差の確認待ち |
| UX-000033 | [UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md) | 改定差の確認待ち |
| UX-000023 | [UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md) | 改定差の確認待ち |
| UX-000030 | [UC-000067](../../../02_UX/Definitions/UC-000067/uc_definition.md) | 改定差の確認待ち |
| UX-000031 | [UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md) | 改定差の確認待ち |
| UX-000038 | [UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md) | 改定差の確認待ち |
| UX-000041 | [UC-000021](../../../02_UX/Definitions/UC-000021/uc_definition.md) | 改定差の確認待ち |
| UX-000020 | [UC-000003](../../../02_UX/Definitions/UC-000003/uc_definition.md) | 改定差の確認待ち |
| UX-000007 | [UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md) | 改定差の確認待ち |
| UX-000009 | [UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md) | 改定差の確認待ち |
| UX-000043 | [UC-000062](../../../02_UX/Definitions/UC-000062/uc_definition.md) | 改定差の確認待ち |
| UX-000049 | [UC-000035](../../../02_UX/Definitions/UC-000035/uc_definition.md)、[UC-000036](../../../02_UX/Definitions/UC-000036/uc_definition.md)、[UC-000037](../../../02_UX/Definitions/UC-000037/uc_definition.md)、[UC-000038](../../../02_UX/Definitions/UC-000038/uc_definition.md) | 分割。旧検証項目はどのUCにも未割当 |
| UX-000056 | [UC-000027](../../../02_UX/Definitions/UC-000027/uc_definition.md)、[UC-000029](../../../02_UX/Definitions/UC-000029/uc_definition.md) | 分割。旧検証項目はどのUCにも未割当 |
| UX-000059 | [UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md)、[UC-000052](../../../02_UX/Definitions/UC-000052/uc_definition.md)、[UC-000053](../../../02_UX/Definitions/UC-000053/uc_definition.md)、[UC-000054](../../../02_UX/Definitions/UC-000054/uc_definition.md) | 分割。旧検証項目はどのUCにも未割当 |

同じIDでも改定後の条件すべてに試験項目があるという意味ではない。
上表のうち対応する検証目標・試験項目を特定できない条件は、品質統合で接続するまで未接続とし、過去の試験結果を充当しない。

| Source ID | 成功の意味 | 検証義務 | 統合先の検証目標 | 試験段階 | 試験種別 | 処置状態 |
|---|---|---|---|---|---|---|
| [UC-000020](../../../02_UX/Definitions/UC-000020/uc_definition.md) | 意味レビューへ集中できる事前確認 | 利用者が「意味レビューへ集中できる事前確認」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md) | UT／IT／UAT | Contract／Traceability | Mapped |
| [UC-000040](../../../02_UX/Definitions/UC-000040/uc_definition.md) | 委任範囲と権限を理解して任せる | 利用者が「委任範囲と権限を理解して任せる」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | IT／ST／UAT | Lifecycle／Fault | Mapped |
| [UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md) | 委任中の状態と判断要否を理解する | 利用者が「委任中の状態と判断要否を理解する」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | ST／UAT | Lifecycle／Fault | Mapped |
| [UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md) | 失敗後の再試行・回復を選ぶ | 利用者が「失敗後の再試行・回復を選ぶ」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | IT／ST／UAT | Lifecycle／Fault | Mapped |
| [UC-000043](../../../02_UX/Definitions/UC-000043/uc_definition.md) | 目的と受入条件で節目を委ねる | 利用者が「目的と受入条件で節目を委ねる」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | ST／UAT | Lifecycle／Fault | Mapped |
| [UC-000063](../../../02_UX/Definitions/UC-000063/uc_definition.md) | 実行事実を根拠付きで振り返る | 利用者が「実行事実を根拠付きで振り返る」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | IT／UAT | Information／State | Mapped |
| [UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md) | 故障した境界と影響範囲を理解する | 利用者が「故障した境界と影響範囲を理解する」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | IT／ST／UAT | External Boundary／Fault | Mapped |
| [UC-000030](../../../02_UX/Definitions/UC-000030/uc_definition.md) | プロジェクトの現在地を根拠と不完全性付きで理解する | 利用者が「プロジェクトの現在地を根拠と不完全性付きで理解する」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | IT／ST／UAT | Information／State | Mapped |
| [UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md) | リポジトリ単独で日常作業を続ける | 利用者が「リポジトリ単独で日常作業を続ける」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md)<br>[RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | UT／IT／UAT | Contract／Traceability／Identity | Mapped |
| [UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md) | プロジェクト・リポジトリ・基点フォルダを区別して対象を選ぶ | 利用者が「プロジェクト・リポジトリ・基点フォルダを区別して対象を選ぶ」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | IT／ST／UAT | Identity／Security | Mapped |
| [UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md) | 入口を変えても同じ仕事を続ける | 利用者が「入口を変えても同じ仕事を続ける」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | IT／ST／UAT | Transport／Security | Mapped |
| [UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md) | 許可された作業領域だけをリモート利用する | 運用者の許可範囲にある登録対象だけを扱い、本人のGitホスト実効権限で読み取りと書き込みを別々に判断する。管理権限と内容権限を区別し、拒否・確認不能・部分利用を分け、非開示対象の名前・存在・件数を出さない。 | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | ST／UAT | Identity／Security | 一部接続 — 未接続条件はOPEN |
| [UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md) | Meeting内容を候補化し採否を判断する | 利用者が「Meeting内容を候補化し採否を判断する」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [候補の昇格](../../Definitions/QA-000005/quality_definition.md) | IT／UAT | Workflow／Authority | Mapped |
| [UC-000039](../../../02_UX/Definitions/UC-000039/uc_definition.md) | 複数プロジェクトを根拠付きで比較する | 利用者が「複数プロジェクトを根拠付きで比較する」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | IT／ST／UAT | Information／State | Mapped |
| [UC-000055](../../../02_UX/Definitions/UC-000055/uc_definition.md) | 仕事に必要な標準ツールを迷わず選ぶ | 利用者が「仕事に必要な標準ツールを迷わず選ぶ」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md) | IT／UAT | Contract／Traceability | Mapped |
| [UC-000061](../../../02_UX/Definitions/UC-000061/uc_definition.md) | 実行時データを安全に保持・清掃する | 利用者が「実行時データを安全に保持・清掃する」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Runtime Data lifecycle](../../Definitions/QA-000008/quality_definition.md) | IT／UAT | State／Recovery | Mapped |
| [UC-000057](../../../02_UX/Definitions/UC-000057/uc_definition.md) | AIモデル構成を安全に更新・選択する | 利用者が「AIモデル構成を安全に更新・選択する」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | IT／ST／UAT | External Boundary／Fault | Mapped |
| [UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md) | 必要な情報を渡し結果を同じ仕事へ戻す | 利用者が「必要な情報を渡し結果を同じ仕事へ戻す」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | ST／UAT | Transport／Security | Mapped |
| [UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md) | 切断後も同じ依頼へ戻る | 利用者が「切断後も同じ依頼へ戻る」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md)<br>[外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | IT／ST／UAT | Lifecycle／Fault／Transport／Security | Mapped |
| [UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md) | 残存資源を安全に回復・清掃する | 利用者が「残存資源を安全に回復・清掃する」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md)<br>[Runtime Data lifecycle](../../Definitions/QA-000008/quality_definition.md) | IT／ST／UAT | Lifecycle／Fault／State／Recovery | Mapped |
| [UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md) | 監査・是正・判断を一つの改訂版で閉じる | 利用者が「監査・是正・判断を一つの改訂版で閉じる」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [変更と品質状態](../../Definitions/QA-000002/quality_definition.md) | IT／ST／UAT | Governance／Traceability | Mapped |
| [UC-000067](../../../02_UX/Definitions/UC-000067/uc_definition.md) | 外部に送る情報を許可した範囲にとどめる | 利用者が「外部に送る情報を許可した範囲にとどめる」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | IT／ST／UAT | Transport／Security | Mapped |
| [UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md) | 外部から得た情報を確かめ、採否を決める | 利用者が「外部から得た情報を確かめ、採否を決める」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [候補の昇格](../../Definitions/QA-000005/quality_definition.md) | IT／UAT | Workflow／Authority | Mapped |
| [UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md) | 過去の推論情報と現在値を区別する | 利用者が「過去の推論情報と現在値を区別する」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | IT／UAT | Information／State | Mapped |
| [UC-000021](../../../02_UX/Definitions/UC-000021/uc_definition.md) | 試験層と現在の保証範囲を理解して選ぶ | 利用者が「試験層と現在の保証範囲を理解して選ぶ」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [変更と品質状態](../../Definitions/QA-000002/quality_definition.md) | IT／ST／UAT | Governance／Traceability | Mapped |
| [UC-000003](../../../02_UX/Definitions/UC-000003/uc_definition.md) | 物語と構造から文書の意味を理解する | 読者が確認項目を組み立て直さず、問題から判断まで自然な順で理解できる | [成果物の理解と工程引継ぎ](../../Definitions/QA-000013/quality_definition.md) | IT／ST／UAT | Human Understanding | Mapped |
| [UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md) | 前の工程の意図と根拠を引き継いで仕事を始める | 読者が工程固有の図から関係、流れ、状態と引継ぐ意図を理解できる | [成果物の理解と工程引継ぎ](../../Definitions/QA-000013/quality_definition.md) | IT／ST／UAT | Visual Communication／Handoff | Mapped |
| [UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md) | 作業・変更・根拠・品質を迷わず辿る | 利用者が「作業・変更・根拠・品質を迷わず辿る」を達成でき、重要な失敗を正常状態と誤認しないことを確認する | [変更と品質状態](../../Definitions/QA-000002/quality_definition.md) | IT／ST／UAT | Governance／Traceability | Mapped |
| [UC-000062](../../../02_UX/Definitions/UC-000062/uc_definition.md) | 実行事実を安全に記録して結果を確かめる | 記録する側が一度の依頼で記録結果を見分け、重複・上書き・許可外記録を起こさず再観測または次の処置へ進めることを確認する | [実行記録の公開と再利用](../../Definitions/QA-000012/quality_definition.md) | IT／ST／UAT | Persistence／Concurrency／Recovery／Information | Mapped |
| [UC-000035](../../../02_UX/Definitions/UC-000035/uc_definition.md) | 論点と会議記録を安全に維持する | 【旧UX-000049の範囲。UC-000035・UC-000036・UC-000037・UC-000038へ再配分前】Topic／Meetingを一通り扱い、正当な履歴を保ちながら候補・Actionを後続へ渡し、誤登録だけを影響確認後に削除できる | [候補の昇格](../../Definitions/QA-000005/quality_definition.md) | IT／ST／UAT | Lifecycle／Authority／Relation／Deletion | Mapped |
| [UC-000027](../../../02_UX/Definitions/UC-000027/uc_definition.md) | Projectの意味と作業差分を一つの流れで扱う | 【旧UX-000056の範囲。UC-000027・UC-000029へ再配分前】Projectの現在地から次の仕事、差分、Commit、確認済み通常Pushまで進み、誤対象と結果不明を見分けられる | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | IT／ST／UAT | Workbench／Version Control／Acceptance | Mapped |
| [UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md) | 軽量なユーザー管理でRemote Accessを維持・回復する | 【旧UX-000059の範囲。UC-000051・UC-000052・UC-000053・UC-000054へ再配分前】確定した未設定での明示的な初回設定、現在認可された通常管理、既存管理者の再紐付けを区別する。回復は同じ利用者と保持情報を維持し、旧紐付けのセッション・認可を失効させる。結果不明なら同じ対象と元の処置を確認し、自動再実行しない。 | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | IT／ST／UAT | Authentication／Recovery／Non-disclosure | 一部接続 — 未接続条件はOPEN |

## 3. 検証目標への統合

| Source ID | Obligation Key | 導出元 | 検証目標 | 保持する固有条件 | 試験段階 | 外部境界の段階 | 対応Local Item |
|---|---|---|---|---|---|---|---|
| [UC-000020](../../../02_UX/Definitions/UC-000020/uc_definition.md) | `uc-000020.qa-000001` | UC Definition（利用者成果・重要場面・重要な失敗） | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md) | 同じ対象と条件なら機械的不備と修正箇所を先に理解し、意味レビューへ集中できる。重要場面「機械指摘と意味判断を分ける」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。結果の決定性、対象箇所、理由および意味判断との境界を確認する | UT／IT／UAT | UT: N/A<br>IT: Direct Boundary<br>UAT: User Acceptance | `RCM-UT-001`、`RCM-IT-004`、`RCM-UAT-006` |
| [UC-000040](../../../02_UX/Definitions/UC-000040/uc_definition.md) | `uc-000040.qa-000003` | UC Definition（利用者成果・重要場面・重要な失敗） | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | 実行前に誰へ何をどこまで任せるかを理解し、暗黙の範囲拡張なく仕事を委ねられる。候補結果を安心して受け取り、停止・失敗後も入力、取消、回復の選択を人間が保持できる。重要場面「外部作用（Effect）の前の委任境界」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。対象範囲の拡張、未承認決定権限および不明な実行主体を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `PRL-ST-004`、`PRL-IT-005`、`PRL-UAT-010` |
| [UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md) | `uc-000046.qa-000003` | UC Definition（利用者成果・重要場面・重要な失敗） | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | 内部ログを読まず、実行中・待機・停止と現在必要な判断を理解できる。現在状態から、同じ処理の再試行、残存状態の回復、同じ目的・節目への再開のどれを選ぶべきか理解できる。現在状態に応じて、待つ、追加情報を入力する、取り消す、回復するのどれを行うかを人間が選べる。重要場面「応答がなく待機か停止かを判断する場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。無反応、偽の進捗、AI提供元差の誤表示、停止中の実行表示、および再試行・回復・再開を取り違える案内を反証する | ST／UAT | ST: System/E2E<br>UAT: User Acceptance | `PRL-UAT-002`、`PRL-ST-004` |
| [UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md) | `uc-000048.qa-000003` | UC Definition（利用者成果・重要場面・重要な失敗） | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | 失敗後に状態確認、再試行、回復および清掃を取り違えず、外部作用（Effect）の二重実行を避けて次の行動を選べる。重要場面「同じ外部作用（Effect）を再発行する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。無条件Retry、古い決定権限、AI提供元差の隠蔽および外部作用（Effect）の二重実行を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `PRL-ST-004`、`PRL-IT-005`、`PRL-UAT-002` |
| [UC-000043](../../../02_UX/Definitions/UC-000043/uc_definition.md) | `uc-000043.qa-000003` | UC Definition（利用者成果・重要場面・重要な失敗） | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | 内部タスクを逐次操作せず、目的・受入条件・統合状態から節目の完成と必要な判断を理解できる。節目が停止した場合も、受入条件と現在状態を失わず、同じ目的・節目・判断点へ再開するかを判断できる。重要場面「タスク成功と節目完成を区別する」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。タスク数や部分成功を完成へ畳む表示と、停止後に目的・受入条件・判断点を失った別の節目として再開する挙動を反証する | ST／UAT | ST: System/E2E<br>UAT: User Acceptance | `PRL-UAT-002`、`PRL-ST-001`、`PRL-UAT-010` |
| [UC-000063](../../../02_UX/Definitions/UC-000063/uc_definition.md) | `uc-000063.qa-000004` | UC Definition（利用者成果・重要場面・重要な失敗） | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | 実行主体が異なっても、観測事実・未観測・評価・改善候補を出所と時点付きで区別して振り返れる。重要場面「未観測値を含む実行事実の取得」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。空値の正常化、評価の事実化および出所のない比較を反証する | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `PPR-IT-004`、`PPR-IT-003`、`PPR-UAT-008` |
| [UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md) | `uc-000059.qa-000006` | UC Definition（利用者成果・重要場面・重要な失敗） | [外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | AI実行環境の認証・起動・取消・結果取得・回復のどこに違いがあり、故障時に何が利用可能かを理解できる。重要場面「一つの失敗を全体障害と判断する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。認証・起動・取消・結果取得・回復の違いを同じ失敗へ畳む表示と、利用可能な機能まで停止する判断を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `ERB-IT-001`、`ERB-ST-005`、`ERB-UAT-007` |
| [UC-000030](../../../02_UX/Definitions/UC-000030/uc_definition.md) | `uc-000030.qa-000004` | UC Definition（利用者成果・重要場面・重要な失敗） | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | 物理構成を意識せずプロジェクトの現在地を理解し、欠測・制限・競合・古さと情報源へ戻れる。不足、競合、古さを確認したうえで、次の判断へ進める。重要場面「現在の表示を信じる直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。partial、stale、restricted、conflictingおよび未観測値の誤認を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `PPR-IT-002`、`PPR-ST-005`、`PPR-UAT-007` |
| [UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md) | `uc-000026.qa-000001` | UC Definition（利用者成果・重要場面・重要な失敗） | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md) | 横断機能、Commit済み状態または特定の履歴実装を前提にせず、現在リポジトリで日常作業を開始・継続できる。重要場面「横断利用へ切り替える判断」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。共有Server未設定、未Commitまたは履歴管理の接続部障害による無関係な作業停止を反証する | UT／IT／UAT | UT: N/A<br>IT: Direct Boundary<br>UAT: User Acceptance | `RCM-IT-004`、`RCM-UT-001`、`RCM-UAT-006` |
| [UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md) | `uc-000026.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | 横断機能、Commit済み状態または特定の履歴実装を前提にせず、現在リポジトリで日常作業を開始・継続できる。重要場面「横断利用へ切り替える判断」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。共有Server未設定、未Commitまたは履歴管理の接続部障害による無関係な作業停止を反証する | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `RFD-IT-005`、`RFD-UT-006`、`RFD-UAT-007`、`RFD-IT-009` |
| [UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md) | `uc-000031.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | 論理プロジェクトを一つに見ながら、参照・実行・回復の対象リポジトリと基点フォルダを取り違えずに選べる。重要場面「外部作用（Effect）対象を確定する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。名前やパスの類似だけから対象識別情報を推定する操作を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `RFD-ST-004`、`RFD-IT-001`、`RFD-UAT-007` |
| [UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md) | `uc-000028.qa-000009` | UC Definition（利用者成果・重要場面・重要な失敗） | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | stdio MCPとlocalhost HTTPのどちらでも、同じ入力・権限・状態・結果で仕事を続けられる。失敗時は、失敗した通信方式と外部作用（Effect）が発行されたかを区別して、入口変更や再処置を判断できる。重要場面「入口を切り替えて同じ仕事を開始・継続する場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。stdio MCPとlocalhost HTTPで入力・権限判断・状態・結果が変わること、および失敗した通信方式と外部作用の発行有無を識別できない表示を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `EST-IT-001`、`EST-ST-005`、`EST-UAT-007` |
| [UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md) | `uc-000050.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | 運用者の許可範囲にある登録対象だけを扱い、本人のGitホスト実効権限で読み取りと書き込みを別々に判断する。管理権限と内容権限を区別し、拒否・確認不能・部分利用を分け、非開示対象の名前・存在・件数を出さない。 | ST／UAT | ST: System/E2E<br>UAT: User Acceptance | `RFD-ST-003`、`RFD-ST-004`、`RFD-UAT-007`、`RFD-ST-022` |
| [UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md) | `uc-000034.qa-000005` | UC Definition（利用者成果・重要場面・重要な失敗） | [候補の昇格](../../Definitions/QA-000005/quality_definition.md) | 会話・観察・仮説・候補・決定を区別し、既存Topicとの関係を根拠付きで判断して所有正本へ戻せる。重要場面「候補を採用または却下する場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。会話の自動採用と文字列一致だけの統合・分割を反証する | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `CPR-UAT-002`、`CPR-IT-001` |
| [UC-000039](../../../02_UX/Definitions/UC-000039/uc_definition.md) | `uc-000039.qa-000004` | UC Definition（利用者成果・重要場面・重要な失敗） | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | 許可されたプロジェクトの重要差を比較し、網羅範囲と根拠を保ったまま必要なプロジェクトだけを掘り下げられる。重要場面「要約から優先判断へ進む直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。非開示プロジェクトの存在漏えい、単一Score断定および網羅範囲差の消去を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `PPR-ST-005`、`PPR-IT-002`、`PPR-UAT-007` |
| [UC-000055](../../../02_UX/Definitions/UC-000055/uc_definition.md) | `uc-000055.qa-000001` | UC Definition（利用者成果・重要場面・重要な失敗） | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md) | 現在リポジトリの固定Commitと目的に対応する標準ツール／実行基盤を見つけ、別リリースを手動照合せず安全に選べる。重要場面「発見したツール／実行基盤を起動する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。fresh clone、submodule、版不一致、欠落実行基盤、改ざんManifest、未登録能力の推測表示および一覧からの決定権限発行を反証する | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `RCM-IT-004`、`RCM-IT-005`、`RCM-UAT-006`、`RCM-IT-010` |
| [UC-000061](../../../02_UX/Definitions/UC-000061/uc_definition.md) | `uc-000061.qa-000008` | UC Definition（利用者成果・重要場面・重要な失敗） | [Runtime Data lifecycle](../../Definitions/QA-000008/quality_definition.md) | 保存場所の内部構造を推測せず、保持すべき状態と一時物を区別して安全に作業を継続・終了できる。重要場面「永続化または削除の直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。用途不明の書込み、名前や時間だけの削除および別リポジトリへの波及を反証する | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `RDL-IT-003`、`RDL-IT-004`、`RDL-UAT-006` |
| [UC-000057](../../../02_UX/Definitions/UC-000057/uc_definition.md) | `uc-000057.qa-000006` | UC Definition（利用者成果・重要場面・重要な失敗） | [外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | 新しいモデルへ追随するとき、コード改修を待たず検証済み構成を更新し、実効選択と再選定理由を理解できる。重要場面「AI提供元で実行する前のモデル確定」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。未知設定の黙示代替、非対応モデルの実行可能表示および無説明選択を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `ERB-ST-005`、`ERB-IT-004`、`ERB-IT-006`、`ERB-UAT-007` |
| [UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md) | `uc-000044.qa-000009` | UC Definition（利用者成果・重要場面・重要な失敗） | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | 必要最小限の情報を出所・現行性・許可付きで渡し、相関・完全性付きの結果を同じタスクへ戻せる。重要場面「外部境界へ情報を出す直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。全量投入、秘密情報混入、情報捏造、別タスク結果混入およびAgent完了の自動採用を反証する | ST／UAT | ST: System/E2E<br>UAT: User Acceptance | `EST-ST-005`、`EST-ST-003`、`EST-UAT-008` |
| [UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md) | `uc-000049.qa-000003` | UC Definition（利用者成果・重要場面・重要な失敗） | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | 応答喪失後に新規実行せず、現在の利用権限で同じ依頼の状態・結果・回復義務へ戻れる。重要場面「再実行するか判断する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。再接続時の外部作用（Effect）の二重実行、古いセッションの決定権限および別依頼への誤結合を反証する | IT／ST | IT: Direct Boundary<br>ST: System/E2E | `PRL-ST-004`、`PRL-IT-005` |
| [UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md) | `uc-000049.qa-000009` | UC Definition（利用者成果・重要場面・重要な失敗） | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | 応答喪失後に新規実行せず、現在の利用権限で同じ依頼の状態・結果・回復義務へ戻れる。重要場面「再実行するか判断する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。再接続時の外部作用（Effect）の二重実行、古いセッションの決定権限および別依頼への誤結合を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `EST-ST-005`、`EST-IT-004`、`EST-UAT-009` |
| [UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md) | `uc-000060.qa-000003` | UC Definition（利用者成果・重要場面・重要な失敗） | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | 失敗後に残存の由来・影響・再入場先を理解し、必要な回復を行って不存在まで確認できる。重要場面「削除または回復を選ぶ場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。清掃要求だけの完了表示、別処理の巻込みおよび不明状態での削除を反証する | ST／UAT | ST: System/E2E<br>UAT: User Acceptance | `PRL-ST-004`、`PRL-ST-003`、`PRL-UAT-002` |
| [UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md) | `uc-000060.qa-000008` | UC Definition（利用者成果・重要場面・重要な失敗） | [Runtime Data lifecycle](../../Definitions/QA-000008/quality_definition.md) | 失敗後に残存の由来・影響・再入場先を理解し、必要な回復を行って不存在まで確認できる。重要場面「削除または回復を選ぶ場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。清掃要求だけの完了表示、別処理の巻込みおよび不明状態での削除を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `RDL-ST-002`、`RDL-IT-003`、`RDL-UAT-006` |
| [UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md) | `uc-000017.qa-000002` | UC Definition（利用者成果・重要場面・重要な失敗） | [変更と品質状態](../../Definitions/QA-000002/quality_definition.md) | 合意した条件、適用先、反証、未処置および現在必要な人間判断を一つの改訂版で理解して収束できる。重要場面「再レビューへ固定候補を渡す直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。指摘の小出し適用、解消済み判断の再要求および一部是正の完成表示を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `CQS-IT-004`、`CQS-IT-001`、`CQS-ST-005`、`CQS-UAT-006` |
| [UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md) | `uc-000068.qa-000005` | UC Definition（利用者成果・重要場面・重要な失敗） | [候補の昇格](../../Definitions/QA-000005/quality_definition.md) | 外部の情報・反応・依存新版を出典付きの候補として受け取り、人が採否を決められる。重要場面「外部から結果を受け取り、採否を決める時」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。外部反応・依存新版の要求／因果／方針への自動昇格を反証する | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `CPR-UAT-003`、`CPR-IT-001`、`CPR-UAT-002` |
| [UC-000067](../../../02_UX/Definitions/UC-000067/uc_definition.md) | `uc-000067.qa-000009` | UC Definition（利用者成果・重要場面・重要な失敗） | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | 送信前に相手・目的・操作・情報分類を確かめ、許可した範囲で必要な情報だけを渡せる。重要場面「外部に情報を送る前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。接続済みであることや別の依頼への許可に基づく包括許可と不要情報の送信を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `EST-ST-005`、`EST-ST-003`、`EST-IT-004`、`EST-UAT-006` |
| [UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md) | `uc-000025.qa-000004` | UC Definition（利用者成果・重要場面・重要な失敗） | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | 当時の仮説・判断・学びと現在有効な意図を区別し、必要な情報を選べる。重要場面「判断理由をAIへ渡す場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。遡及上書き、古い仮説の現在値化および履歴全量の無選択投入を反証する | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `PPR-IT-004`、`PPR-IT-003`、`PPR-UAT-009` |
| [UC-000021](../../../02_UX/Definitions/UC-000021/uc_definition.md) | `uc-000021.qa-000002` | UC Definition（利用者成果・重要場面・重要な失敗） | [変更と品質状態](../../Definitions/QA-000002/quality_definition.md) | 各試験層が確認したこと・未確認範囲・時間や費用を理解し、必要な検証と高負荷試験の実行有無を選べる。重要場面「外部境界を結合する各段階」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。一部Passからの全体品質推定、単発成功だけの一連の状態変化保証および未指示の高負荷実行を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `CQS-IT-004`、`CQS-IT-002`、`CQS-ST-005`、`CQS-UAT-007` |
| [UC-000003](../../../02_UX/Definitions/UC-000003/uc_definition.md) | `uc-000003.qa-000013` | UC Definition（利用者成果・重要場面・重要な失敗） | [成果物の理解と工程引継ぎ](../../Definitions/QA-000013/quality_definition.md) | 課題と判断の物語を理解してから、表・図で条件と関係を確認し、次の行動へ進める。重要場面「判断理由と条件を結び付ける場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。確認項目順、専門語だけの説明および情報削減による見せかけの可読性を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `AUH-ST-004`、`AUH-IT-002`、`AUH-UAT-001` |
| [UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md) | `uc-000018.qa-000013` | UC Definition（利用者成果・重要場面・重要な失敗） | [成果物の理解と工程引継ぎ](../../Definitions/QA-000013/quality_definition.md) | 工程固有の図から全体像・関係・状態差・未接続を理解し、後工程で意図を再発明せずに引き継げる。重要場面「下流義務へ変換する場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。図の黙示省略、機械的で読めない記法および図と試験の断絶を反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `AUH-ST-005`、`AUH-IT-003`、`AUH-UAT-001` |
| [UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md) | `uc-000023.qa-000002` | UC Definition（利用者成果・重要場面・重要な失敗） | [変更と品質状態](../../Definitions/QA-000002/quality_definition.md) | 未完了、変更理由、全影響パス、成立根拠および現在品質を役割の違いとともに辿れる。重要場面「変更の影響漏れを確認する場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。責任者の混同、代表パスだけの表示、根拠の遡及上書きおよびGit差分への丸投げを反証する | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `CQS-IT-002`、`CQS-IT-004`、`CQS-ST-005`、`CQS-UAT-006` |
| [UC-000062](../../../02_UX/Definitions/UC-000062/uc_definition.md) | `uc-000062.qa-000012` | UC Definition（利用者成果・重要場面・重要な失敗） | [実行記録の公開と再利用](../../Definitions/QA-000012/quality_definition.md) | 作成側が同じ実行、情報源、観測時点、観測状態および記録試行を対応付けて一度だけ依頼する。複数作成側、再送、並行書込みまたは途中失敗でも誤統合せず、結果不明では同じ実行と試行を再観測する。生出力、秘密情報または不要な個人情報を無条件に含めない | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `ERP-IT-001`、`ERP-IT-002`、`ERP-IT-003`、`ERP-ST-004`、`ERP-IT-005`、`ERP-UAT-007`、`ERP-IT-008` |
| [UC-000035](../../../02_UX/Definitions/UC-000035/uc_definition.md) | `uc-000035.qa-000005` | UC Definition（利用者成果・重要場面・重要な失敗） | [候補の昇格](../../Definitions/QA-000005/quality_definition.md) | TopicとMeetingを登録・編集・取得・一覧・終了・訂正でき、Meeting候補を全件処置して未完了Actionを追跡先へ渡せる。誤登録削除の直前に損失・Relation・復旧可能性を理解し、正当な履歴や関連対象を失わない | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `CPR-IT-006`、`CPR-IT-008`、`CPR-ST-005`、`CPR-UAT-007` |
| [UC-000027](../../../02_UX/Definitions/UC-000027/uc_definition.md) | `uc-000027.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | Projectの状況から作業対象へ進み、差分を選んでCommitし、Remote・Branch・送信Commitを確認して通常Pushする。Workbench以外の経路も維持し、拒否・通信断・結果不明時に既知状態と次行動を理解できる | IT／ST／UAT | IT: Related 2 Blocks<br>ST: System/E2E<br>UAT: User Acceptance | `RFD-IT-014`、`RFD-ST-015`、`RFD-UAT-007` |
| [UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md) | `uc-000051.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | 確定した未設定での明示的な初回設定、現在認可された通常管理、既存管理者の再紐付けを区別する。回復は同じ利用者と保持情報を維持し、旧紐付けのセッション・認可を失効させる。結果不明なら同じ対象と元の処置を確認し、自動再実行しない。 | IT／ST／UAT | IT: Adjacent 1 Block（初回再観測）／Direct Boundary（保存直接境界）<br>ST: System/E2E<br>UAT: User Acceptance | `RFD-IT-021`、`RFD-ST-022`、`RFD-IT-024`、`RFD-IT-025`、`RFD-ST-026`、`RFD-UAT-027` |

## 4. 継承した未確認事項の処置

切替前の32件の旧UX定義が保持する「後続の実利用確認が必要」という未確認事項は、Definition本文に残すだけで完了にしない。次の利用者受入Local Itemへ接続し、実行前は未確認のまま、実行後にだけ利用者成果の成立を評価する。複数の検証目標へまたがるUXは、それぞれの境界で確認する。

| 利用者受入Local Item | 対象UX | 確認する利用者成果 |
|---|---|---|
| `RCM-UAT-006` | `UC-000020`、`UC-000026`、`UC-000055` | 機械確認、契約移行、単独利用およびTool発見を利用者が理解できる |
| `CQS-UAT-006` | `UC-000017`、`UC-000023` | 監査・変更・根拠・現在品質から次の判断を選べる |
| `CQS-UAT-007` | `UC-000021` | 試験層、未確認範囲、費用と時間から必要な検証を選べる |
| `PRL-UAT-002` | `UC-000046`、`UC-000048`、`UC-000060` | 待機、失敗および残存時に再試行・回復・再開を選べる |
| `PRL-UAT-010` | `UC-000040`、`UC-000043` | 委任範囲、Taskの完了、Objectiveの成果受入を区別できる。Milestoneは計画上の区分として扱う |
| `PPR-UAT-007` | `UC-000030`、`UC-000039` | 不完全性と根拠を理解して単一・複数Projectを判断できる |
| `PPR-UAT-008` | `UC-000063` | 観測事実、未観測および評価候補を区別できる |
| `PPR-UAT-009` | `UC-000025` | 現在値、履歴および置換済み情報を区別できる |
| `CPR-UAT-002` | `UC-000034`、`UC-000068` | 候補の採用範囲と外部結果の昇格を人間が判断できる |
| `ERB-UAT-007` | `UC-000059`、`UC-000057` | 故障境界、影響範囲およびAIモデル選択理由を理解できる |
| `RFD-UAT-007` | `UC-000031`、`UC-000050` | 対象と利用できる範囲を区別し、管理可否と内容アクセス権限を混同しない。結果不明を無変更と解釈しない。 |
| `RDL-UAT-006` | `UC-000061`、`UC-000060` | 実行時データと残存資源の保持・回復・清掃を選べる |
| `EST-UAT-007` | `UC-000028` | 入口を変えても同じ仕事を開始・継続できる |
| `EST-UAT-008` | `UC-000044` | 送信範囲と帰還結果の再利用可否を判断できる |
| `EST-UAT-009` | `UC-000049` | 切断後に新規実行せず同じ依頼へ戻れる |
| `EST-UAT-006` | `UC-000067`、`UC-000068` | 外部送信、拒否、取消および結果処置を判断できる |
| `ERP-UAT-007` | `UC-000062` | 実行記録の出所と欠測を理解して再利用可否を判断できる |
| `AUH-UAT-001` | `UC-000003`、`UC-000018` | 成果物の物語と図から意味と工程引継ぎを説明できる |

実利用確認の未実行は、UC定義の不採用やQuality設計不足を意味しない。ただし、実行前に利用者成果を`Passed`へ昇格してはならない。Local Itemで新しい不足を検出した場合は、Quality側で意味を補わず対象UXを再開する。

### 現行の共有利用・管理の検証接続と未接続条件

| 区分 | 件数・対象 | 処置 |
|---|---|---|
| 一部接続／残りOPEN | 旧UX-000058・旧UX-000059 | 旧版の項目は主表に示した範囲に限る。058の読み書きが異なる場合と拒否・確認不能・部分利用・非開示の全同時観測、059の明示確認がない場合、回復前後の全保持条件・旧セッションと認可の失効・不明時の元処置だけの再確認は未接続。旧鍵の結果を継承しない |
| 試験段階Coverage | IT／ST／UAT | 初回IT／ST／UAT項目へ定義接続、Not Run。既存UATや定義接続から実行充足を推定しない |

## 5. 未解決事項

品質分析担当は、第1章の採用済みUC73件に対する検証設計案と第3章の既存対応32件の差を次のように扱う。

- 未接続44件（既存対応なし又は分割後の再照合待ち）：UC-000001・UC-000002・UC-000004・UC-000005・UC-000006・UC-000007・UC-000008・UC-000009・UC-000010・UC-000011・UC-000012・UC-000013・UC-000014・UC-000015・UC-000016・UC-000019・UC-000022・UC-000024・UC-000027・UC-000029・UC-000032・UC-000033・UC-000035・UC-000036・UC-000037・UC-000038・UC-000041・UC-000042・UC-000045・UC-000047・UC-000051・UC-000052・UC-000053・UC-000054・UC-000056・UC-000058・UC-000064・UC-000065・UC-000066・UC-000069・UC-000070・UC-000071・UC-000072・UC-000073。
- 残る29件も旧検証項目との改定差は未確認。UC-000044の既存範囲は標準入出力のMCPとローカルHTTPの比較に限る。
- 既存の対応先と同じ目標を使える場合も、追加・変更した条件ごとに試験段階と項目を再照合するまで差分はOPEN

各定義の未確認事項は第1章の検証設計案の利用者評価での確認候補とし、要求や利用者の前提が変われば該当する工程へ戻す。
品質統合の担当が、現行UC定義を品質統合へ取り込むとき及び対象条件の変更時に、目標・試験段階・個別項目と未確認事項の処置を再照合する。
統合先と不足の解消は品質の決定権限者が判断し、未接続を試験の未実施や合格に読み替えない。

## 鍵の期限なし方針の接続 — 2026-10-11

期限なし方針の当時の導出（旧方式の履歴）（2026-10-11）: UC-000041から、期限なしと内容アクセス許可の違いを理解し、漏えい時に既存の明示失効・交換を選べる体験を確認する。既存QA-000007／RFD-UAT-007へ統合し、新Local ItemやUTを追加しない。更新項目の正式評価はNot Run、Source・Store・本番資格接続と新Evidenceは未成立。

## 前段の初回Host設定の追加導出 — 2026-10-11

以下の未定義OPENは分析段階の履歴。現在の定義接続は次節と主表を参照する。初回分析の限定Passを今回の定義レビューへ流用しない。

UC-000041の当時の正本から、初回設定の義務を追加導出する。これは通常鍵管理とは別の義務として分析した。現行の受入根拠ではない。既存185 Local Itemは定義済み集合の件数であり、初回設定の充足件数ではない。未定義の義務はOPENであり、定義済み項目の実行状態であるNot Runへ置き換えない。

| 観点 | 必要な確認 | 引渡し先・現在状態 |
|---|---|---|
| 工程固有の成立 | 初回利用者が表示名の入力、最初の管理者の鍵の受領、通常管理接続を完了できる体験を検証する。未初期化・既存・確認済み途中・観測不能を誤認せず、受け渡し不明と受領不明を区別して次の行動を理解できる。 | QA-000007候補／Definition・Local Item未接続OPEN |
| 正常・境界・準正常・異常・回復 | 管理状態と進行中初回記録の両方が未初期化と確認できた場合だけ開始する。欠落一件、読取り不能、破損、Lock使用中、既存ユーザー、部分状態、確認不能を未初期化へ畳まない。発行／記録不明では元試行だけ再観測し、発行・記録確定後の受け渡しまたは受領不明では作成済み管理者の既存Host指定交換へ別の明示操作として渡す。秘密再表示・自動再発行・自動再初期化を行わない。 | QA-000007候補／通常Host交換二操作への条件付き引渡し。初回設定を第三の回復操作にしない |
| 公開・権限境界 | 初回設定とその状態照会をMCPの一覧・Schema・登録・dispatchへ出さず、遠隔Workbenchも実行しない。追加認証、Repository登録・公開、内容権限の暗黙付与を追加しない。 | QA-000009候補／MCP負境界と状態照会非公開はDefinition・Local Item未接続OPEN |
| 試験段階 | ITは工程固有の情報・結果と処理境界、STは公開入口の成立と非公開境界、UATは利用者の理解・達成。UTを全Sourceへ機械追加しない。 | 必要段階の導出候補。Same／New／Mergeと項目数は次段階で確定 |
| 対象外・未評価 | 新しいStore・認可Framework、秘密の複製、暗黙登録・公開・内容付与を要求しない。初回Sourceに性能要求がないためPT／LTはN/A。Root準備の既知Filesystem EffectをEffect 0と表示しない | API・保存方式・Source／Test・実行・新Evidenceは未完了 |

差分はこのSourceに由来する1複合義務として数える。担当はQual-Lab、再評価契機は次段階のQA-000007／QA-000009定義更新。従来のLocal Item／Testから新義務を逆算せず、既存項目に同じ保証があるかを確認してから統合・分割・追加を決める。今回の分析は契約・品質の限定独立再レビュー済み、全重大度の残指摘0。初回義務の定義・実行や全体Quality Readyを示さない。

## 前回の鍵管理・認可契約の限定再導出 — 2026-10-11

以下の限定レビュー結果は初回Host設定の追加前の通常管理義務に限る。初回追加義務のDefinition接続・実行・完成の根拠にはしない。

上記の対象SourceからQA-000007へ義務を再導出した。MCP一覧・Schema・登録・dispatchの鍵操作非公開はQA-000009／EST-ST-015が所有する。通常発行・独立失効・交換を混同せず、交換4組の事前表示と3組だけの確認を維持する。新規・変更Local ItemはNot Runであり、旧Evidenceを新契約のPassへ流用しない。固定8操作の担当Roleは採用済みであり、今回の通常管理義務を再導出した。内容権限の具体語彙、具体API・Schema・Store、Source／Test／実行接続はOPEN。Profile管理のRoleは別途OPEN。

最新追加判断の検証義務は、上記の工程固有条件からQA-000007／RFD-IT-021（登録解除の保存・両読戻し）、RFD-ST-022（現在認可から結果表示まで）、RFD-IT-017／RFD-ST-016（元発行不明と別交換の相関）、RFD-UAT-007（結果と次の行動の理解）へ接続する。Architectureの純粋判定だけRFD-UT-020を維持し、全SourceへUTを追加しない。MCPではQA-000009／EST-IT-010が非鍵結果搬送、EST-ST-015が鍵操作・鍵回復参照を含む一覧／Schema／登録／dispatch非公開の負境界を所有する。185 Local Itemを増やさず、更新項目はNot Run・今回の契約・品質限定独立レビュー済み・残指摘0。RFD-UT-020だけSource／Test Symbol接続済みで、候補試験の局所実行は成功した。正式Local Item結果／Evidence評価はNot Runで、他ItemのSource／Test／実行／新Evidence接続とQuality全体完成は未成立。


## 初回Host設定のLocal Item接続 — 2026-10-11

| 引渡し先 | 定義接続 | 状態・限界 |
|---|---|---|
| QA-000007 | `RFD-IT-024`、`RFD-IT-025`、`RFD-ST-026`、`RFD-UAT-027` | Not Run。工程固有条件を保持し、ARCH以外へUTを追加しない |
| QA-000009 | EST-ST-015 | 初回設定と状態照会のMCP四面非公開をSame統合、Not Run |

前段の未接続差分は定義接続の範囲だけ解消した。Local Itemの具体的な刺激・観測・Oracle・終了後条件は各QA定義が所有する。初回4項目は既存通常管理項目の流用ではなく、同じ意味を工程ごとに重複発行しない。物理保存・受領・清掃の具体観測、Source／Test・実行・新EvidenceはOPEN。今回13文書の定義接続は契約・品質の限定独立レビュー済み・残指摘0であり、実装や全体品質の成立ではない。

DefinitionとDetailの現行Relation集合の照合は未完了である。Definition由来の成立条件とDetail由来の具体的観測条件の区別を、現在の接続先と再照合する。

初回義務は定義へ接続したが、実行Passとは区別する。

## Checklist

- [x] 対象工程の全Canonical IDを一件以上処置した
- [x] 各Source固有の成功、境界、失敗、Riskおよび観測不能を分析した
- [x] 表題や共通定型句ではなくSource固有の検証義務を記録した
- OPEN: 改定条件の統合時に元の条件との一致を再確認する — 意味の近い義務を統合してもSource固有条件を失っていない
- OPEN: 44件が未接続で残る29件にも未照合の条件がある — 各Sourceと検証目標、試験段階およびLocal Itemを接続した
- [x] 必要検証義務を既存Local ItemやTestから逆算していない
- OPEN: 対象IDの差は第5章で確認し、段階と関係の全件照合は品質統合時に行う — Required／Definedの集合差、Level不一致およびRelation不明を評価した
- OPEN: 各未確認事項と具体的な評価項目・上流再開条件の照合が残る — 上流の未確認事項をUAT、OPEN義務または上流再開へ処置した
- [x] 現行Source、TestまたはEvidenceから検証義務を逆算していない
- [x] 未解決事項、判断者および再評価契機を明示した
