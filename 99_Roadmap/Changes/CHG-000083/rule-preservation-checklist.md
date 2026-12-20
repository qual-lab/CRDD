# 規則の再編で失ってはいけない条件

規則29文書の389組の照合で「弱化注意」とした28文書121組を、再編後の規則と突き合わせるための確認票。
現行の不備を121件検出したという意味ではない。
調査時の改訂版 `19fdfad1e` の文書番号と先頭行で各組を識別する。
「元の組」は調査時の条文、文書名は作業中の版を開く。

- 各組の「照合する点」を手掛かりに元の条文を読み、条件・例外・確認時点・責任者と、条件を満たさないときの処置を確かめる
- 「反映先」には再編後の版と節を記す。共通規則に移した場合はその規則を使う側、複数に分けた場合はすべての反映先も記す
- 「結果・根拠」には、適用例・対象外・境界・情報不足で判断が変わらないかを確かめ、維持／要是正／判断待ちと根拠を記す
- 判断を変えるなら、条件を残したとは扱わず、差と影響を示して決定権限者の判断につなぐ
- 参照だけでは適用の要否や停止条件が分からない場合も要是正とする

### 再編時の照合基準

次の点は基準改訂版の文言をそのまま移さず、[是正内容](change.md#規則の調査と是正案)と各規則の採用版を確かめる。
以下は121組に追加する件数ではない。

- ①〜③：IDの発行単位とフォルダに使える位置を別々に照合する。品質分析の入力や局所キーの範囲を広げず、⑨の判断前に詳細の識別子を再分類しない
- ④：一つの文書を分割・統合しても、版と節ごとの効力を引き継ぐ
- ⑤⑦：事前に必要な検証と提供後の確認を分け、通常操作・設計判断・変更・リリースの記録先を混ぜない
- ⑥：登録前の権限確認を残し、既に実行根拠がある項目を未判断に戻さない
- ⑧：定義に体験の意味を残し、承認・レビュー・必要な伝播確認は同じ版と範囲の記録から確認できるようにする

---

<a id="keep-00"></a>

## [00_Overview.md](../../../00_Overview.md)（2組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [00:94](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/00_Overview.md#L94-L105) | 進捗の集約先へ設計判断まで移さない | 実装の近くに上流の判断を移さない | — | 未照合 |
| [00:331](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/00_Overview.md#L331-L364) | 影響の再評価と毎回の別監査を分ける | 53の要否評価へ案内、再評価・無効化も含む | — | 未照合 |

---

<a id="keep-01"></a>

## [01_Principles.md](../../../01_Principles.md)（3組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [01:67](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/01_Principles.md#L67-L115) | 許可内でも最小化、境界外は再識別も防ぐ | 許可内も最小限、境界外は抽象化し再識別を防ぐ | — | 未照合 |
| [01:314](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/01_Principles.md#L314-L373) | 完了報告から版・未検証範囲・学びの戻し先を追う | 版・未検証・学びの戻し先を示す | — | 未照合 |
| [01:505](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/01_Principles.md#L505-L531) | 対象リポジトリを特定できなければ書かない | 対象リポジトリ不明なら書き込まない | — | 未照合 |

---

<a id="keep-02"></a>

## [02_Terminology.md](../../../02_Terminology.md)（6組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [02:226](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/02_Terminology.md#L226-L273) | 遷移例で要求・仕様の採否や外部義務を変更しない | 要求と仕様の対象を分け、外部義務を上書きしない | — | 未照合 |
| [02:610](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/02_Terminology.md#L610-L658) | 受容後も再評価の契機を残す | 受容後の再評価も残す | — | 未照合 |
| [02:958](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/02_Terminology.md#L958-L1001) | 安全な修正を特定できなければ推測しない | 推測修正禁止、方針合意は再監査に代わらない | — | 未照合 |
| [02:1002](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/02_Terminology.md#L1002-L1143) | 集計による元項目の書換えを防ぐ | 集計で元の項目を更新しない | — | 未照合 |
| [02:1416](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/02_Terminology.md#L1416-L1444) | 採否と時期を併記する例を全件の必須値にしない | 両軸を使うときだけ採用済みと時期未定を組にする | — | 未照合 |
| [02:1445](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/02_Terminology.md#L1445-L1491) | 業務の障害・実行停止・監査不能で戻し先が違う | 作業の障害・実行停止・監査不能を区別 | — | 未照合 |

---

<a id="keep-03"></a>

## [03_Documentation.md](../../../03_Documentation.md)（8組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [03:123](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/03_Documentation.md#L123-L230) | 任意領域の強制と管理領域・一時領域の混同を防ぐ | 導入先に任意の領域を強制しない | — | 未照合 |
| [03:265](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/03_Documentation.md#L265-L283) | 台帳・網羅性・採否・現在地を別に確かめる | 台帳は登録と案内、網羅は先頭文書のChecklist、採否は個別成果物と変更記録、進捗は15 | — | 未照合 |
| [03:322](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/03_Documentation.md#L322-L402) | 定義自体から条件を読み取れるようにする | 定義の意味を出典だけに置かない | — | 未照合 |
| [03:403](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/03_Documentation.md#L403-L416) | 不採用の理由と下流での禁止を分ける | 不採用理由は分析でも可、下流での禁止は定義 | — | 未照合 |
| [03:514](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/03_Documentation.md#L514-L588) | 現行参照の更新と固定した過去の記録を区別 | 固定した過去の原記録を改変しない | — | 未照合 |
| [03:919](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/03_Documentation.md#L919-L1041) | 復元した理由を当時の記録と分ける | 復元と当時の記録を分離 | — | 未照合 |
| [03:1247](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/03_Documentation.md#L1247-L1287) | 分割しても固有の判断条件を本体に残す | 分割時も固有の条件を本体で読める | — | 未照合 |
| [03:1388](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/03_Documentation.md#L1388-L1463) | 必須図が作れなければ不足を示す | 固有の図と分岐は各工程、作成不能を隠さない | — | 未照合 |

---

<a id="keep-04"></a>

## [04_Agent_Organization.md](../../../04_Agent_Organization.md)（3組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [04:105](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/04_Agent_Organization.md#L105-L114) | 担当ごとの権限・未評価を復元できる記録 | 範囲・権限・未評価を再現できる | — | 未照合 |
| [04:143](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/04_Agent_Organization.md#L143-L158) | 認証と許可、指示と資料、送信後の検証限界を区別 | 指示と資料の分離、送信後の検証限界は04 | — | 未照合 |
| [04:243](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/04_Agent_Organization.md#L243-L276) | 参照しても元の節の効力を保つ | 元が原則か候補かを明記 | — | 未照合 |

---

<a id="keep-10"></a>

## [10_Agent.md](../../../10_Agent.md)（8組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [10:196](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/10_Agent.md#L196-L247) | 着手前にも残存・回復・観測不能を反証 | 着手前に残存・回復・観測不能の反例を照合 | — | 未照合 |
| [10:321](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/10_Agent.md#L321-L441) | 停止・取消と許可の失効・不明を区別し、安全に独立して続けられる許可範囲に限る | 失効時は停止、許可済みの作業は続ける | — | 未照合 |
| [10:442](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/10_Agent.md#L442-L562) | 必須未達を作業完了に換算しない | 必須未達を完了に換算しない | — | 未照合 |
| [10:824](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/10_Agent.md#L824-L865) | 例外を合格にもリスク受容にも流用しない | 例外は合格でもリスク受容でもない | — | 未照合 |
| [10:866](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/10_Agent.md#L866-L897) | 再評価・無効化でも要否を調べ、別実行と分ける | 要否と別実行を分け親が起動、不要の理由も残す | — | 未照合 |
| [10:898](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/10_Agent.md#L898-L959) | 機械結果を再利用するなら対象・版・検査条件が一致 | 重大危険や再開不能は全結果を待たず移送 | — | 未照合 |
| [10:978](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/10_Agent.md#L978-L1097) | 一監査でも複数箇所なら列挙、修正前に方針を再提示 | 単一監査でも複数箇所なら列挙 | — | 未照合 |
| [10:1098](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/10_Agent.md#L1098-L1177) | 既知範囲の見落としと新しい原因を分ける | 新規か既知範囲の漏れかを区別 | — | 未照合 |

---

<a id="keep-11"></a>

## [11_Skill.md](../../../11_Skill.md)（7組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [11:208](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/11_Skill.md#L208-L288) | 視覚上の違和感を調査の契機とし合否は別に判定 | 違和感は検討の契機、合否は担当側 | — | 未照合 |
| [11:289](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/11_Skill.md#L289-L320) | 境界外では内部資料を使わず戻ってから照合 | 境界外へ内部資料を渡さず内部で評価 | — | 未照合 |
| [11:321](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/11_Skill.md#L321-L350) | 実行状態と条件付きの報告・移送を区別 | 条件付き結果や移送を新状態にしない | — | 未照合 |
| [11:351](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/11_Skill.md#L351-L397) | 成果物への参照だけで実行状態を表さない | 成果物参照と実行状態を分ける | — | 未照合 |
| [11:402](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/11_Skill.md#L402-L430) | 再開前に入力版・未検証差分・残った作用を照合 | 入力版・未検証差分・残る作用を確認 | — | 未照合 |
| [11:511](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/11_Skill.md#L511-L523) | 反映未了で停止したときは通常完了にしない | 通常完了と分け、例外だけで未解決を消さない | — | 未照合 |
| [11:524](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/11_Skill.md#L524-L672) | 判断を独立して保留できる単位に分け、解消済みの重大事象も報告 | 独立して保留できる判断は分け、解消した重大事象も報告 | — | 未照合 |

---

<a id="keep-12"></a>

## [12_Change.md](../../../12_Change.md)（3組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [12:145](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/12_Change.md#L145-L157) | 通常操作と混ざる場合は規則等の変更分だけ追う | 混在は契約分だけ、不明なら確認 | — | 未照合 |
| [12:158](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/12_Change.md#L158-L170) | 作成時点の登録と終了時の更新は手動方式に限らない | 作成時の登録・元への参照・終了時の更新は12 | — | 未照合 |
| [12:335](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/12_Change.md#L335-L348) | 履歴の固定と現行の案内修正を分ける | 原記録の固定と案内の修正を別に扱う | — | 未照合 |

---

<a id="keep-13"></a>

## [13_Release.md](../../../13_Release.md)（2組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [13:100](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/13_Release.md#L100-L109) | 公開状態は一覧、版全体に独立した根拠が必要なときだけ別記 | 公開状態はリリース一覧、版別資料は必要時だけ | — | 未照合 |
| [13:110](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/13_Release.md#L110-L147) | 延期・除外と決定者を残し、告知が提供を兼ねても別判断 | 延期・除外と人の確認、告知が配布なら17とも接続 | — | 未照合 |

---

<a id="keep-14"></a>

## [14_Workflow.md](../../../14_Workflow.md)（2組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [14:65](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/14_Workflow.md#L65-L98) | 停止・失敗・切戻しの条件と再現の根拠を残す。毎回の恒久ログは必須でない | 毎回の恒久的なMarkdownログは求めない。必要な証跡は保存・参照 | — | 未照合 |
| [14:103](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/14_Workflow.md#L103-L133) | 非推奨と廃止を区別し後継があれば示す | 一件の完了では廃止しない。後継があれば案内 | — | 未照合 |

---

<a id="keep-15"></a>

## [15_Progress.md](../../../15_Progress.md)（7組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [15:35](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/15_Progress.md#L35-L59) | 報告が任意でも率で合否を決めない | 進捗報告なしでも率で合否を決めない | — | 未照合 |
| [15:60](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/15_Progress.md#L60-L75) | 進み具合と有用性を同じ尺度で比べない | 分母・比較条件・測定不能を示す | — | 未照合 |
| [15:140](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/15_Progress.md#L140-L233) | 意図的な休止と障害による停止を分ける | 意図的休止と阻害を分ける | — | 未照合 |
| [15:320](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/15_Progress.md#L320-L367) | AIが状態の前進・対象外・予測の前提を確定しない | 判定や元の状態を自動変更しない | — | 未照合 |
| [15:442](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/15_Progress.md#L442-L461) | 組の成立は両側で確認し、別々の率を平均しない | 両側成立の組を数え、平均しない | — | 未照合 |
| [15:462](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/15_Progress.md#L462-L495) | 同じ項目に複数回取り組んでも二重計上しない | 同じ項目を重ねて数えない | — | 未照合 |
| [15:496](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/15_Progress.md#L496-L558) | 全体の現在地と個別報告を分け、観測範囲と不明理由を残す | 所有・観測範囲だけ、識別不明は理由を残す | — | 未照合 |

---

<a id="keep-20"></a>

## [20_Roadmap.md](../../../20_Roadmap.md)（5組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [20:26](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/20_Roadmap.md#L26-L86) | 採用前の価値比較と実施順を別に決める | 未採用の評価と採用後の順序は別 | — | 未照合 |
| [20:87](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/20_Roadmap.md#L87-L130) | 手段を問わず検索・集約して元へ戻れること | 検索・集計・元への参照が必要 | — | 未照合 |
| [20:131](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/20_Roadmap.md#L131-L136) | 対応だけ追う不具合も実行根拠と参照を保持 | 内容は複製せず対応状態と実行根拠をたどる | — | 未照合 |
| [20:137](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/20_Roadmap.md#L137-L182) | 根拠のある作業に採否を再要求しない | 実行根拠確定済みは採否を再登録しない | — | 未照合 |
| [20:232](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/20_Roadmap.md#L232-L248) | 登録できない項目だけを止め、登録後も元へ参照を返す | 権限不足なら当該項目だけ登録待ち。登録後も参照を戻すまで経路は未完了 | — | 未照合 |

---

<a id="keep-16"></a>

## [16_Quality_Assurance.md](../../../16_Quality_Assurance.md)（5組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [16:178](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/16_Quality_Assurance.md#L178-L242) | 一経路の成功で別の利用先を代表しない | 全経路を個別の成功で代表させない | — | 未照合 |
| [16:243](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/16_Quality_Assurance.md#L243-L309) | 試験の呼称でなく実際に通った境界で判断 | 実際に観測した境界を残す | — | 未照合 |
| [16:310](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/16_Quality_Assurance.md#L310-L380) | 検証設計にも必要な独立性を確保 | 29による独立検証の設計を含む | — | 未照合 |
| [16:914](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/16_Quality_Assurance.md#L914-L967) | 目標値を全体の合否条件に変えない | 単体の分岐100%は一律の合否基準でない | — | 未照合 |
| [16:970](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/16_Quality_Assurance.md#L970-L1080) | 未読込み・除外の範囲を集計から消さない | 未読込み・除外を含め、一覧は評価の代替にしない | — | 未照合 |

---

<a id="keep-17"></a>

## [17_Communication.md](../../../17_Communication.md)（3組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [17:33](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/17_Communication.md#L33-L63) | 共通方針だけで発信用成果物を必須にしない | 方針だけで発信用の成果物を要求しない | — | 未照合 |
| [17:130](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/17_Communication.md#L130-L173) | 要約で保証を広げず、説得時の不利益・拒否の困難も調べる | 要約で保証を強めず操作画面は25 | — | 未照合 |
| [17:237](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/17_Communication.md#L237-L270) | 負担の異なる行動を率だけで比べない | 負担の違う反応を率だけで比較しない | — | 未照合 |

---

<a id="keep-18"></a>

## [18_Context_Dependency.md](../../../18_Context_Dependency.md)（4組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [18:31](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/18_Context_Dependency.md#L31-L66) | 物理配置ではなく基準の継承と成果物の依存を別に識別 | コピー・Gitの構成だけでは決めない | — | 未照合 |
| [18:67](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/18_Context_Dependency.md#L67-L71) | 独立利用先に提供元を数えない | 提供元を独立した利用先に数えない | — | 未照合 |
| [18:78](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/18_Context_Dependency.md#L78-L101) | 対象判定の不明と、適用対象の必須記録欠落を区別 | 対象か不明なら未評価、既知の対象は不足を補う | — | 未照合 |
| [18:102](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/18_Context_Dependency.md#L102-L142) | 固定できない版の取得点と変更検出 | 固定不能なら取得点と変更検出、競合は人へ | — | 未照合 |

---

<a id="keep-19"></a>

## [19_Maintenance.md](../../../19_Maintenance.md)（5組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [19:284](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/19_Maintenance.md#L284-L340) | 該当・非該当・境界・不明の例とひな型・準拠・移行を調べる | 四つの例、ひな型と準拠・移行の影響は19 | — | 未照合 |
| [19:341](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/19_Maintenance.md#L341-L419) | 失敗・回復を含め利用先まで確認し、統合を提供としない | 利用先と失敗経路、リリース待ちを区別 | — | 未照合 |
| [19:451](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/19_Maintenance.md#L451-L578) | 複合変更は最も重大な影響で判断 | 複合変更は最大影響を評価 | — | 未照合 |
| [19:604](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/19_Maintenance.md#L604-L617) | 署名対象・時点を照合し、版一致だけで権限や回復の確認を省かない | 鍵の非開示、権限・回復の変更は同一性だけで免除しない | — | 未照合 |
| [19:750](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/19_Maintenance.md#L750-L864) | 該当する移行対象の全数と残件、表明可能範囲を確かめる | 条件該当時の棚卸しと残件継承、準拠表明の制限 | — | 未照合 |

---

<a id="keep-21"></a>

## [21_Discovery.md](../../../21_Discovery.md)（5組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [21:145](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/21_Discovery.md#L145-L271) | 再構成した人の意図は反例と訂正を確認、一意の変換は除く | 再構成したら反例と修正を確かめ、一意な変換では聞き直さない | — | 未照合 |
| [21:689](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/21_Discovery.md#L689-L791) | 保留・対象外・登録待ちを分ける | 保留と対象外、登録待ちを区別 | — | 未照合 |
| [21:792](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/21_Discovery.md#L792-L851) | 既存の動作を本人のニーズとみなさない | 現行動作をそのまま要求にしない | — | 未照合 |
| [21:913](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/21_Discovery.md#L913-L955) | 業務フローを描けない理由と固有表現を残す | 使えない場合の理由も示す | — | 未照合 |
| [21:1027](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/21_Discovery.md#L1027-L1038) | 戦略の確定前から品質上の懸念を探す | 戦略未定でも候補を見渡す | — | 未照合 |

---

<a id="keep-22"></a>

## [22_UX.md](../../../22_UX.md)（4組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [22:36](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/22_UX.md#L36-L86) | 分析対象は同じ要求。参考資料や非発行理由で代替しない | 要求別の入力は同一要求、非発行理由は代替不可 | — | 未照合 |
| [22:146](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/22_UX.md#L146-L213) | 要求からの問いに答えるか、判断先へ理由と渡す | 現状理解だけで体験を確定しない | — | 未照合 |
| [22:433](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/22_UX.md#L433-L528) | 横断図で個別の提供責務を代替しない | 体験マップで定義を代用しない | — | 未照合 |
| [22:529](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/22_UX.md#L529-L578) | 利用者像と場面の組を照合し、未確認を除外しない | 未確認を対象外にしない | — | 未照合 |

---

<a id="keep-23"></a>

## [23_IA.md](../../../23_IA.md)（2組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [23:220](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/23_IA.md#L220-L271) | 両側へ渡す原則と片側が未評価の場合を区別 | 通常は両側、片側の未評価を示す | — | 未照合 |
| [23:383](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/23_IA.md#L383-L478) | 可視性・情報の寿命・同期時の権限差を照合 | 可視性の義務は23、表示方法は25、権限差・表示条件・同期は25と26で照合 | — | 未照合 |

---

<a id="keep-24"></a>

## [24_UI_Behavior_Specification.md](../../../24_UI_Behavior_Specification.md)（4組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [24:136](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/24_UI_Behavior_Specification.md#L136-L139) | 両側の率の平均で組の成立を代用しない | 両側の平均で代用しない | — | 未照合 |
| [24:140](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/24_UI_Behavior_Specification.md#L140-L167) | 対応図の作成不能は対象外でない | 作成不能と非該当を区別 | — | 未照合 |
| [24:321](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/24_UI_Behavior_Specification.md#L321-L373) | 非同期の成功の先取りや同意撤回後の継続を防ぐ | 成功の先取りと撤回後の継続を防ぐ | — | 未照合 |
| [24:374](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/24_UI_Behavior_Specification.md#L374-L420) | 模擬と実際の状態を分け、読取りでも鮮度を照合 | 模擬で完了にせず読取でも鮮度を照合 | — | 未照合 |

---

<a id="keep-25"></a>

## [25_UI.md](../../../25_UI.md)（5組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [25:130](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/25_UI.md#L130-L137) | 単独の確認結果で対応完了としない | 単独成立と移行待ちの区別は25 | — | 未照合 |
| [25:138](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/25_UI.md#L138-L196) | 障害時の切替と利用環境の差を追う | 対象環境と障害時の切替を追う | — | 未照合 |
| [25:520](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/25_UI.md#L520-L608) | 素材の由来・利用範囲と同意変更時の表示 | 由来と利用範囲、同意変更時の表示 | — | 未照合 |
| [25:609](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/25_UI.md#L609-L717) | 見本の承認は詳細確定ではない | 見本の承認だけで詳細を確定しない | — | 未照合 |
| [25:718](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/25_UI.md#L718-L759) | 拡大・狭幅での観測不能と不成立を区別 | 観測不能と失敗、リスク受容を区別 | — | 未照合 |

---

<a id="keep-26"></a>

## [26_Behavior_Specification.md](../../../26_Behavior_Specification.md)（5組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [26:218](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/26_Behavior_Specification.md#L218-L236) | 代替契約や通知が必要になる理由を残す | 231–233の代替契約・通知・理由は維持 | — | 未照合 |
| [26:281](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/26_Behavior_Specification.md#L281-L314) | 不在・空・不要・結果不明が同じ応答に見えないか | 不在・空・不要・結果不明を必要に応じ区別 | — | 未照合 |
| [26:315](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/26_Behavior_Specification.md#L315-L355) | 撤回後の既発生の作用、代替入力の権限・補償の差 | 同意撤回時の停止・既発生の作用・巻戻し・補償の可否を区別。代替入力でも同等の権限確認・検証・回復、差があれば理由と影響を示す | — | 未照合 |
| [26:433](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/26_Behavior_Specification.md#L433-L468) | 内部処理だけを独立の契約にしない | 単なる内部手順を別の契約にしない | — | 未照合 |
| [26:469](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/26_Behavior_Specification.md#L469-L497) | 不明を知らせる条件、画面なしの場合の理由と代替 | 認識が必要な不明は表示対象、直接画面なしは理由と代替 | — | 未照合 |

---

<a id="keep-27"></a>

## [27_Architecture.md](../../../27_Architecture.md)（6組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [27:39](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/27_Architecture.md#L39-L89) | UI・SPECを別々に分析。詳細や要求で代用しない | 25・26の定義を別々に分析、詳細で不足を補わない | — | 未照合 |
| [27:138](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/27_Architecture.md#L138-L209) | 図をまたぐ対象の同一性と意味のある順序 | 意味のある順序と同一の識別を追える | — | 未照合 |
| [27:318](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/27_Architecture.md#L318-L361) | 権限・結果・回復参照を同じ対象のまま受け手まで追う | 権限や回復参照を受け手まで照合 | — | 未照合 |
| [27:497](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/27_Architecture.md#L497-L528) | 部分成功を全体に拡張せず、局所変換には過剰適用しない | 一意な局所変換に全体契約を強制しない | — | 未照合 |
| [27:529](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/27_Architecture.md#L529-L571) | 不存在と観測不能、回復対象確定の前後を区別 | 観測不能と不存在、回復識別の確定前後を区別 | — | 未照合 |
| [27:572](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/27_Architecture.md#L572-L639) | 旧保証・利用先・診断・移行順・復旧の対応 | 旧保証と利用先、移行順・復旧を接続 | — | 未照合 |

---

<a id="keep-28"></a>

## [28_Implementation.md](../../../28_Implementation.md)（4組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [28:157](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/28_Implementation.md#L157-L175) | ビルド・静的確認・試験と独立検証の開始条件を残す | 168–172のビルド・静的確認・試験と29の入口を保持 | — | 未照合 |
| [28:268](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/28_Implementation.md#L268-L297) | 代役だけで本番の接続や資源の解放を証明しない | 手製の結果だけで本番接続を証明しない | — | 未照合 |
| [28:298](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/28_Implementation.md#L298-L322) | 切戻し不能の受容は人へ | 切戻し不能の判断は人へ | — | 未照合 |
| [28:346](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/28_Implementation.md#L346-L347) | 閾値を共用しても分母・除外・代替の説明は実装へ | 分母・除外・未達と代替の説明は28 | — | 未照合 |

---

<a id="keep-29"></a>

## [29_Verification.md](../../../29_Verification.md)（3組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [29:237](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/29_Verification.md#L237-L293) | 小規模・低リスクの例外を高リスクへ広げない | 小規模低リスクの例外を高リスクへ広げない | — | 未照合 |
| [29:294](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/29_Verification.md#L294-L295) | 分岐の達成率は要求の網羅率ではない | 100%でも要求網羅ではない | — | 未照合 |
| [29:471](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/29_Verification.md#L471-L529) | 環境による停止と条件の未達は別 | 停止と不成立を区別 | — | 未照合 |

---

<a id="keep-51"></a>

## [51_Document_Audit.md](../../../51_Document_Audit.md)（6組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [51:75](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/51_Document_Audit.md#L75-L90) | 統合後の版と確認済みの全差分・先頭表示を照合 | 全差分・先頭表示・統合後の同一性を確認 | — | 未照合 |
| [51:150](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/51_Document_Audit.md#L150-L201) | 一意な修正と人に委ねる判断を分ける | 安全な一意修正と人の判断を区別 | — | 未照合 |
| [51:202](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/51_Document_Audit.md#L202-L228) | 省略表示でも版と残る条件を特定 | 表示を縮めても対象版・残存条件を落とさない | — | 未照合 |
| [51:260](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/51_Document_Audit.md#L260-L324) | 連動項目の組と原記録の表示例外を確認 | 連動する結果だけを組で確認、原記録の表示例外を保持 | — | 未照合 |
| [51:462](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/51_Document_Audit.md#L462-L530) | 監査の実施完了は対象の合格でない | 実施完了と対象合格は別 | — | 未照合 |
| [51:531](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/51_Document_Audit.md#L531-L568) | 監査者は直接編集せず親へ返し、修正版を再評価 | 51は読取り専用、文書固有の再評価を残す | — | 未照合 |

---

<a id="keep-52"></a>

## [52_Conformance_Audit.md](../../../52_Conformance_Audit.md)（3組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [52:205](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/52_Conformance_Audit.md#L205-L245) | 登録簿の存在と個々の未完了の捕捉を別々に確認 | 一つの一覧があっても当期に終える項目を漏らさない | — | 未照合 |
| [52:397](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/52_Conformance_Audit.md#L397-L432) | 質問という名でも重大な停止条件を免除しない | 質問の表示名で免除せず、重大な停止は即時 | — | 未照合 |
| [52:597](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/52_Conformance_Audit.md#L597-L683) | 他の監査による修正でも既存表明への影響を再評価 | 他の監査で修正した後も根拠・既存表明を見直す | — | 未照合 |

---

<a id="keep-53"></a>

## [53_Gap_Impact_Audit.md](../../../53_Gap_Impact_Audit.md)（1組）

| 元の組 | 照合する点 | 残す条件 | 反映先 | 結果・根拠 |
|---|---|---|---|---|
| [53:206](https://github.com/qual-lab/CRDD/blob/19fdfad1e888c37d2d63bdb3c83c8f59e9660e72/53_Gap_Impact_Audit.md#L206-L213) | 新しい関係が判明したら局所確認から広げ直す | 新しい関係や不明点が出れば広げ直し、再監査は省かない | — | 未照合 |
