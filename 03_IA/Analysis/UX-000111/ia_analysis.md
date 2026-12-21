# IA分析: 会議を閉じ論点と宿題を引き継ぐ

成果物種別: IA分析
分析対象: [UX-000111](../../../02_UX/Definitions/UX-000111/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 会議の発言や記録を確認できる | K001 | 発言の出所・閲覧範囲 |
| 会議の決定を反映する、または論点・宿題を見直す | K005 | 反映元と現在の所管 |
| 会議記録・論点の登録や維持だけを行う | K005 | 維持対象と編集権限 |
| 閲覧できる記録から当時の決定や今の宿題だけを調べたい | K007 | 当時の版と現在参照できる記録 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 会議と当時の内容 | [IA-020061](../../Definitions/IA-020061/ia_definition.md)<br>[IA-020070](../../Definitions/IA-020070/ia_definition.md)<br>[IA-020072](../../Definitions/IA-020072/ia_definition.md)<br>[IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020060](../../Definitions/IA-020060/ia_definition.md) | 記録者が登録 | UC-000034<br>UC-000028<br>UC-000035 |
| K002 | 候補ごとの採否 | [IA-020064](../../Definitions/IA-020064/ia_definition.md)<br>[IA-020066](../../Definitions/IA-020066/ia_definition.md) | 判断者が所管を指定 | UC-000034 |
| K003 | 未処置の候補 | [IA-020061](../../Definitions/IA-020061/ia_definition.md) | 議事担当が締めを判断 | UC-000034 |
| K004 | 候補と継続論点 | [IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020063](../../Definitions/IA-020063/ia_definition.md)<br>[IA-020065](../../Definitions/IA-020065/ia_definition.md)<br>[IA-020068](../../Definitions/IA-020068/ia_definition.md)<br>[IA-020061](../../Definitions/IA-020061/ia_definition.md)<br>[IA-020070](../../Definitions/IA-020070/ia_definition.md) | 所管が対応を記録 | UC-000036<br>UC-000034 |
| K005 | 取得対象と現在の所管 | [IA-000120](../../Definitions/IA-000120/ia_definition.md)<br>[IA-020032](../../Definitions/IA-020032/ia_definition.md)<br>[IA-000119](../../Definitions/IA-000119/ia_definition.md)<br>[IA-020060](../../Definitions/IA-020060/ia_definition.md)<br>[IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020067](../../Definitions/IA-020067/ia_definition.md) | 担当が権限を確認 | UC-000035<br>UC-000028 |
| K006 | 反映先と処置 | [IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020068](../../Definitions/IA-020068/ia_definition.md)<br>[IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-000133](../../Definitions/IA-000133/ia_definition.md)<br>[IA-020066](../../Definitions/IA-020066/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md) | 権限者が結果を返す | UC-000034 |
| K007 | 会議当時の約束・最新の進捗と依頼者の確認 | [IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020063](../../Definitions/IA-020063/ia_definition.md)<br>[IA-020073](../../Definitions/IA-020073/ia_definition.md)<br>[IA-020070](../../Definitions/IA-020070/ia_definition.md)<br>[IA-020069](../../Definitions/IA-020069/ia_definition.md)<br>[IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020061](../../Definitions/IA-020061/ia_definition.md)<br>[IA-020071](../../Definitions/IA-020071/ia_definition.md)<br>[IA-020072](../../Definitions/IA-020072/ia_definition.md) | 読者が取得範囲を照合 | UC-000036 |
| K008 | 期限・担当・進捗 | [IA-020041](../../Definitions/IA-020041/ia_definition.md)<br>[IA-020077](../../Definitions/IA-020077/ia_definition.md)<br>[IA-000116](../../Definitions/IA-000116/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020086](../../Definitions/IA-020086/ia_definition.md)<br>[IA-020073](../../Definitions/IA-020073/ia_definition.md)<br>[IA-020071](../../Definitions/IA-020071/ia_definition.md)<br>[IA-020072](../../Definitions/IA-020072/ia_definition.md)<br>[IA-020070](../../Definitions/IA-020070/ia_definition.md) | 担当者が報告し、依頼者は確認を記録する。報告番号で対応を保つ | UC-000037 |
| K009 | 変更理由と変更前の記録 | [IA-020062](../../Definitions/IA-020062/ia_definition.md)<br>[IA-020068](../../Definitions/IA-020068/ia_definition.md) | 所管が訂正を記録 | UC-000035<br>UC-000028 |
| K010 | 削除範囲と影響先 | [IA-020062](../../Definitions/IA-020062/ia_definition.md)<br>[IA-020025](../../Definitions/IA-020025/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md) | 権限者が可否を判断 | UC-000038<br>UC-000028 |
| K011 | 同じ処置と結果 | [IA-020094](../../Definitions/IA-020094/ia_definition.md)<br>[IA-020097](../../Definitions/IA-020097/ia_definition.md) | 実施者が影響先を照合 | UC-000028<br>UC-000035<br>UC-000037<br>UC-000038<br>UC-000034 |

---

## 情報の引き継ぎと連続性

K001・K005・K007・K009〜K011：画面と両連携方式で対象・版・許可と実際の結果を再確認する。照合前に二重登録しない。

接点を替えるときの確認：K005 MCP更新直後の応答断では画面か許可済みの連携で会議・論点・版を照合する。K010の削除には対象ごとの再確認が要る。

画面・MCP・HTTP API間でも会議・論点と実行した処置を保つ。宿題の現在は会議の記述に上書きしない。

[ドメイン理解：会議・論点](../../../01_Discovery/02_Domain_Understanding.md#meetings-and-ongoing-issues)と照合し、当時の記録は残し、論点と宿題の現在はそれぞれの所管で確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K001→K005 | 登録した対象 | 維持範囲 | 締めが必須 |
| K003→K002 | 未決の候補 | 所管の回答 | 全処置済み |
| K003→K004 | 振り分けた候補 | 未決の有無 | 論点も終了 |
| K004→K005 | 処置先と権限 | 現在の担当 | 締めた人が全件反映 |
| K005→K011 | 登録内容 | 登録の実績 | 再登録 |
| K005→K006 | 採用した決定 | 対象版と権限 | 未採用案を反映 |
| K005→K007 | 取得する記録 | 閲覧許可 | 履歴を書き換える |
| K005→K008 | 宿題の由来 | 現在の責任者 | 以前の担当が継続 |
| K008→UX-000109/K002 | 宿題・関連作業・約束の期限 | 日程の判断者・計画版。期限の設定状況が不明なら移動先のK001から確認 | 影響の試算で期限を変更済みとする |
| K005→K009 | 変更前の経緯 | 訂正できる範囲 | 当時の決定を消す |
| K005→K010 | 誤登録の対象 | 削除権限と影響 | 無関係な記録も削除 |
| K007→終了 | 閲覧範囲 | 取得可否 | 宿題なし |
| K010→停止 | 影響の不明点 | 明示確認 | 同意を推測 |
| K010→K011 | 削除の確認内容 | 処置後の参照先 | 許可で消去済み |
| K011→K011 | 処置元と対象 | 現在の照会範囲 | 同じ処置を重ねる |
| K011→停止 | 判明した結果 | 回復権限 | 不明を未処理 |
| K011→終了 | 確認できた作用 | 競合・拒否・部分反映 | 一律に成功 |

---

## 情報設計への反映

利用範囲の判断：K008の依頼者は専用画面で状況を読み、別操作で報告番号を指定して確認を記す。日程への影響はUX-000109へ渡す。K001の会議の参加者（CH-000002）は[IA-020059 会議記録](../../Definitions/IA-020059/ia_definition.md#利用範囲)を参照、K010の外部アプリ（CH-000006）は[IA-020059 会議記録](../../Definitions/IA-020059/ia_definition.md#利用範囲)を参照・削除する。依頼者の確認を担当者の操作に移さない。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000004](../CH-000004/ia_analysis.md)、[CH-000006](../CH-000006/ia_analysis.md)、[CH-000002](../CH-000002/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K004 | [IA-020061](../../Definitions/IA-020061/ia_definition.md)<br>[IA-020070](../../Definitions/IA-020070/ia_definition.md) | 利用 | 締めた時点の約束と今も続く論点を結ぶ |
| K007 | [IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020061](../../Definitions/IA-020061/ia_definition.md)<br>[IA-020071](../../Definitions/IA-020071/ia_definition.md)<br>[IA-020072](../../Definitions/IA-020072/ia_definition.md) | 利用 | 同名の宿題が複数あっても当時の約束と最新の報告を照合する |
| K008 | [IA-020070](../../Definitions/IA-020070/ia_definition.md) | 利用 | 引受時の約束と進捗・依頼者の確認欄を照合する |
| K010 | [IA-020094](../../Definitions/IA-020094/ia_definition.md) | 利用 | 誤登録だけを取り除き他の仕事を残す |
| K007・K008 | [IA-020072](../../Definitions/IA-020072/ia_definition.md) | 拡張 | 同じ宿題に追記しても、確認者と確認時点を元の報告に結び直せること。担当者の完了記録と区別する。 |
| K001 | [IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020060](../../Definitions/IA-020060/ia_definition.md) | 利用 | 元の発言と後の追記を区別する |
| K002 | [IA-020064](../../Definitions/IA-020064/ia_definition.md) | 利用 | 一つの候補への判断を他へ広げない |
| K002 | [IA-020066](../../Definitions/IA-020066/ia_definition.md) | 拡張 | 一つの候補への判断を他へ広げない |
| K003 | [IA-020061](../../Definitions/IA-020061/ia_definition.md) | 利用 | 確認が残る候補を見失わない |
| K004 | [IA-020065](../../Definitions/IA-020065/ia_definition.md)<br>[IA-020068](../../Definitions/IA-020068/ia_definition.md) | 利用 | 締めた時点の約束と今も続く論点を結ぶ |
| K005 | [IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020067](../../Definitions/IA-020067/ia_definition.md) | 利用 | 直接始めても正しい案件と議題をたどる |
| K006 | [IA-020066](../../Definitions/IA-020066/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md) | 拡張 | 会議で決めた内容と実際の反映を分ける |
| K007 | [IA-020070](../../Definitions/IA-020070/ia_definition.md)<br>[IA-020069](../../Definitions/IA-020069/ia_definition.md) | 利用 | 同名の宿題が複数あっても当時の約束と最新の報告を照合する |
| K008 | [IA-020071](../../Definitions/IA-020071/ia_definition.md)<br>[IA-020072](../../Definitions/IA-020072/ia_definition.md) | 利用 | 引受時の約束と進捗・依頼者の確認欄を照合する |
| K009 | [IA-020062](../../Definitions/IA-020062/ia_definition.md) | 拡張 | 変更後も当時の判断理由を確かめる |
| K009 | [IA-020068](../../Definitions/IA-020068/ia_definition.md) | 利用 | 変更後も当時の判断理由を確かめる |
| K010 | [IA-020062](../../Definitions/IA-020062/ia_definition.md) | 拡張 | 誤登録だけを取り除き他の仕事を残す |
| K010 | [IA-020025](../../Definitions/IA-020025/ia_definition.md) | 利用 | 誤登録だけを取り除き他の仕事を残す |
| K011 | [IA-020094](../../Definitions/IA-020094/ia_definition.md) | 拡張 | 結果が不明なら同じ削除を繰り返す前に照合する |
| K011 | [IA-020097](../../Definitions/IA-020097/ia_definition.md) | 利用 | 結果が不明なら同じ削除を繰り返す前に照合する |
| 会議と宿題 | [LIF-020009/K001](../../Definitions/LIF-020009/lif_definition.md#lif-020009-k001)<br>[LIF-020009/K002](../../Definitions/LIF-020009/lif_definition.md#lif-020009-k002)<br>[LIF-020009/K003](../../Definitions/LIF-020009/lif_definition.md#lif-020009-k003)<br>[LIF-020009/K004](../../Definitions/LIF-020009/lif_definition.md#lif-020009-k004) | 利用 | 候補の採否と会議の締めで論点や宿題を閉じない |
| 訂正と削除 | [LIF-020006/K001](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k001)<br>[LIF-020002/K002](../../Definitions/LIF-020002/lif_definition.md#lif-020002-k002) | 利用 | 許可を確認しても参照先まで変更されたとは限らない |
| K007 | [IA-020073](../../Definitions/IA-020073/ia_definition.md) | 利用 | 会議後の確認を該当する報告だけに結び付ける |
| K007 | [LIF-020009/K005](../../Definitions/LIF-020009/lif_definition.md#lif-020009-k005) | 利用 | 会議後の確認を該当する報告だけに結び付ける |
| K008 | [IA-020073](../../Definitions/IA-020073/ia_definition.md) | 利用 | 担当者の報告と依頼者の確認を区別する |
| K001 | [IA-020061](../../Definitions/IA-020061/ia_definition.md)<br>[IA-020070](../../Definitions/IA-020070/ia_definition.md)<br>[IA-020072](../../Definitions/IA-020072/ia_definition.md) | 利用 | 持ち越した議題から会議を始められる。 |
| K005 | [IA-000120](../../Definitions/IA-000120/ia_definition.md)<br>[IA-020032](../../Definitions/IA-020032/ia_definition.md)<br>[IA-000119](../../Definitions/IA-000119/ia_definition.md)<br>[IA-020060](../../Definitions/IA-020060/ia_definition.md) | 利用 | 会議後に新しく分かったリスクに絞って相談できる。 |
| K004 | [IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020063](../../Definitions/IA-020063/ia_definition.md) | 利用 | 合意済みの点を飛ばし未決の部分に集中できる。 |
| K007 | [IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020063](../../Definitions/IA-020063/ia_definition.md) | 利用 | 合意済みの点を飛ばし未決の部分に集中できる。 |
| K006 | [IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020068](../../Definitions/IA-020068/ia_definition.md)<br>[IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-000133](../../Definitions/IA-000133/ia_definition.md) | 利用 | 変更を決める前に相談すべき設計担当や影響先が分かる。 |
| K008 | [IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020086](../../Definitions/IA-020086/ia_definition.md) | 利用 | 作業が止まった理由に応じて支援できる。 |
| K008 | [IA-020041](../../Definitions/IA-020041/ia_definition.md)<br>[IA-020077](../../Definitions/IA-020077/ia_definition.md)<br>[IA-000116](../../Definitions/IA-000116/ia_definition.md) | 利用 | 日程を相談すべき節目に絞れる。 |
| UX-000111 | [REL-020005](../../Definitions/REL-020005/rel_definition.md) | 利用 | 会議当時の約束と今の宿題を照合する。前回の約束から、次に確認すべき宿題が分かる。 |
| UX-000111 | [REL-020008](../../Definitions/REL-020008/rel_definition.md) | 利用 | 誤登録を消す前に残す仕事を見分ける。影響する記録だけを先に相談できる。 |
| UX-000111 | [REL-020001](../../Definitions/REL-020001/rel_definition.md) | 利用 | 前回から残る宿題を議題に戻す。持ち越した議題から会議を始められる。 |
| UX-000111 | [REL-020002](../../Definitions/REL-020002/rel_definition.md) | 利用 | 会議から今の案件の状況を知る。会議後に新しく分かったリスクに絞って相談できる。 |
| UX-000111 | [REL-020003](../../Definitions/REL-020003/rel_definition.md) | 利用 | 同じ論点を扱った会議を振り返る。合意済みの点を飛ばし未決の部分に集中できる。 |
| UX-000111 | [REL-020004](../../Definitions/REL-020004/rel_definition.md) | 利用 | 論点が影響する要求・設計・変更を知る。変更を決める前に相談すべき設計担当や影響先が分かる。 |
| UX-000111 | [REL-020006](../../Definitions/REL-020006/rel_definition.md) | 利用 | 宿題を進めている作業の状況を知る。作業が止まった理由に応じて支援できる。 |

照合する情報マップ：[MAP-000001](../../Definitions/MAP-000001/map_definition.md)、[MAP-000003](../../Definitions/MAP-000003/map_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　当時の発言から現在の宿題と各反映先での実際の結果に戻れるか。

後続の照合：UIでは「会議時点の決定と現在の宿題」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
