# IA分析: リモートで情報と結果へ戻る

成果物種別: IA分析
分析対象: [UX-000115](../../../02_UX/Definitions/UX-000115/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 共有環境の情報や作業が必要になる | K001 | 共有先と本人確認の方法 |
| 依頼の処置を確認したい、または応答が途切れる | K007 | 元の依頼の手掛かりと今の本人 |
| 外部ツールで受け付けた依頼を同じ経路で確かめ直す | K008 | 受付の根拠・元の依頼と対象・現在の照会権限 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 本人と接続先 | [IA-020123](../../Definitions/IA-020123/ia_definition.md)<br>[IA-020138](../../Definitions/IA-020138/ia_definition.md) | 本人が利用資格を提示 | UC-000050 |
| K002 | 登録と現在の権限 | [IA-020129](../../Definitions/IA-020129/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 管理者の設定と本人の範囲を照合 | UC-000050 |
| K003 | 閲覧対象と開示範囲 | [IA-020035](../../Definitions/IA-020035/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 利用者が出所を確認 | UC-000050 |
| K004 | 仕事と依頼の手掛かり | [IA-020080](../../Definitions/IA-020080/ia_definition.md)<br>[IA-020082](../../Definitions/IA-020082/ia_definition.md) | 依頼者が対象を指定 | UC-000044 |
| K005 | 受付・継続許可と実作用 | [IA-020083](../../Definitions/IA-020083/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md)<br>[IA-020090](../../Definitions/IA-020090/ia_definition.md) | 実行役が失効時に取消を要求し結果の公開を停止 | UC-000050<br>UC-000044 |
| K006 | 応答と受領範囲 | [IA-020097](../../Definitions/IA-020097/ia_definition.md) | 利用者が到着を確認 | UC-000044 |
| K007 | 照会時の本人と許可 | [IA-020081](../../Definitions/IA-020081/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 本人が再接続 | UC-000049<br>UC-000050 |
| K008 | 受付を特定する根拠と、同じ依頼の確認済みの結果 | [IA-020081](../../Definitions/IA-020081/ia_definition.md)<br>[IA-020083](../../Definitions/IA-020083/ia_definition.md)<br>[IA-020080](../../Definitions/IA-020080/ia_definition.md)<br>[IA-020095](../../Definitions/IA-020095/ia_definition.md) | 外部ツールも実際に受付を引き受けた経路だけで、同じ依頼元・対象・現在権限を照合して確認範囲を更新する | UC-000049<br>UC-000050 |
| K009 | 結果と残る処置 | [IA-020095](../../Definitions/IA-020095/ia_definition.md)<br>[IA-020096](../../Definitions/IA-020096/ia_definition.md)<br>[IA-020097](../../Definitions/IA-020097/ia_definition.md) | 利用者が確度を判別 | UC-000048<br>UC-000049 |
| K010 | 戻った情報と根拠 | [IA-020030](../../Definitions/IA-020030/ia_definition.md)<br>[IA-020097](../../Definitions/IA-020097/ia_definition.md) | 委任元が版を照合 | UC-000044 |
| K011 | 作業と試行の進行 | [IA-020086](../../Definitions/IA-020086/ia_definition.md)<br>[IA-020089](../../Definitions/IA-020089/ia_definition.md) | 担当が観測点を更新 | UC-000046 |
| K012 | 受付結果・送信範囲・実際の作用と許可 | [IA-020025](../../Definitions/IA-020025/ia_definition.md)<br>[IA-020029](../../Definitions/IA-020029/ia_definition.md)<br>[IA-020083](../../Definitions/IA-020083/ia_definition.md)<br>[IA-020030](../../Definitions/IA-020030/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md) | 依頼者が必要性を再評価 | UC-000049 |
| K013 | 照会履歴と不明点 | [IA-020081](../../Definitions/IA-020081/ia_definition.md) | 利用者が結果を再照会 | UC-000049 |
| K014 | 元の処置と回復先 | [IA-020108](../../Definitions/IA-020108/ia_definition.md) | 運用担当が回復を記録 | UC-000048 |

---

## 情報の引き継ぎと連続性

K001〜K003・K007〜K008：共有ツールへの再接続時は本人・権限、共有先、元の依頼を再確認する。

接点を替えるときの確認：K007 切断前の依頼を特定し、復帰先で本人と現在の資格を再確認する。接続成功だけでは再実行しない。

共有画面・MCP・元の会話のどこからでも同じ依頼を照合する。番号未着でも本人と仕事を手掛かりにし、権限を失った後は結果の存在と開示可否を分ける。

[ドメイン理解：委任・引き継ぎ](../../../01_Discovery/02_Domain_Understanding.md#delegation-and-handoff)と照合し、実施を任せた範囲と、成果を受け入れる権限を区別する。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→K001 | 対象の共有先 | 本人資格 | 旧資格の流用 |
| K002→UX-000116/K001 | 開示可能な不備 | 管理の権限 | 無制限に開示 |
| K002→K003 | 読める対象 | 閲覧範囲 | 書込も可能 |
| K002→停止 | 確認できた範囲 | 本人の現在の許可 | 不明でも依頼可能 |
| K002→K004 | 操作対象 | 実行許可 | 閲覧権限で実行 |
| K003→UX-000108/K001 | 閲覧対象 | 案件の時点 | 別の案件を表示 |
| K005→K006 | ログアウト時の既開始処理 | 新規利用の停止と結果の開示範囲 | ログアウトで処理も終了 |
| K005→K006 | 継続権限の失効と取消要求 | 公開停止と処理の実際の停止 | 取消要求で回復済み |
| K005→停止 | 権限を確認できない処置 | 新規処置・結果公開の停止 | 不明でも権限あり |
| K006→K007 | 送った依頼 | 応答の到着範囲 | 未実行 |
| K006→K009 | 応答と対象版 | 実際の処理結果 | 届けば成功 |
| K007→停止 | 依頼の照合材料 | 現在の本人と照会権限 | 以前の権限で開示 |
| K009→K011 | 受付済みの依頼 | 作業の進行 | 受領済み |
| K009→K012 | 未受付の根拠 | 送信実績 | 未送信 |
| K009→K013 | 確定できない点 | 照会範囲 | 再依頼可 |
| K009→K010 | 受領した結果 | 版と使える範囲 | 採用済み |
| K009→K014 | 失敗した処置 | 回復する権限 | 全件やり直し |
| K009→停止 | 判明した作用 | 引き継ぐ相手 | 残件なし |
| K010→UX-000114/K005 | 成果の版 | 独立確認結果 | 受領で採用 |
| K010→UX-000121/K005 | 受け取った出所 | 利用許可 | 未検証の根拠を採用 |
| K011→UX-000114/K005 | 受付済みの依頼 | 進行状況 | 完了と扱う |
| K011→UX-000114/K010 | 取消対象 | 現在の操作範囲 | 取消権限を推測 |
| K012→K002 | 元の対象 | 現在の許可 | 自動的に再実行 |
| K012→UX-000121/K007 | 共有側の受付結果と同一送信の対象・版・範囲 | 外部への発行有無と結果。不明なら照会を続け、新規送信・再送は止める | 二重送信 |
| K013→K008 | 依頼の手掛かり | 照会結果 | 別依頼を照会 |
| K014→UX-000117/K007 | 同じ処置と停止点 | 回復結果と再照会 | 別の仕事を再開 |
| K014→K007 | 回復後の処置 | 元の受付と結果 | 再依頼が必要 |

---

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [13](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-13)・UX-000115/K002 | AIツール・再接続先の許可範囲を確認する | [IA-020047](../../Definitions/IA-020047/ia_definition.md) 参照 | [IA-020025](../../Definitions/IA-020025/ia_definition.md)・[IA-020129](../../Definitions/IA-020129/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 許可されない対象の識別情報を返さない。 対象を確認できなければ内容や存在を返さない。画面でも同じ境界。 |
| [19](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-19)・UX-000115/K008 | 外部ツール・切断した依頼の受付と結果を再照会する | [IA-020080](../../Definitions/IA-020080/ia_definition.md)・[IA-020083](../../Definitions/IA-020083/ia_definition.md)・[IA-020095](../../Definitions/IA-020095/ia_definition.md) 参照 | [IA-020025](../../Definitions/IA-020025/ia_definition.md)・[IA-020094](../../Definitions/IA-020094/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 受付を照合できる場合だけ。再実行権限を含まない。 応答がなくても同じ依頼に戻る。取消・再作成しない。 |

利用範囲の判断：K008で本人と権限を照合して受付を調べ、K009で再試行・回復を判断する。K004の人（CH-000003）は[IA-020082 依頼の内容](../../Definitions/IA-020082/ia_definition.md#利用範囲)を参照、K008のAIツール（CH-000006）は[IA-020080 作業の依頼（Request）](../../Definitions/IA-020080/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000004](../CH-000004/ia_analysis.md)、[CH-000006](../CH-000006/ia_analysis.md)、[CH-000003](../CH-000003/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-020123](../../Definitions/IA-020123/ia_definition.md)<br>[IA-020138](../../Definitions/IA-020138/ia_definition.md) | 利用 | 切断前と同じ利用者と接続先かを確かめる |
| K002 | [IA-020129](../../Definitions/IA-020129/ia_definition.md) | 利用 | 登録済みでも権限が変わっていないか調べる |
| K002 | [IA-020130](../../Definitions/IA-020130/ia_definition.md) | 拡張 | 登録済みでも権限が変わっていないか調べる |
| K003 | [IA-020035](../../Definitions/IA-020035/ia_definition.md) | 利用 | 閲覧できない対象の存在を漏らさない |
| K003 | [IA-020130](../../Definitions/IA-020130/ia_definition.md) | 拡張 | 閲覧できない対象の存在を漏らさない |
| K004 | [IA-020080](../../Definitions/IA-020080/ia_definition.md) | 拡張 | 元の仕事から以前の依頼を特定する |
| K004 | [IA-020082](../../Definitions/IA-020082/ia_definition.md) | 利用 | 元の仕事から以前の依頼を特定する |
| K005 | [IA-020083](../../Definitions/IA-020083/ia_definition.md)<br>[IA-020090](../../Definitions/IA-020090/ia_definition.md) | 利用 | 受け付けた範囲と実際の変更を区別する |
| K005 | [IA-020094](../../Definitions/IA-020094/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 拡張 | 受け付けた範囲と実際の変更を区別する |
| K006 | [IA-020097](../../Definitions/IA-020097/ia_definition.md) | 利用 | 一部の応答を全件の受領としない |
| K007 | [IA-020081](../../Definitions/IA-020081/ia_definition.md) | 新設 | 再接続後の権限で照会範囲を絞る |
| K007 | [IA-020130](../../Definitions/IA-020130/ia_definition.md) | 拡張 | 再接続後の権限で照会範囲を絞る |
| K008 | [IA-020081](../../Definitions/IA-020081/ia_definition.md) | 新設 | 受付が不明なまま再依頼しない |
| K008 | [IA-020083](../../Definitions/IA-020083/ia_definition.md) | 利用 | 受付が不明なまま再依頼しない |
| K008 | [IA-020080](../../Definitions/IA-020080/ia_definition.md)<br>[IA-020095](../../Definitions/IA-020095/ia_definition.md) | 利用 | 外部ツールからの照会後も同じ依頼と結果を結ぶ。元の受付や許可を確かめられなければ詳細を明かさず、取消や再発行もしない。 |
| K009 | [IA-020095](../../Definitions/IA-020095/ia_definition.md) | 拡張 | 残った処置を結果ごとに追う |
| K009 | [IA-020096](../../Definitions/IA-020096/ia_definition.md) | 新設 | 残った処置を結果ごとに追う |
| K009 | [IA-020097](../../Definitions/IA-020097/ia_definition.md) | 拡張 | 残った処置を結果ごとに追う |
| K010 | [IA-020030](../../Definitions/IA-020030/ia_definition.md)<br>[IA-020097](../../Definitions/IA-020097/ia_definition.md) | 利用 | 受け取った情報の版を元の仕事と照合する |
| K011 | [IA-020086](../../Definitions/IA-020086/ia_definition.md)<br>[IA-020089](../../Definitions/IA-020089/ia_definition.md) | 利用 | 作業が同じでも試行を区別する |
| K012 | [IA-020025](../../Definitions/IA-020025/ia_definition.md)<br>[IA-020029](../../Definitions/IA-020029/ia_definition.md) | 利用 | 確認できた作用だけを許可範囲と比べる |
| K012 | [IA-020083](../../Definitions/IA-020083/ia_definition.md)<br>[IA-020030](../../Definitions/IA-020030/ia_definition.md) | 利用 | 確認できた作用だけを許可範囲と比べる |
| K012 | [IA-020094](../../Definitions/IA-020094/ia_definition.md) | 拡張 | 確認できた作用だけを許可範囲と比べる |
| K013 | [IA-020081](../../Definitions/IA-020081/ia_definition.md) | 新設 | 照会しても分からない点を未実行と扱わない |
| K014 | [IA-020108](../../Definitions/IA-020108/ia_definition.md) | 利用 | 同じ処置の回復先へ戻る |
| 依頼の受付と結果の受領・本人の同意と操作の許可 | [LIF-020010/K001](../../Definitions/LIF-020010/lif_definition.md#lif-020010-k001)<br>[LIF-020010/K002](../../Definitions/LIF-020010/lif_definition.md#lif-020010-k002)<br>[LIF-020002/K002](../../Definitions/LIF-020002/lif_definition.md#lif-020002-k002) | 利用 | 受付、受領、現在の照会許可を独立して確かめる |
| 一回の試行 | [LIF-020011/K004](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k004) | 利用 | 一回の終了と作業全体の終了を分け、再照会で回次を増やさない |
| 切断・失効後の照会 | [LIF-020011/K001](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k001)<br>[LIF-020011/K003](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k003)<br>[LIF-020006/K001](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k001)<br>[LIF-020006/K002](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k002)<br>[LIF-020016/K003](../../Definitions/LIF-020016/lif_definition.md#lif-020016-k003) | 利用 | 資格の終了は作業停止の証明にならず、取消結果・既発生の作用・回復を別に追う |
| UX-000115 | [REL-020020](../../Definitions/REL-020020/rel_definition.md) | 利用 | 受け取った結果を今回の条件と照合する。不足した分だけを依頼し直せる。 |
| UX-000115 | [REL-020019](../../Definitions/REL-020019/rel_definition.md) | 利用 | 切断前の依頼に戻って受付を調べる。切断前の会話を起点に仕事を続けられる。 |

照合する情報マップ：[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　応答断の前の依頼と再接続後の受付・作用・受領を結べるか。

後続の照合：UIでは「依頼の受付と結果の受領」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

未解決事項：なし

---

## Checklist

- [x] 同じIDのUX定義と各段階が参照するUC定義を確認した
- [x] すべての利用場面と直接開始の前提を確認した
- [x] 全段階の情報型と成果の対応を確認した
- [x] 情報の発生元、更新主体、状態の変化を確認した
- [x] 担当・接点を替えても同じ対象と版を見分けられる
- [x] 分岐・合流・失敗・取消・中断と終了の条件を確認した
- [x] 別の流れへの引き継ぎと復帰先で必要な情報を照合した
- [x] 反映先・処置と関係図で確かめる問いを示した
- [x] 必要な設計への反映と未決事項の解消を確認した
