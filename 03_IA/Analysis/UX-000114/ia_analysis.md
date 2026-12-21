# IA分析: 対話と構築を往復する

成果物種別: IA分析
分析対象: [UX-000114](../../../02_UX/Definitions/UX-000114/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| AIに任せる仕事と目的がある | K001 | 目的と受入条件 |
| 委任済みの仕事の進み具合や結果を知りたい | K005 | 依頼の手掛かりと現在の閲覧範囲 |
| 対象の依頼を特定でき、取消を求めたい | K010 | 対象の依頼と取消可能範囲 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 目的・受入条件・依頼 | [IA-020077](../../Definitions/IA-020077/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020079](../../Definitions/IA-020079/ia_definition.md)<br>[IA-020074](../../Definitions/IA-020074/ia_definition.md)<br>[IA-020080](../../Definitions/IA-020080/ia_definition.md)<br>[IA-020082](../../Definitions/IA-020082/ia_definition.md) | 依頼者が範囲を指定 | UC-000043<br>UC-000040 |
| K002 | 案件と基点 | [IA-020032](../../Definitions/IA-020032/ia_definition.md)<br>[IA-020050](../../Definitions/IA-020050/ia_definition.md) | 担当が対象を検証 | UC-000044<br>UC-000031 |
| K003 | 作業と依存先 | [IA-020086](../../Definitions/IA-020086/ia_definition.md)<br>[IA-020085](../../Definitions/IA-020085/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020014](../../Definitions/IA-020014/ia_definition.md) | 調整役が分担を決定 | UC-000025<br>UC-000045<br>UC-000044 |
| K004 | 役別の許可と渡した情報 | [IA-020025](../../Definitions/IA-020025/ia_definition.md)<br>[IA-020030](../../Definitions/IA-020030/ia_definition.md) | 委任元が投影範囲を限定 | UC-000045 |
| K005 | 依頼の照会と進行 | [IA-020081](../../Definitions/IA-020081/ia_definition.md)<br>[IA-020086](../../Definitions/IA-020086/ia_definition.md) | 依頼者が観測点を照合 | UC-000046<br>UC-000044 |
| K006 | 成果版と確認範囲 | [IA-000089](../../Definitions/IA-000089/ia_definition.md)<br>[IA-000091](../../Definitions/IA-000091/ia_definition.md) | 独立確認者が評価 | UC-000045 |
| K007 | 受け取った成果の版と受入条件 | [IA-000127](../../Definitions/IA-000127/ia_definition.md)<br>[IA-000129](../../Definitions/IA-000129/ia_definition.md)<br>[IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020045](../../Definitions/IA-020045/ia_definition.md)<br>[IA-020096](../../Definitions/IA-020096/ia_definition.md)<br>[IA-020097](../../Definitions/IA-020097/ia_definition.md)<br>[IA-000130](../../Definitions/IA-000130/ia_definition.md) | 委任元が条件ごとに照合 | UC-000047<br>UC-000043<br>UC-000045<br>UC-000044<br>UC-000031 |
| K008 | 残る問いと止めた範囲 | [IA-000127](../../Definitions/IA-000127/ia_definition.md)<br>[IA-000129](../../Definitions/IA-000129/ia_definition.md)<br>[IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020045](../../Definitions/IA-020045/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md) | 実行役が回答待ちを通知 | UC-000046<br>UC-000042 |
| K009 | 担当・停止段階・再開条件と続行範囲 | [IA-020014](../../Definitions/IA-020014/ia_definition.md)<br>[IA-020086](../../Definitions/IA-020086/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md)<br>[IA-020121](../../Definitions/IA-020121/ia_definition.md)<br>[IA-020122](../../Definitions/IA-020122/ia_definition.md) | 取りまとめ役が担当の不在と基盤障害を区別 | UC-000048<br>UC-000045 |
| K010 | 取消対象と停止実績 | [IA-020090](../../Definitions/IA-020090/ia_definition.md)<br>[IA-020092](../../Definitions/IA-020092/ia_definition.md) | 依頼者が残る作用を確認 | UC-000046<br>UC-000044 |
| K011 | 既知の結果と回復範囲 | [IA-020095](../../Definitions/IA-020095/ia_definition.md)<br>[IA-020108](../../Definitions/IA-020108/ia_definition.md) | 担当が残件を確認 | UC-000048<br>UC-000049 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K007 依頼と試行を保って記録を読む。担当が交代しても判断待ちの役を確かめ、結果未着なら同じ依頼の照会に戻る。

チャットAIからの開始・照会・取消では会話と許可した対象を同じ依頼に結ぶ。受入時は独立確認の対象版と到着した版を照合する。

[ドメイン理解：委任・引き継ぎ](../../../01_Discovery/02_Domain_Understanding.md#delegation-and-handoff)と照合し、実施を任せた範囲と、成果を受け入れる権限を区別する。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→停止 | 同名の候補 | 確認済みの基点 | 別件で着手 |
| K002→K003 | 確認した案件 | 分担範囲 | 別の案件に委任 |
| K005→K006 | 未確認の版 | 独立した担当 | 作成者の申告を採用 |
| K005→K007 | 独立確認済みの版 | 到着版の一致 | 確認を省略 |
| K005→K008 | 未回答の問い | 停止する処置 | 全件停止 |
| K005→K009 | 進めない担当と段階 | 再開条件 | 自動で代役を指名 |
| K005→K010 | 依頼の手掛かり | 取消の許可 | 別の依頼を停止 |
| K005→K011 | 残る処置 | 最後の応答 | 結果消失 |
| K006→K006 | 指摘と是正版 | 独立再確認 | 旧版の結果を流用 |
| K006→K007 | 確認版と範囲 | 受入条件 | 確認で採用 |
| K007→UX-000117/K012 | 後片付け対象 | 回復への依存 | 必要な根拠を削除 |
| K008→UX-000113/K003 | 元の問いと依頼 | 回答の効力 | 別の依頼を再開 |
| K008→K005 | 同じ問いと回答 | 再開可否 | 別件を再開 |
| K009→K004 | 試行と停止点 | 着手条件 | 二重実行 |
| K009→K006 | 是正版 | 指摘と再確認範囲 | 旧版を採用 |
| K009→K010 | 進行中の作用 | 取消範囲 | 保留を完了 |
| K009→停止 | 保留または中止の判断 | 未解決の作用 | 完了扱い |
| K010→K005 | 取消の受付 | 実際の停止 | 作用の見落とし |
| K010→K011 | 停止後の残存 | 回復の要否 | 取消で全て解消 |
| K011→K006 | 到着した版 | 確認結果 | 実行成功を採用 |
| K011→UX-000115/K007 | 最終観測点 | 元の受付 | 新しく依頼 |
| K011→UX-000117/K007 | 元の処置 | 残る作用と回復権限 | 未実行とする |
| K011→K005 | 元の受付状況 | 現在の許可 | 新しい依頼で再開 |

---

## 情報設計への反映

利用範囲の判断：K007の会話では、結果の戻り先・届いた版・条件ごとの達成を分ける。K007の完了を判断する人（CH-000002）は[IA-000127 完了報告](../../Definitions/IA-000127/ia_definition.md#利用範囲)を参照、K009の再開を決める人（CH-000004）は[IA-020080 作業の依頼（Request）](../../Definitions/IA-020080/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000003](../CH-000003/ia_analysis.md)、[CH-000004](../CH-000004/ia_analysis.md)、[CH-000002](../CH-000002/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-020074](../../Definitions/IA-020074/ia_definition.md) | 利用 | 作業分解の前に依頼から目標と受入条件を確認する |
| K001 | [IA-020080](../../Definitions/IA-020080/ia_definition.md)<br>[IA-020082](../../Definitions/IA-020082/ia_definition.md) | 拡張 | 作業分解の前に依頼から目標と受入条件を確認する |
| K002 | [IA-020032](../../Definitions/IA-020032/ia_definition.md)<br>[IA-020050](../../Definitions/IA-020050/ia_definition.md) | 利用 | 依頼先と操作対象の取り違えを防ぐ |
| K003 | [IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020014](../../Definitions/IA-020014/ia_definition.md) | 利用 | 先行作業の未完了と担当の遅れを分ける |
| K004 | [IA-020025](../../Definitions/IA-020025/ia_definition.md)<br>[IA-020030](../../Definitions/IA-020030/ia_definition.md) | 利用 | 各担当に渡した情報と権限を区別する |
| K005 | [IA-020081](../../Definitions/IA-020081/ia_definition.md) | 新設 | 再照会を新しい依頼にしない |
| K005 | [IA-020086](../../Definitions/IA-020086/ia_definition.md) | 利用 | 再照会を新しい依頼にしない |
| K006 | [IA-000089](../../Definitions/IA-000089/ia_definition.md) | 拡張 | 成果の版ごとに確認済みの範囲を特定する |
| K006 | [IA-000091](../../Definitions/IA-000091/ia_definition.md) | 新設 | 成果の版ごとに確認済みの範囲を特定する |
| K007 | [IA-020096](../../Definitions/IA-020096/ia_definition.md) | 新設 | 遅れて届いた前の試行の結果を今回の成果から外す |
| K007 | [IA-020097](../../Definitions/IA-020097/ia_definition.md)<br>[IA-000130](../../Definitions/IA-000130/ia_definition.md) | 拡張 | 遅れて届いた前の試行の結果を今回の成果から外す |
| K008 | [IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md) | 利用 | 未回答の問いが妨げる範囲だけを特定する |
| K009 | [IA-020014](../../Definitions/IA-020014/ia_definition.md)<br>[IA-020086](../../Definitions/IA-020086/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md)<br>[IA-020121](../../Definitions/IA-020121/ia_definition.md)<br>[IA-020122](../../Definitions/IA-020122/ia_definition.md) | 利用 | 中断した試行の再開と再試行を分ける |
| K010 | [IA-020090](../../Definitions/IA-020090/ia_definition.md)<br>[IA-020092](../../Definitions/IA-020092/ia_definition.md) | 利用 | 取消しの要求だけで停止済みとしない |
| K011 | [IA-020095](../../Definitions/IA-020095/ia_definition.md) | 拡張 | 実際に残った変更だけを回復対象にする |
| K011 | [IA-020108](../../Definitions/IA-020108/ia_definition.md) | 利用 | 実際に残った変更だけを回復対象にする |
| 作業の進行と取消し | [LIF-020011/K001](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k001)<br>[LIF-020011/K002](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k002)<br>[LIF-020011/K003](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k003) | 利用 | 作業と判断待ちと取消後の作用を分ける |
| 一回の試行 | [LIF-020011/K004](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k004) | 利用 | 一回の終了と作業全体の終了を分け、再照会で回次を増やさない |
| 委任先との受け渡し | [LIF-020010/K001](../../Definitions/LIF-020010/lif_definition.md#lif-020010-k001)<br>[LIF-020010/K002](../../Definitions/LIF-020010/lif_definition.md#lif-020010-k002)<br>[LIF-020006/K002](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k002) | 利用 | 受付、成果の到着、残る処置の回復を分ける |
| K001 | [IA-020077](../../Definitions/IA-020077/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020079](../../Definitions/IA-020079/ia_definition.md) | 利用 | 作業が未定の節目と判定した実績を分ける |
| K003 | [IA-020086](../../Definitions/IA-020086/ia_definition.md)<br>[IA-020085](../../Definitions/IA-020085/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md) | 利用 | 待ち時間を他の仕事に使える。 |
| K007 | [IA-000127](../../Definitions/IA-000127/ia_definition.md)<br>[IA-000129](../../Definitions/IA-000129/ia_definition.md)<br>[IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020045](../../Definitions/IA-020045/ia_definition.md) | 利用 | 引き取りが必要な仕事から担当を決められる。 |
| K008 | [IA-000127](../../Definitions/IA-000127/ia_definition.md)<br>[IA-000129](../../Definitions/IA-000129/ia_definition.md)<br>[IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020045](../../Definitions/IA-020045/ia_definition.md) | 利用 | 引き取りが必要な仕事から担当を決められる。 |
| UX-000114 | [REL-020010](../../Definitions/REL-020010/rel_definition.md) | 利用 | 回答で進められる範囲を確かめる。別の問いへの回答を待たずに進める仕事が分かる。 |
| UX-000114 | [REL-020016](../../Definitions/REL-020016/rel_definition.md) | 利用 | 節目で確認する作業を見分ける。次の節目に何が足りないか話せる。 |
| UX-000114 | [REL-020020](../../Definitions/REL-020020/rel_definition.md) | 利用 | 受け取った結果を今回の条件と照合する。不足した分だけを依頼し直せる。 |
| UX-000114 | [REL-020019](../../Definitions/REL-020019/rel_definition.md) | 利用 | 切断前の依頼に戻って受付を調べる。切断前の会話を起点に仕事を続けられる。 |
| UX-000114 | [REL-020011](../../Definitions/REL-020011/rel_definition.md) | 利用 | 待ち時間に進められる仕事を探す。待ち時間を他の仕事に使える。 |
| UX-000114 | [REL-020017](../../Definitions/REL-020017/rel_definition.md) | 利用 | 完了報告から次に片付ける仕事を選ぶ。引き取りが必要な仕事から担当を決められる。 |

照合する情報マップ：[MAP-000001](../../Definitions/MAP-000001/map_definition.md)、[MAP-000003](../../Definitions/MAP-000003/map_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　当初の受入条件から分担した作業、各試行と確認済みの結果まで追えるか。

後続の照合：UIでは「確認済みの版と到着した成果」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
