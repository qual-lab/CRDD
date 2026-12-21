# CH-000004 専用操作画面の情報設計分析

成果物種別: CH別IA分析

- 分析対象: [CH-000004](../../../02_UX/Definitions/CH-000004/channel_definition.md)
- 入力版・承認範囲・除外: [6bc8a8375ca8・承認範囲](../../../99_Roadmap/Changes/CHG-000083/change.md#usage-review)。要求指定とUXで選んだ経路を含む。見送り・検討中の経路は除く。[利用段階の逆引き](../../../02_UX/03_Journey_Map.md#利用チャネルの全体像)

> 差し戻し後の経路と役割を含む。表の「UXで採用」は製品の提供方針であり、要求による方式指定とは区別する。

## どの仕事を比較したか

| UC-ID・操作 | UX-ID・段階 | 主体・方式 | 必要な情報・利用条件 | 根拠となる分析 |
|---|---|---|---|---|
| [UC-000006](../UC-000006/ia_analysis.md) 見直し時期を迎えた構想と判断状況を探す | [UX-000103](../UX-000103/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000103/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000103/ux_definition.md#k002) | 計画担当者／方式指定なし | 構想・採用範囲・判断時点・次の観測。UXで採用（B・すべて） | [成果の条件](../UC-000006/ia_analysis.md)・[引き継ぎ](../UX-000103/ia_analysis.md) |
| [UC-000027](../UC-000027/ia_analysis.md) ブランチと差分を確認する | [UX-000107](../UX-000107/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000107/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000107/ux_definition.md#k003)・[K004](../../../02_UX/Definitions/UX-000107/ux_definition.md#k004) | 人／画面 | ブランチ・版・差分・ステージ・競合。提供義務（A・すべて） | [成果の条件](../UC-000027/ia_analysis.md)・[引き継ぎ](../UX-000107/ia_analysis.md) |
| [UC-000029](../UC-000029/ia_analysis.md) 確定した変更を送信する | [UX-000107](../UX-000107/ia_analysis.md) [K006](../../../02_UX/Definitions/UX-000107/ux_definition.md#k006) | 人／画面 | 共有先と送る版・反映結果。公開済みの操作・許可範囲に限る。提供義務（A・すべて） | [成果の条件](../UC-000029/ia_analysis.md)・[引き継ぎ](../UX-000107/ia_analysis.md) |
| [UC-000030](../UC-000030/ia_analysis.md) 案件の現況を把握する | [UX-000108](../UX-000108/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000108/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000108/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000108/ux_definition.md#k003)・[K005](../../../02_UX/Definitions/UX-000108/ux_definition.md#k005) | 人／画面 | 同じ案件の時点と根拠。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000030/ia_analysis.md)・[引き継ぎ](../UX-000108/ia_analysis.md) |
| [UC-000027](../UC-000027/ia_analysis.md) ブランチと差分を確認する | [UX-000108](../UX-000108/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000108/ux_definition.md#k004) | 人／画面 | 選んだ作業先と差分。提供義務（A・すべて） | [成果の条件](../UC-000027/ia_analysis.md)・[引き継ぎ](../UX-000108/ia_analysis.md) |
| [UC-000031](../UC-000031/ia_analysis.md) 案件に属する作業先と基点を選ぶ | [UX-000108](../UX-000108/ia_analysis.md) [K006](../../../02_UX/Definitions/UX-000108/ux_definition.md#k006) | 作業を依頼する人／方式指定なし | 案件・リポジトリ・基点・改訂版。UXで採用（A・すべて） | [成果の条件](../UC-000031/ia_analysis.md)・[引き継ぎ](../UX-000108/ia_analysis.md) |
| [UC-000032](../UC-000032/ia_analysis.md) 版と作業を区別して期限を設定・変更する | [UX-000109](../UX-000109/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000109/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000109/ux_definition.md#k002) | 計画担当者／方式指定なし | 版または作業・期日・変更理由・判断者。UXで採用（A・すべて） | [成果の条件](../UC-000032/ia_analysis.md)・[引き継ぎ](../UX-000109/ia_analysis.md) |
| [UC-000033](../UC-000033/ia_analysis.md) 残作業と期限を比べて見直す範囲を選ぶ | [UX-000109](../UX-000109/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000109/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000109/ux_definition.md#k003) | 日程の判断者／方式指定なし | 基準日・残作業・依存・判断待ち。UXで採用（A・すべて） | [成果の条件](../UC-000033/ia_analysis.md)・[引き継ぎ](../UX-000109/ia_analysis.md) |
| [UC-000024](../UC-000024/ia_analysis.md) 未完了の仕事をまとめて探し、次の扱いを選ぶ | [UX-000110](../UX-000110/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000110/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000110/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000110/ux_definition.md#k003) | 計画担当者／方式指定なし | 追跡先・保留理由・担当・見直し条件。UXで採用（B・すべて） | [成果の条件](../UC-000024/ia_analysis.md)・[引き継ぎ](../UX-000110/ia_analysis.md) |
| [UC-000028](../UC-000028/ia_analysis.md) 会議記録・論点の登録、編集、削除、一覧、取得 | [UX-000111](../UX-000111/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000111/ux_definition.md#k001)・[K005](../../../02_UX/Definitions/UX-000111/ux_definition.md#k005)・[K009](../../../02_UX/Definitions/UX-000111/ux_definition.md#k009)・[K010](../../../02_UX/Definitions/UX-000111/ux_definition.md#k010)・[K011](../../../02_UX/Definitions/UX-000111/ux_definition.md#k011) | 人／画面 | 会議記録・論点と操作結果。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000028/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000035](../UC-000035/ia_analysis.md) 会議記録・論点の登録、編集、一覧、取得 | [UX-000111](../UX-000111/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000111/ux_definition.md#k001)・[K005](../../../02_UX/Definitions/UX-000111/ux_definition.md#k005)・[K009](../../../02_UX/Definitions/UX-000111/ux_definition.md#k009) | 人／画面 | 修正前の記録と反映先。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000035/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000034](../UC-000034/ia_analysis.md) 決定候補の採否と行き先を選び、反映を確認する | [UX-000111](../UX-000111/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000111/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000111/ux_definition.md#k003)・[K011](../../../02_UX/Definitions/UX-000111/ux_definition.md#k011) | 会議の参加者／方式指定なし | 会議と発言・候補・判断者・反映先。UXで採用（B・すべて） | [成果の条件](../UC-000034/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000036](../UC-000036/ia_analysis.md) 会議記録の一覧、取得 | [UX-000111](../UX-000111/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000111/ux_definition.md#k007) | 人／画面 | 当時の約束・最新の報告・確認有無。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000036/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000037](../UC-000037/ia_analysis.md) 引き受けた宿題を選び、報告と確認状況を確かめる | [UX-000111](../UX-000111/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000111/ux_definition.md#k008)・[K011](../../../02_UX/Definitions/UX-000111/ux_definition.md#k011) | 宿題の担当者／方式指定なし | 宿題・当時の約束・最新報告・依頼者確認。UXで採用（B・すべて） | [成果の条件](../UC-000037/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000037](../UC-000037/ia_analysis.md) 報告と結び付いた作業の進み具合と停止理由を見る | [UX-000111](../UX-000111/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000111/ux_definition.md#k008) | 宿題の依頼者／方式指定なし | 関連作業・報告番号・停止理由。閲覧で状態を変更しない。UXで採用（C・すべて） | [成果の条件](../UC-000037/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000037](../UC-000037/ia_analysis.md) 対象の報告を指定し、確認した内容を記録する | [UX-000111](../UX-000111/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000111/ux_definition.md#k008) | 宿題の依頼者／方式指定なし | 報告番号・確認者・時点・内容。閲覧とは別に記録。UXで採用（D・すべて） | [成果の条件](../UC-000037/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000038](../UC-000038/ia_analysis.md) 会議記録・論点の削除 | [UX-000111](../UX-000111/ia_analysis.md) [K010](../../../02_UX/Definitions/UX-000111/ux_definition.md#k010) | 人／画面 | 明示確認した一件と削除結果。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000038/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000039](../UC-000039/ia_analysis.md) 複数案件を一覧で比べ、根拠を調べる先を選ぶ | [UX-000112](../UX-000112/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000112/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000112/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000112/ux_definition.md#k003) | 複数案件の管理者／方式指定なし | 閲覧可能な案件・比較基準・出所・時点・欠落。UXで採用（A・すべて） | [成果の条件](../UC-000039/ia_analysis.md)・[引き継ぎ](../UX-000112/ia_analysis.md) |
| [UC-000041](../UC-000041/ia_analysis.md) 実行可能な範囲を照合し、続行の可否を確認する | [UX-000113](../UX-000113/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000113/ux_definition.md#k002)・[K005](../../../02_UX/Definitions/UX-000113/ux_definition.md#k005) | 委任者／方式指定なし | 元の依頼・許可範囲・人に残る判断。UXで採用（B・すべて） | [成果の条件](../UC-000041/ia_analysis.md)・[引き継ぎ](../UX-000113/ia_analysis.md) |
| [UC-000042](../UC-000042/ia_analysis.md) 重大な影響を確認し、判断事項ごとに回答する | [UX-000113](../UX-000113/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000113/ux_definition.md#k003)・[K004](../../../02_UX/Definitions/UX-000113/ux_definition.md#k004) | 決定権限者／方式指定なし | 判断対象・影響・選択肢・決定権限。UXで採用（A・すべて） | [成果の条件](../UC-000042/ia_analysis.md)・[引き継ぎ](../UX-000113/ia_analysis.md) |
| [UC-000043](../UC-000043/ia_analysis.md) 節目ごとに依頼範囲と実績を比較する | [UX-000114](../UX-000114/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000114/ux_definition.md#k001)・[K007](../../../02_UX/Definitions/UX-000114/ux_definition.md#k007) | 依頼者／方式指定なし | 目標・節目・受入条件・未達の範囲。UXで採用（B・すべて） | [成果の条件](../UC-000043/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000031](../UC-000031/ia_analysis.md) 案件に属する作業先と基点を選ぶ | [UX-000114](../UX-000114/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000114/ux_definition.md#k002) | 作業を依頼する人／方式指定なし | 案件・リポジトリ・基点・改訂版。UXで採用（A・すべて） | [成果の条件](../UC-000031/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000045](../UC-000045/ia_analysis.md) 役別の進行と独立確認の結果を比べて全体の完了を判断する | [UX-000114](../UX-000114/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000114/ux_definition.md#k004)・[K006](../../../02_UX/Definitions/UX-000114/ux_definition.md#k006)・[K007](../../../02_UX/Definitions/UX-000114/ux_definition.md#k007)・[K009](../../../02_UX/Definitions/UX-000114/ux_definition.md#k009) | 分担を任せる人／方式指定なし | 同じ仕事・役割・確認した版・停止理由。UXで採用（B・すべて） | [成果の条件](../UC-000045/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000046](../UC-000046/ia_analysis.md) 依頼を一覧し、停止理由と判断の要否を確認する | [UX-000114](../UX-000114/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000114/ux_definition.md#k005)・[K008](../../../02_UX/Definitions/UX-000114/ux_definition.md#k008) | 進行を追う人／方式指定なし | 依頼・観測時点・停止理由・次の判断者。UXで採用（A・すべて） | [成果の条件](../UC-000046/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000047](../UC-000047/ia_analysis.md) 受入条件ごとに完了報告と実績を照合する | [UX-000114](../UX-000114/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000114/ux_definition.md#k007) | 完了を判断する人／方式指定なし | 対象版・条件別の結果・未確認事項。UXで採用（C・すべて） | [成果の条件](../UC-000047/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000042](../UC-000042/ia_analysis.md) 重大な影響を確認し、判断事項ごとに回答する | [UX-000114](../UX-000114/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000114/ux_definition.md#k008) | 決定権限者／方式指定なし | 判断対象・影響・選択肢・決定権限。UXで採用（A・すべて） | [成果の条件](../UC-000042/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000048](../UC-000048/ia_analysis.md) 残る作用を確認し、再試行か回復かを選ぶ | [UX-000114](../UX-000114/ia_analysis.md) [K009](../../../02_UX/Definitions/UX-000114/ux_definition.md#k009) | 再開を決める人／方式指定なし | 元の依頼・試行・確認済みの作用・回復義務。UXで採用（B・すべて） | [成果の条件](../UC-000048/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000050](../UC-000050/ia_analysis.md) 許可対象を確認して利用する | [UX-000115](../UX-000115/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000115/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000115/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000115/ux_definition.md#k003) | 人／画面 | 外部ログイン後の本人と許可対象。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000050/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000049](../UC-000049/ia_analysis.md) 共有先で切断した依頼を照会する | [UX-000115](../UX-000115/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000115/ux_definition.md#k007)・[K008](../../../02_UX/Definitions/UX-000115/ux_definition.md#k008) | 人／画面 | 依頼・試行・受領結果。提供義務（C・すべて）、利用者の選択（D・いずれか） | [成果の条件](../UC-000049/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000048](../UC-000048/ia_analysis.md) 残る作用を確認し、再試行か回復かを選ぶ | [UX-000115](../UX-000115/ia_analysis.md) [K009](../../../02_UX/Definitions/UX-000115/ux_definition.md#k009)・[K014](../../../02_UX/Definitions/UX-000115/ux_definition.md#k014) | 再開を決める人／方式指定なし | 元の依頼・試行・確認済みの作用・回復義務。UXで採用（B・すべて） | [成果の条件](../UC-000048/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000046](../UC-000046/ia_analysis.md) 依頼を一覧し、停止理由と判断の要否を確認する | [UX-000115](../UX-000115/ia_analysis.md) [K011](../../../02_UX/Definitions/UX-000115/ux_definition.md#k011) | 進行を追う人／方式指定なし | 依頼・観測時点・停止理由・次の判断者。UXで採用（A・すべて） | [成果の条件](../UC-000046/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000052](../UC-000052/ia_analysis.md) 権限に応じて一覧を読み、利用者・役割・登録先を変更する | [UX-000116](../UX-000116/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000116/ux_definition.md#k004) | 管理者・管理担当／画面 | 操作対象と権限の変更結果。提供義務（A・すべて） | [成果の条件](../UC-000052/ia_analysis.md)・[引き継ぎ](../UX-000116/ia_analysis.md) |
| [UC-000054](../UC-000054/ia_analysis.md) 共有画面で招待と本人を照合する | [UX-000116](../UX-000116/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000116/ux_definition.md#k007) | 招待された本人／外部ログイン | 対象環境・招待・本人の対応。提供義務（A・すべて） | [成果の条件](../UC-000054/ia_analysis.md)・[引き継ぎ](../UX-000116/ia_analysis.md) |
| [UC-000057](../UC-000057/ia_analysis.md) 共有環境で役別のAIを選び、有効な構成を確認する | [UX-000117](../UX-000117/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000117/ux_definition.md#k003)・[K004](../../../02_UX/Definitions/UX-000117/ux_definition.md#k004)・[K006](../../../02_UX/Definitions/UX-000117/ux_definition.md#k006) | 管理者・管理担当／方式指定なし | 利用環境・役・許可された候補・実効構成。UXで採用（A・すべて） | [成果の条件](../UC-000057/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000059](../UC-000059/ia_analysis.md) 画面が使えるときに停止の影響を受ける仕事を確認する | [UX-000117](../UX-000117/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000117/ux_definition.md#k008) | 障害の調査者／方式指定なし | 仕事・環境・停止箇所・観測時点。UXで採用（A・すべて） | [成果の条件](../UC-000059/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000064](../UC-000064/ia_analysis.md) 自分のデータとAIの利用範囲を確認する | [UX-000120](../UX-000120/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000120/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000120/ux_definition.md#k002) | 本人／方式指定なし | 本人・利用目的・対象データ・確認時点。UXで採用（A・すべて） | [成果の条件](../UC-000064/ia_analysis.md)・[引き継ぎ](../UX-000120/ia_analysis.md) |
| [UC-000065](../UC-000065/ia_analysis.md) 自分の情報の訂正・削除を依頼する | [UX-000120](../UX-000120/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000120/ux_definition.md#k003) | 本人／方式指定なし | 本人・対象・依頼の控え・処置範囲。UXで採用（A・すべて） | [成果の条件](../UC-000065/ia_analysis.md)・[引き継ぎ](../UX-000120/ia_analysis.md) |
| [UC-000066](../UC-000066/ia_analysis.md) 利用許可を変更・撤回し、未反映の範囲を確かめる | [UX-000120](../UX-000120/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000120/ux_definition.md#k004)・[K005](../../../02_UX/Definitions/UX-000120/ux_definition.md#k005) | 本人／方式指定なし | 本人・目的・範囲・撤回時点・反映状況。UXで採用（A・すべて） | [成果の条件](../UC-000066/ia_analysis.md)・[引き継ぎ](../UX-000120/ia_analysis.md) |
| [UC-000064](../UC-000064/ia_analysis.md) 自分のデータとAIの利用範囲を確認する | [UX-000121](../UX-000121/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000121/ux_definition.md#k002) | 本人／方式指定なし | 本人・利用目的・対象データ・確認時点。UXで採用（A・すべて） | [成果の条件](../UC-000064/ia_analysis.md)・[引き継ぎ](../UX-000121/ia_analysis.md) |
| [UC-000067](../UC-000067/ia_analysis.md) 送信先と情報を確認し、許可と結果を照合する | [UX-000121](../UX-000121/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000121/ux_definition.md#k003)・[K004](../../../02_UX/Definitions/UX-000121/ux_definition.md#k004)・[K007](../../../02_UX/Definitions/UX-000121/ux_definition.md#k007) | 外部送信を判断する人／方式指定なし | 送り先・目的・情報の版と範囲・送信結果。UXで採用（B・すべて） | [成果の条件](../UC-000067/ia_analysis.md)・[引き継ぎ](../UX-000121/ia_analysis.md) |

## 何を共通にし、何を分けるか

| 比較した論点 | 共通に保つ意味 | 固有の差・開示範囲 | 判断理由・反例 |
|---|---|---|---|
| 一覧と個別の根拠 | 現在の案件・対象・基準時点と元の記録に戻る手掛かりを保つ | 横断比較では非開示案件を隠す。会議では宿題の完了・作業の進行・報告の確認を分ける | 作業が終了しただけで宿題を完了扱いにしない |
| 操作できる範囲 | 現在の利用資格と操作別の権限を再確認する | 同じ記録でも閲覧、更新、削除の条件は異なる | 共有環境の日常管理が可能でも、初回設定や回復をその画面に依存させない。 |

## 他の経路に移るとき何を照合するか

| 相手CH-ID・接点 | 同じ対象を特定する情報 | 状態・時点・権限の再確認 | 確認不能時の扱い |
|---|---|---|---|
| [CH-000006](../CH-000006/ia_analysis.md) 会議の反映確認 | 会議・論点の識別子、対象版と依頼 | 変更前後の差と本人の開示範囲 | 結果不明を未実行とせず照合を続ける |
| [CH-000005](../CH-000005/ia_analysis.md) 管理の再開 | 対象環境と既存管理者の登録 | 初回設定の事実、旧資格の失効 | 確認不能なら初期化しない |

## 情報設計への反映

利用範囲の判断：宿題の確認と会議の編集で同じ会議記録を使っても、更新する項目は異なる。直接扱う例は[IA-000113 ロードマップ](../../Definitions/IA-000113/ia_definition.md#利用範囲)。

確認に使う項目：[IA-020073/K002](../../Definitions/IA-020073/ia_definition.md#ia-020073-k002) 依頼者の確認時点、[IA-000123/K006](../../Definitions/IA-000123/ia_definition.md#ia-000123-k006) 観測範囲の不足、[IA-020062/K009](../../Definitions/IA-020062/ia_definition.md#ia-020062-k009) 権限者の確認。

| 不足・矛盾・判断 | IA-ID／項目 | LIF-ID・REL-ID・MAP-ID | 反映内容または変更不要の根拠 |
|---|---|---|---|
| 一覧と個別の根拠 | [IA-000037](../../Definitions/IA-000037/ia_definition.md)、[IA-000039](../../Definitions/IA-000039/ia_definition.md)、[IA-000040](../../Definitions/IA-000040/ia_definition.md)、[IA-000054](../../Definitions/IA-000054/ia_definition.md) | [LIF-020009/K003](../../Definitions/LIF-020009/lif_definition.md#lif-020009-k003)、[LIF-020009/K005](../../Definitions/LIF-020009/lif_definition.md#lif-020009-k005)、[LIF-020011/K001](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k001) | 現在の案件・対象・基準時点と元の記録に戻る手掛かりを保つ。経路を替えてもこの状態の履歴を引き継ぐ。 |
| 操作できる範囲 | [IA-000036](../../Definitions/IA-000036/ia_definition.md) K003、[IA-000037](../../Definitions/IA-000037/ia_definition.md) K009〜K017 | [REL-020005](../../Definitions/REL-020005/rel_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md) | 同じ記録でも閲覧、更新、削除の条件は異なる。利用条件に主体と方式を残し、同じ対象の型を増やさない。 |

## 未決事項と下流への引き渡し

画面を移った後も停止理由を許された範囲で知り、元の会議に戻れるか。内部通信は利用者の経路変更に数えない。

UIは許された範囲で「一覧と個別の根拠」の見分け方を、SPECは「操作できる範囲」の判断条件を照合する。品質保証では「作業が終了しただけで宿題を完了扱いにしない」を反例とし、検証した対象版と検証手順の版を区別する。

## Checklist

- [x] 同じチャネルを利用する仕事を横断して比較した
- [x] 共通条件・固有差・不足の判断を根拠へ戻せる
- [x] 他経路との照合不能や許可の違いを確認した
- [x] 定義への反映と未決事項を区別した
