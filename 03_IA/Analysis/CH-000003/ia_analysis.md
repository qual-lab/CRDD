# CH-000003 AI対話の情報設計分析

成果物種別: CH別IA分析

- 分析対象: [CH-000003](../../../02_UX/Definitions/CH-000003/channel_definition.md)
- 入力版・承認範囲・除外: [8acc49e64957・UX承認範囲](../../../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)と[今回の改訂範囲・移行判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。要求指定とUXで選んだ経路を含む。見送り・検討中の経路は除く。[利用段階の逆引き](../../../02_UX/03_Journey_Map.md#利用チャネルの全体像)

> 差し戻し後の経路と役割を含む。表の「UXで採用」は製品の提供方針であり、要求による方式指定とは区別する。

## どの仕事を比較したか

| UC-ID・操作 | UX-ID・段階 | 主体・方式 | 必要な情報・利用条件 | 根拠となる分析 |
|---|---|---|---|---|
| [UC-000001](../UC-000001/ia_analysis.md) 規則を開くかAIに手掛かりを尋ねる | [UX-000101](../UX-000101/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000101/ux_definition.md#k003) | 人／方式指定なし | 着手の前提と残る問い。利用者の選択（B・いずれか） | [成果の条件](../UC-000001/ia_analysis.md)・[引き継ぎ](../UX-000101/ia_analysis.md) |
| [UC-000004](../UC-000004/ia_analysis.md) AIの理解を本人が訂正し、再提示を受ける | [UX-000102](../UX-000102/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000102/ux_definition.md#k002) | 課題の当事者／方式指定なし | 元の出来事・AIの理解・本人の訂正。提供義務（A・すべて） | [成果の条件](../UC-000004/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000007](../UC-000007/ia_analysis.md) 現状と候補で誰の手間が変わるか相談する | [UX-000102](../UX-000102/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000102/ux_definition.md#k005) | 体験設計者／方式指定なし | 利用者・代表場面・現状との差・選択理由。UXで採用（A・すべて） | [成果の条件](../UC-000007/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000011](../UC-000011/ia_analysis.md) 対案の得失と不確かさを問い直す | [UX-000102](../UX-000102/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000102/ux_definition.md#k007) | 専門判断者／方式指定なし | 対案・根拠・未確認の点・判断者。UXで採用（A・すべて） | [成果の条件](../UC-000011/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000014](../UC-000014/ia_analysis.md) 工程の現在地を読む・尋ねる | [UX-000104](../UX-000104/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000104/ux_definition.md#k001) | 人／方式指定なし | 工程の決定と未解決事項。利用者の選択（B・いずれか） | [成果の条件](../UC-000014/ia_analysis.md)・[引き継ぎ](../UX-000104/ia_analysis.md) |
| [UC-000015](../UC-000015/ia_analysis.md) 移行の根拠を照合する | [UX-000104](../UX-000104/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000104/ux_definition.md#k004)・[K007](../../../02_UX/Definitions/UX-000104/ux_definition.md#k007) | 人／方式指定なし | 判断に使った版と移行範囲。利用者の選択（B・いずれか） | [成果の条件](../UC-000015/ia_analysis.md)・[引き継ぎ](../UX-000104/ia_analysis.md) |
| [UC-000018](../UC-000018/ia_analysis.md) 承認範囲と自分に残る判断を根拠付きで尋ねる | [UX-000104](../UX-000104/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000104/ux_definition.md#k008) | 後続工程の担当者／方式指定なし | 前工程の正式版・承認範囲・残件。UXで採用（B・すべて） | [成果の条件](../UC-000018/ia_analysis.md)・[引き継ぎ](../UX-000104/ia_analysis.md) |
| [UC-000027](../UC-000027/ia_analysis.md) 専用画面なしで同じ文書・記録と公開済み機能を使う | [UX-000107](../UX-000107/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000107/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000107/ux_definition.md#k003)・[K004](../../../02_UX/Definitions/UX-000107/ux_definition.md#k004) | 人／方式指定なし | ブランチ・版・差分・ステージ・競合。提供義務（C・すべて） | [成果の条件](../UC-000027/ia_analysis.md)・[引き継ぎ](../UX-000107/ia_analysis.md) |
| [UC-000029](../UC-000029/ia_analysis.md) 専用画面なしで同じ文書・記録と公開済み機能を使う | [UX-000107](../UX-000107/ia_analysis.md) [K006](../../../02_UX/Definitions/UX-000107/ux_definition.md#k006) | 人／方式指定なし | 共有先と送る版・反映結果。公開済みの操作・許可範囲に限る。提供義務（C・すべて） | [成果の条件](../UC-000029/ia_analysis.md)・[引き継ぎ](../UX-000107/ia_analysis.md) |
| [UC-000030](../UC-000030/ia_analysis.md) 案件の現況を把握する | [UX-000108](../UX-000108/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000108/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000108/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000108/ux_definition.md#k003)・[K005](../../../02_UX/Definitions/UX-000108/ux_definition.md#k005) | 人／方式指定なし | 同じ案件の時点と根拠。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000030/ia_analysis.md)・[引き継ぎ](../UX-000108/ia_analysis.md) |
| [UC-000033](../UC-000033/ia_analysis.md) 日程が遅れる理由と対案を尋ねる | [UX-000109](../UX-000109/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000109/ux_definition.md#k003) | 日程の判断者／方式指定なし | 基準日・残作業・依存・判断待ち。UXで採用（B・すべて） | [成果の条件](../UC-000033/ia_analysis.md)・[引き継ぎ](../UX-000109/ia_analysis.md) |
| [UC-000039](../UC-000039/ia_analysis.md) 案件間の違いや遅れの理由を根拠付きで尋ねる | [UX-000112](../UX-000112/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000112/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000112/ux_definition.md#k003) | 複数案件の管理者／方式指定なし | 閲覧可能な案件・比較基準・出所・時点・欠落。UXで採用（B・すべて） | [成果の条件](../UC-000039/ia_analysis.md)・[引き継ぎ](../UX-000112/ia_analysis.md) |
| [UC-000040](../UC-000040/ia_analysis.md) AIに直接依頼する | [UX-000113](../UX-000113/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000113/ux_definition.md#k001) | 人／方式指定なし | AIへ直接委ねる範囲。提供義務（A・すべて） | [成果の条件](../UC-000040/ia_analysis.md)・[引き継ぎ](../UX-000113/ia_analysis.md) |
| [UC-000041](../UC-000041/ia_analysis.md) 任せる範囲と人に戻す条件を相談する | [UX-000113](../UX-000113/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000113/ux_definition.md#k001)・[K003](../../../02_UX/Definitions/UX-000113/ux_definition.md#k003) | 委任者／方式指定なし | 元の依頼・許可範囲・人に残る判断。UXで採用（A・すべて） | [成果の条件](../UC-000041/ia_analysis.md)・[引き継ぎ](../UX-000113/ia_analysis.md) |
| [UC-000042](../UC-000042/ia_analysis.md) 人に残る判断の理由と代替案を尋ねる | [UX-000113](../UX-000113/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000113/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000113/ux_definition.md#k003) | 決定権限者／方式指定なし | 判断対象・影響・選択肢・決定権限。UXで採用（B・すべて） | [成果の条件](../UC-000042/ia_analysis.md)・[引き継ぎ](../UX-000113/ia_analysis.md) |
| [UC-000043](../UC-000043/ia_analysis.md) 目標と節目の受入条件を相談して委ねる | [UX-000114](../UX-000114/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000114/ux_definition.md#k001) | 依頼者／方式指定なし | 目標・節目・受入条件・未達の範囲。UXで採用（A・すべて） | [成果の条件](../UC-000043/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000044](../UC-000044/ia_analysis.md) 会話から作業を開始・照会・取消する | [UX-000114](../UX-000114/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000114/ux_definition.md#k002)・[K005](../../../02_UX/Definitions/UX-000114/ux_definition.md#k005)・[K007](../../../02_UX/Definitions/UX-000114/ux_definition.md#k007)・[K010](../../../02_UX/Definitions/UX-000114/ux_definition.md#k010) | 人／方式指定なし | 案件と基点（UC-000031）・元の依頼・判断待ちと取消結果（UC-000046）。提供義務（A・すべて） | [成果の条件](../UC-000044/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000031](../UC-000031/ia_analysis.md) 会話で依頼先と結果の戻り先を照合する | [UX-000114](../UX-000114/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000114/ux_definition.md#k002)・[K007](../../../02_UX/Definitions/UX-000114/ux_definition.md#k007) | 作業を依頼する人／方式指定なし | 案件・リポジトリ・基点・改訂版。UXで採用（B・すべて） | [成果の条件](../UC-000031/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000045](../UC-000045/ia_analysis.md) 分担の条件を伝え、代替できる役を相談する | [UX-000114](../UX-000114/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000114/ux_definition.md#k003)・[K009](../../../02_UX/Definitions/UX-000114/ux_definition.md#k009) | 分担を任せる人／方式指定なし | 同じ仕事・役割・確認した版・停止理由。UXで採用（A・すべて） | [成果の条件](../UC-000045/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000046](../UC-000046/ia_analysis.md) 元の会話で進行状況と取消後の状態を確かめる | [UX-000114](../UX-000114/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000114/ux_definition.md#k005)・[K010](../../../02_UX/Definitions/UX-000114/ux_definition.md#k010) | 進行を追う人／方式指定なし | 依頼・観測時点・停止理由・次の判断者。UXで採用（B・すべて） | [成果の条件](../UC-000046/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000047](../UC-000047/ia_analysis.md) 完了した範囲と未確認の点を問い直す | [UX-000114](../UX-000114/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000114/ux_definition.md#k007) | 完了を判断する人／方式指定なし | 対象版・条件別の結果・未確認事項。UXで採用（B・すべて） | [成果の条件](../UC-000047/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000042](../UC-000042/ia_analysis.md) 人に残る判断の理由と代替案を尋ねる | [UX-000114](../UX-000114/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000114/ux_definition.md#k008) | 決定権限者／方式指定なし | 判断対象・影響・選択肢・決定権限。UXで採用（B・すべて） | [成果の条件](../UC-000042/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000049](../UC-000049/ia_analysis.md) 元の会話で切断した依頼を照会する | [UX-000114](../UX-000114/ia_analysis.md) [K011](../../../02_UX/Definitions/UX-000114/ux_definition.md#k011) | 人／方式指定なし | 切断前の依頼と結果（UC-000048の再試行判断に使用）。提供義務（A・すべて） | [成果の条件](../UC-000049/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000048](../UC-000048/ia_analysis.md) 切断前の依頼に戻り、前回の結果を尋ねる | [UX-000114](../UX-000114/ia_analysis.md) [K011](../../../02_UX/Definitions/UX-000114/ux_definition.md#k011) | 再開を決める人／方式指定なし | 元の依頼・試行・確認済みの作用・回復義務。UXで採用（A・すべて） | [成果の条件](../UC-000048/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000044](../UC-000044/ia_analysis.md) 会話から作業を開始・照会・取消する | [UX-000115](../UX-000115/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000115/ux_definition.md#k004) | 人／方式指定なし | 相談から渡した対象と依頼。提供義務（A・すべて） | [成果の条件](../UC-000044/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000049](../UC-000049/ia_analysis.md) 元の会話で切断した依頼を照会する | [UX-000115](../UX-000115/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000115/ux_definition.md#k007)・[K008](../../../02_UX/Definitions/UX-000115/ux_definition.md#k008) | 人／方式指定なし | 依頼・試行・受領結果。提供義務（A・すべて） | [成果の条件](../UC-000049/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000048](../UC-000048/ia_analysis.md) 切断前の依頼に戻り、前回の結果を尋ねる | [UX-000115](../UX-000115/ia_analysis.md) [K009](../../../02_UX/Definitions/UX-000115/ux_definition.md#k009) | 再開を決める人／方式指定なし | 元の依頼・試行・確認済みの作用・回復義務。UXで採用（A・すべて） | [成果の条件](../UC-000048/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000046](../UC-000046/ia_analysis.md) 元の会話で進行状況と取消後の状態を確かめる | [UX-000115](../UX-000115/ia_analysis.md) [K011](../../../02_UX/Definitions/UX-000115/ux_definition.md#k011) | 進行を追う人／方式指定なし | 依頼・観測時点・停止理由・次の判断者。UXで採用（B・すべて） | [成果の条件](../UC-000046/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000063](../UC-000063/ia_analysis.md) 実行記録をAIと比較検討する | [UX-000119](../UX-000119/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000119/ux_definition.md#k004) | 人／方式指定なし | 比較条件と改善案。提供義務（A・すべて） | [成果の条件](../UC-000063/ia_analysis.md)・[引き継ぎ](../UX-000119/ia_analysis.md) |
| [UC-000067](../UC-000067/ia_analysis.md) 送信が必要な理由と送ってよい範囲を相談する | [UX-000121](../UX-000121/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000121/ux_definition.md#k001)・[K003](../../../02_UX/Definitions/UX-000121/ux_definition.md#k003) | 外部送信を判断する人／方式指定なし | 送り先・目的・情報の版と範囲・送信結果。UXで採用（A・すべて） | [成果の条件](../UC-000067/ia_analysis.md)・[引き継ぎ](../UX-000121/ia_analysis.md) |
| [UC-000068](../UC-000068/ia_analysis.md) 外部情報の裏付けと未確認の点を問い直す | [UX-000121](../UX-000121/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000121/ux_definition.md#k005) | 情報の採否を決める人／方式指定なし | 出所・取得時点・利用条件・採否と理由。UXで採用（B・すべて） | [成果の条件](../UC-000068/ia_analysis.md)・[引き継ぎ](../UX-000121/ia_analysis.md) |

## 何を共通にし、何を分けるか

| 比較した論点 | 共通に保つ意味 | 固有の差・開示範囲 | 判断理由・反例 |
|---|---|---|---|
| 相談・依頼・決定の境界 | 目的、対象、依頼者、委任範囲と人に残る判断を保つ | 理解の訂正は実行の承認ではない。再接続は以前の依頼を新規に作り直さない | 相談への肯定を実行許可にすると委任を越える |
| 応答と事実 | 返答に対象・根拠・確認時点を結ぶ | 実行担当の報告と独立レビューの結論を分ける | 通知を見逃しても停止理由、判断待ちの役、再開条件を確認できるようにする。 |

## 他の経路に移るとき何を照合するか

| 相手CH-ID・接点 | 同じ対象を特定する情報 | 状態・時点・権限の再確認 | 確認不能時の扱い |
|---|---|---|---|
| [CH-000004](../CH-000004/ia_analysis.md) 進行確認 | 依頼・作業・試行・観測時点 | 現在の権限と判断待ちの主体 | 同じ依頼に戻れなければ続行を保留 |
| [CH-000006](../CH-000006/ia_analysis.md) AIが連携を使う場合 | 会話の依頼と呼出元・操作対象 | 本人の許可と実際の反映 | 応答断で二重依頼しない。対話だけなら連携不要 |

## 情報設計への反映

利用範囲の判断：判断の相談は決定を作らない。実行の依頼は受付と最終結果を分ける。直接扱う例は[IA-000011 案内と参照先](../../Definitions/IA-000011/ia_definition.md#利用範囲)。

確認に使う項目：[IA-020008/K005](../../Definitions/IA-020008/ia_definition.md#ia-020008-k005) 人が判断した時点、[IA-020083/K004](../../Definitions/IA-020083/ia_definition.md#ia-020083-k004) 受付の識別子。

| 不足・矛盾・判断 | IA-ID／項目 | LIF-ID・REL-ID・MAP-ID | 反映内容または変更不要の根拠 |
|---|---|---|---|
| 相談・依頼・決定の境界 | [IA-000038](../../Definitions/IA-000038/ia_definition.md)、[IA-000039](../../Definitions/IA-000039/ia_definition.md)、[IA-000040](../../Definitions/IA-000040/ia_definition.md) | [LIF-020011/K002](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k002) | 目的、対象、依頼者、委任範囲と人に残る判断を保つ。経路を替えてもこの状態の履歴を引き継ぐ。 |
| 応答と事実 | [IA-000036](../../Definitions/IA-000036/ia_definition.md) K003、[IA-000037](../../Definitions/IA-000037/ia_definition.md) K009〜K017 | [REL-020012](../../Definitions/REL-020012/rel_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md) | 実行担当の報告と独立レビューの結論を分ける。利用条件に主体と方式を残し、同じ対象の型を増やさない。 |

## 未決事項と下流への引き渡し

通知後に担当AIが利用不能な例で、代替判断の根拠と権限を確認する。判断者不明なら委任者へ。

UIは許された範囲で「相談・依頼・決定の境界」の見分け方を、SPECは「応答と事実」の判断条件を照合する。品質保証では「相談への肯定を実行許可にすると委任を越える」を反例とし、検証した対象版と検証手順の版を区別する。

## Checklist

- [x] 同じチャネルを利用する仕事を横断して比較した
- [x] 共通条件・固有差・不足の判断を根拠へ戻せる
- [x] 他経路との照合不能や許可の違いを確認した
- [x] 定義への反映と未決事項を区別した
