# CH-000002 成果物・記録の情報設計分析

> IAは採用済み。UIへ全件移行し、改訂版のSPECへの移行判断は保留。

成果物種別: CH別IA分析

- 分析対象: [CH-000002](../../../02_UX/Definitions/CH-000002/channel_definition.md)
- 入力版・承認範囲・除外: [8acc49e64957・UX承認範囲](../../../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)と[今回の改訂範囲・移行判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。要求指定とUXで選んだ経路を含む。見送り・検討中の経路は除く。[利用段階の逆引き](../../../02_UX/03_Journey_Map.md#利用チャネルの全体像)

> 差し戻し後の経路と役割を含む。表の「UXで採用」は製品の提供方針であり、要求による方式指定とは区別する。

## どの仕事を比較したか

| UC-ID・操作 | UX-ID・段階 | 主体・方式 | 必要な情報・利用条件 | 根拠となる分析 |
|---|---|---|---|---|
| [UC-000082](../UC-000082/ia_analysis.md) 廃止後に引き渡された結果を確認する | [UX-000116](../UX-000116/ia_analysis.md) [K016](../../../02_UX/Definitions/UX-000116/ux_definition.md#k016) | 組織の引受担当者／方式指定なし | 受領範囲だけで確認結果を追記。元の権限を復活させない。 UXで採用（B・すべて） | [成果の条件](../UC-000082/ia_analysis.md)・[引き継ぎ](../UX-000116/ia_analysis.md) |
| [UC-000001](../UC-000001/ia_analysis.md) 規則を開くかAIに手掛かりを尋ねる | [UX-000101](../UX-000101/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000101/ux_definition.md#k003) | 人・AI／方式指定なし | 着手の前提と残る問い。利用者の選択（B・いずれか） | [成果の条件](../UC-000001/ia_analysis.md)・[引き継ぎ](../UX-000101/ia_analysis.md) |
| [UC-000002](../UC-000002/ia_analysis.md) 現行の規則を特定する | [UX-000101](../UX-000101/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000101/ux_definition.md#k002) | 人・AI／方式指定なし | 適用する規則の原文。提供義務（A・すべて） | [成果の条件](../UC-000002/ia_analysis.md)・[引き継ぎ](../UX-000101/ia_analysis.md) |
| [UC-000003](../UC-000003/ia_analysis.md) 見出しと具体例を読む | [UX-000101](../UX-000101/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000101/ux_definition.md#k002) | 人・AI／方式指定なし | 見出しと具体例の文脈。提供義務（A・すべて） | [成果の条件](../UC-000003/ia_analysis.md)・[引き継ぎ](../UX-000101/ia_analysis.md) |
| [UC-000005](../UC-000005/ia_analysis.md) 当初の問題と実績を読み比べ、未解消の点を残す | [UX-000102](../UX-000102/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000102/ux_definition.md#k003)・[K008](../../../02_UX/Definitions/UX-000102/ux_definition.md#k008)・[K009](../../../02_UX/Definitions/UX-000102/ux_definition.md#k009) | 成果を確かめる人／方式指定なし | 対象者・比較条件・当初の根拠・実績。UXで採用（A・すべて） | [成果の条件](../UC-000005/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000006](../UC-000006/ia_analysis.md) 構想と採用済みの範囲を記録で照合する | [UX-000102](../UX-000102/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000102/ux_definition.md#k004) | 計画担当者／方式指定なし | 構想・採用範囲・判断時点・次の観測。UXで採用（A・すべて） | [成果の条件](../UC-000006/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000008](../UC-000008/ia_analysis.md) 定義と関係図で情報の意味を突き合わせる | [UX-000102](../UX-000102/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000102/ux_definition.md#k005) | 情報設計者／方式指定なし | 元の事例・項目の意味・識別と関係。UXで採用（A・すべて） | [成果の条件](../UC-000008/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000009](../UC-000009/ia_analysis.md) 成功・失敗・取消の例を仕様と照らす | [UX-000102](../UX-000102/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000102/ux_definition.md#k005) | 仕様を決める人／方式指定なし | 対象の操作・前提・失敗や取消後の結果。UXで採用（A・すべて） | [成果の条件](../UC-000009/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000010](../UC-000010/ia_analysis.md) 見本と比較条件を読み、設計意図との差を記す | [UX-000102](../UX-000102/ia_analysis.md) [K006](../../../02_UX/Definitions/UX-000102/ux_definition.md#k006) | 見本を選ぶ人／方式指定なし | 見本の版・利用条件・比較範囲。UXで採用（A・すべて） | [成果の条件](../UC-000010/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000007](../UC-000007/ia_analysis.md) 比較条件と選んだ体験の理由を引き渡す | [UX-000102](../UX-000102/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000102/ux_definition.md#k007) | 体験設計者／方式指定なし | 利用者・代表場面・現状との差・選択理由。UXで採用（B・すべて） | [成果の条件](../UC-000007/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000011](../UC-000011/ia_analysis.md) 選んだ案と出典・残る疑問を記録する | [UX-000102](../UX-000102/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000102/ux_definition.md#k007) | 専門判断者／方式指定なし | 対案・根拠・未確認の点・判断者。UXで採用（B・すべて） | [成果の条件](../UC-000011/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000012](../UC-000012/ia_analysis.md) 見本と実装の版を照合し、差を担当者に返す | [UX-000102](../UX-000102/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000102/ux_definition.md#k008)・[K009](../../../02_UX/Definitions/UX-000102/ux_definition.md#k009) | 検証担当者／方式指定なし | 基準にした見本・実装版・場面・差。UXで採用（A・すべて） | [成果の条件](../UC-000012/ia_analysis.md)・[引き継ぎ](../UX-000102/ia_analysis.md) |
| [UC-000006](../UC-000006/ia_analysis.md) 構想と採用済みの範囲を記録で照合する | [UX-000103](../UX-000103/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000103/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000103/ux_definition.md#k003) | 計画担当者／方式指定なし | 構想・採用範囲・判断時点・次の観測。UXで採用（A・すべて） | [成果の条件](../UC-000006/ia_analysis.md)・[引き継ぎ](../UX-000103/ia_analysis.md) |
| [UC-000014](../UC-000014/ia_analysis.md) 工程の現在地を読む・尋ねる | [UX-000104](../UX-000104/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000104/ux_definition.md#k001) | 人・AI／方式指定なし | 工程の決定と未解決事項。利用者の選択（B・いずれか） | [成果の条件](../UC-000014/ia_analysis.md)・[引き継ぎ](../UX-000104/ia_analysis.md) |
| [UC-000015](../UC-000015/ia_analysis.md) 移行の根拠を照合する | [UX-000104](../UX-000104/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000104/ux_definition.md#k004)・[K007](../../../02_UX/Definitions/UX-000104/ux_definition.md#k007) | 人・AI／方式指定なし | 判断に使った版と移行範囲。利用者の選択（B・いずれか） | [成果の条件](../UC-000015/ia_analysis.md)・[引き継ぎ](../UX-000104/ia_analysis.md) |
| [UC-000016](../UC-000016/ia_analysis.md) 作成者とは独立に対象版を読み、指摘を返す | [UX-000104](../UX-000104/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000104/ux_definition.md#k005)・[K010](../../../02_UX/Definitions/UX-000104/ux_definition.md#k010) | 独立確認者／方式指定なし | 対象版・確認範囲・独立した指摘。UXで採用（A・すべて） | [成果の条件](../UC-000016/ia_analysis.md)・[引き継ぎ](../UX-000104/ia_analysis.md) |
| [UC-000017](../UC-000017/ia_analysis.md) 同じ版の全結果と是正後の確認を照合する | [UX-000104](../UX-000104/ia_analysis.md) [K006](../../../02_UX/Definitions/UX-000104/ux_definition.md#k006)・[K010](../../../02_UX/Definitions/UX-000104/ux_definition.md#k010) | 監査担当者／方式指定なし | 固定版・必要な全結果・処置と再確認。UXで採用（A・すべて） | [成果の条件](../UC-000017/ia_analysis.md)・[引き継ぎ](../UX-000104/ia_analysis.md) |
| [UC-000018](../UC-000018/ia_analysis.md) 正式な成果物から引き渡し範囲を確認する | [UX-000104](../UX-000104/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000104/ux_definition.md#k008)・[K009](../../../02_UX/Definitions/UX-000104/ux_definition.md#k009) | 後続工程の担当者／方式指定なし | 前工程の正式版・承認範囲・残件。UXで採用（A・すべて） | [成果の条件](../UC-000018/ia_analysis.md)・[引き継ぎ](../UX-000104/ia_analysis.md) |
| [UC-000013](../UC-000013/ia_analysis.md) 根拠を上流へ差し戻す | [UX-000104](../UX-000104/ia_analysis.md) [K011](../../../02_UX/Definitions/UX-000104/ux_definition.md#k011) | 人・AI／方式指定なし | 見直しの根拠。提供義務（A・すべて） | [成果の条件](../UC-000013/ia_analysis.md)・[引き継ぎ](../UX-000104/ia_analysis.md) |
| [UC-000013](../UC-000013/ia_analysis.md) 根拠を上流へ差し戻す | [UX-000106](../UX-000106/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000106/ux_definition.md#k004) | 人・AI／方式指定なし | 見送り当時の前提と現在の差。判断者に差し戻す根拠。提供義務（A・すべて） | [成果の条件](../UC-000013/ia_analysis.md)・[引き継ぎ](../UX-000106/ia_analysis.md) |
| [UC-000019](../UC-000019/ia_analysis.md) 規則を改定対象として見直す | [UX-000105](../UX-000105/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000105/ux_definition.md#k002) | 人・AI／方式指定なし | 改定前の規則と差分。提供義務（A・すべて） | [成果の条件](../UC-000019/ia_analysis.md)・[引き継ぎ](../UX-000105/ia_analysis.md) |
| [UC-000020](../UC-000020/ia_analysis.md) 検査結果と確認できなかった範囲を読む | [UX-000105](../UX-000105/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000105/ux_definition.md#k003) | 作成者・独立確認者（人または許可されたAI）／方式指定なし | 対象版・検査範囲・結果と未確認箇所。UXで採用（B・すべて） | [成果の条件](../UC-000020/ia_analysis.md)・[引き継ぎ](../UX-000105/ia_analysis.md) |
| [UC-000021](../UC-000021/ia_analysis.md) 試験の根拠を読み、追加で確かめる範囲を選ぶ | [UX-000105](../UX-000105/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000105/ux_definition.md#k004)・[K005](../../../02_UX/Definitions/UX-000105/ux_definition.md#k005) | 試験を選ぶ人／方式指定なし | 検証義務・試験層・対象版・未評価範囲。UXで採用（A・すべて） | [成果の条件](../UC-000021/ia_analysis.md)・[引き継ぎ](../UX-000105/ia_analysis.md) |
| [UC-000017](../UC-000017/ia_analysis.md) 同じ版の全結果と是正後の確認を照合する | [UX-000105](../UX-000105/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000105/ux_definition.md#k005)・[K007](../../../02_UX/Definitions/UX-000105/ux_definition.md#k007) | 監査担当者／方式指定なし | 固定版・必要な全結果・処置と再確認。UXで採用（A・すべて） | [成果の条件](../UC-000017/ia_analysis.md)・[引き継ぎ](../UX-000105/ia_analysis.md) |
| [UC-000022](../UC-000022/ia_analysis.md) 検証結果を読み直す | [UX-000105](../UX-000105/ia_analysis.md) [K006](../../../02_UX/Definitions/UX-000105/ux_definition.md#k006)・[K008](../../../02_UX/Definitions/UX-000105/ux_definition.md#k008) | 人・AI／方式指定なし | 対象版ごとの品質判断。提供義務（A・すべて） | [成果の条件](../UC-000022/ia_analysis.md)・[引き継ぎ](../UX-000105/ia_analysis.md) |
| [UC-000024](../UC-000024/ia_analysis.md) 保留理由を記し、元の記録に結果を反映する | [UX-000105](../UX-000105/ia_analysis.md) [K009](../../../02_UX/Definitions/UX-000105/ux_definition.md#k009) | 計画担当者／方式指定なし | 追跡先・保留理由・担当・見直し条件。UXで採用（A・すべて） | [成果の条件](../UC-000024/ia_analysis.md)・[引き継ぎ](../UX-000105/ia_analysis.md) |
| [UC-000023](../UC-000023/ia_analysis.md) 作業記録から変更理由をたどる | [UX-000106](../UX-000106/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000106/ux_definition.md#k001)・[K003](../../../02_UX/Definitions/UX-000106/ux_definition.md#k003) | 人・AI／方式指定なし | 変更記録と判断根拠。提供義務（A・すべて） | [成果の条件](../UC-000023/ia_analysis.md)・[引き継ぎ](../UX-000106/ia_analysis.md) |
| [UC-000025](../UC-000025/ia_analysis.md) 以前の推論を次の仕事へ渡す | [UX-000106](../UX-000106/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000106/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000106/ux_definition.md#k003) | 人・AI／方式指定なし | 推論の前提と時点。提供義務（A・すべて） | [成果の条件](../UC-000025/ia_analysis.md)・[引き継ぎ](../UX-000106/ia_analysis.md) |
| [UC-000026](../UC-000026/ia_analysis.md) 共有環境なしで対象を開く | [UX-000107](../UX-000107/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000107/ux_definition.md#k001)・[K005](../../../02_UX/Definitions/UX-000107/ux_definition.md#k005) | 人・AI／方式指定なし | 手元の版と未コミットの変更。提供義務（A・すべて） | [成果の条件](../UC-000026/ia_analysis.md)・[引き継ぎ](../UX-000107/ia_analysis.md) |
| [UC-000030](../UC-000030/ia_analysis.md) 案件の現況を把握する | [UX-000108](../UX-000108/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000108/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000108/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000108/ux_definition.md#k003)・[K005](../../../02_UX/Definitions/UX-000108/ux_definition.md#k005) | 人・AI／方式指定なし | 同じ案件の時点と根拠。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000030/ia_analysis.md)・[引き継ぎ](../UX-000108/ia_analysis.md) |
| [UC-000032](../UC-000032/ia_analysis.md) 期限を置くかどうかの決定と根拠を記す | [UX-000109](../UX-000109/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000109/ux_definition.md#k002) | 計画担当者／方式指定なし | 版または作業・期日・変更理由・判断者。UXで採用（B・すべて） | [成果の条件](../UC-000032/ia_analysis.md)・[引き継ぎ](../UX-000109/ia_analysis.md) |
| [UC-000024](../UC-000024/ia_analysis.md) 保留理由を記し、元の記録に結果を反映する | [UX-000110](../UX-000110/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000110/ux_definition.md#k002)・[K004](../../../02_UX/Definitions/UX-000110/ux_definition.md#k004) | 計画担当者／方式指定なし | 追跡先・保留理由・担当・見直し条件。UXで採用（A・すべて） | [成果の条件](../UC-000024/ia_analysis.md)・[引き継ぎ](../UX-000110/ia_analysis.md) |
| [UC-000034](../UC-000034/ia_analysis.md) 会議当時の根拠と決定の反映先を照合する | [UX-000111](../UX-000111/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000111/ux_definition.md#k001)・[K004](../../../02_UX/Definitions/UX-000111/ux_definition.md#k004)・[K006](../../../02_UX/Definitions/UX-000111/ux_definition.md#k006) | 会議の参加者／方式指定なし | 会議と発言・候補・判断者・反映先。UXで採用（A・すべて） | [成果の条件](../UC-000034/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000037](../UC-000037/ia_analysis.md) 元の約束に結び付けて進捗を記す | [UX-000111](../UX-000111/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000111/ux_definition.md#k008) | 宿題の担当者／方式指定なし | 宿題・当時の約束・最新報告・依頼者確認。UXで採用（A・すべて） | [成果の条件](../UC-000037/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000039](../UC-000039/ia_analysis.md) 元の根拠を確認し、比較時点と結果を資料に残す | [UX-000112](../UX-000112/ia_analysis.md) [K004](../../../02_UX/Definitions/UX-000112/ux_definition.md#k004) | 複数案件の管理者／方式指定なし | 閲覧可能な案件・比較基準・出所・時点・欠落。UXで採用（C・すべて） | [成果の条件](../UC-000039/ia_analysis.md)・[引き継ぎ](../UX-000112/ia_analysis.md) |
| [UC-000047](../UC-000047/ia_analysis.md) 完了報告と検証根拠を読み返す | [UX-000114](../UX-000114/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000114/ux_definition.md#k007) | 完了を判断する人／方式指定なし | 対象版・条件別の結果・未確認事項。UXで採用（A・すべて） | [成果の条件](../UC-000047/ia_analysis.md)・[引き継ぎ](../UX-000114/ia_analysis.md) |
| [UC-000055](../UC-000055/ia_analysis.md) 固定版の案内で使えるツールと起動方法を確認する | [UX-000117](../UX-000117/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000117/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000117/ux_definition.md#k002) | 基盤の導入担当者／方式指定なし | 取り込んだ版・対応ツール・起動条件。UXで採用（A・すべて） | [成果の条件](../UC-000055/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000056](../UC-000056/ia_analysis.md) 候補の変更点と利用条件を読み、有効化の判断を記す | [UX-000117](../UX-000117/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000117/ux_definition.md#k001)・[K003](../../../02_UX/Definitions/UX-000117/ux_definition.md#k003)・[K004](../../../02_UX/Definitions/UX-000117/ux_definition.md#k004) | 更新担当者／方式指定なし | 候補版・現行版・確認結果・有効化の判断。UXで採用（A・すべて） | [成果の条件](../UC-000056/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000058](../UC-000058/ia_analysis.md) 更新前の版と復旧条件を読み返す | [UX-000117](../UX-000117/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000117/ux_definition.md#k005) | 更新担当者／方式指定なし | 環境・以前の有効版・復旧結果。UXで採用（A・すべて） | [成果の条件](../UC-000058/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000060](../UC-000060/ia_analysis.md) 残った資源と回復結果を記録で照合する | [UX-000117](../UX-000117/ia_analysis.md) [K011](../../../02_UX/Definitions/UX-000117/ux_definition.md#k011)・[K014](../../../02_UX/Definitions/UX-000117/ux_definition.md#k014) | 復旧担当者／方式指定なし | 作業・資源の所有者・回復義務・観測結果。UXで採用（A・すべて） | [成果の条件](../UC-000060/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000061](../UC-000061/ia_analysis.md) 保持の根拠と清掃対象を読み分ける | [UX-000117](../UX-000117/ia_analysis.md) [K012](../../../02_UX/Definitions/UX-000117/ux_definition.md#k012) | 実行環境の管理者／方式指定なし | 保持条件・参照状況・回復に必要な記録。UXで採用（A・すべて） | [成果の条件](../UC-000061/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000064](../UC-000064/ia_analysis.md) 利用条件の原文と説明時の範囲を読み直す | [UX-000120](../UX-000120/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000120/ux_definition.md#k002) | 本人／方式指定なし | 本人・利用目的・対象データ・確認時点。UXで採用（B・すべて） | [成果の条件](../UC-000064/ia_analysis.md)・[引き継ぎ](../UX-000120/ia_analysis.md) |
| [UC-000065](../UC-000065/ia_analysis.md) 本人に開示できる依頼の控えと受付範囲を読む | [UX-000120](../UX-000120/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000120/ux_definition.md#k003) | 本人／方式指定なし | 本人・対象・依頼の控え・処置範囲。UXで採用（B・すべて） | [成果の条件](../UC-000065/ia_analysis.md)・[引き継ぎ](../UX-000120/ia_analysis.md) |
| [UC-000068](../UC-000068/ia_analysis.md) 出所と利用条件を読み、採否の理由を記す | [UX-000121](../UX-000121/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000121/ux_definition.md#k005)・[K006](../../../02_UX/Definitions/UX-000121/ux_definition.md#k006) | 情報の採否を決める人／方式指定なし | 出所・取得時点・利用条件・採否と理由。UXで採用（A・すべて） | [成果の条件](../UC-000068/ia_analysis.md)・[引き継ぎ](../UX-000121/ia_analysis.md) |
| [UC-000010](../UC-000010/ia_analysis.md) 見本と比較条件を読み、設計意図との差を記す | [UX-000122](../UX-000122/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000122/ux_definition.md#k002) | 見本を選ぶ人／方式指定なし | 見本の版・利用条件・比較範囲。UXで採用（A・すべて） | [成果の条件](../UC-000010/ia_analysis.md)・[引き継ぎ](../UX-000122/ia_analysis.md) |
| [UC-000075](../UC-000075/ia_analysis.md) 画面を開けないときに利用案内で次の確認先を調べる | [UX-000117](../UX-000117/ia_analysis.md) [K016](../../../02_UX/Definitions/UX-000117/ux_definition.md#k016) | 共有環境の利用者／方式指定なし | 利用先・接続を試した時点・症状。UXで採用（E・すべて） | [成果の条件](../UC-000075/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |

## 何を共通にし、何を分けるか

| 比較した論点 | 共通に保つ意味 | 固有の差・開示範囲 | 判断理由・反例 |
|---|---|---|---|
| 原本と後から作った要約 | 作成元、対象版、記録時点と責任者を保つ | 監査の対象版は固定し、宿題の最新報告は当時の約束と時点を分ける | 過去の約束を最新の報告で置き換えると未履行を発見できない |
| 根拠を開ける範囲 | 要約から読める原本にだけ戻す | 比較資料の配布先と各案件の閲覧範囲は一致するとは限らない | 共有した集計から非開示の案件数を逆算させない。 |

## 他の経路に移るとき何を照合するか

| 相手CH-ID・接点 | 同じ対象を特定する情報 | 状態・時点・権限の再確認 | 確認不能時の扱い |
|---|---|---|---|
| [CH-000003](../CH-000003/ia_analysis.md) 対話による照会 | 同じ記録の版・引用箇所 | 共有範囲と現在の閲覧権限 | 読めない内容を推測せず、許された原本へ戻る |
| [CH-000004](../CH-000004/ia_analysis.md) 一覧から原本 | 案件・観測時点・比較条件 | 当時と現在の差、開示範囲 | 比較を保留し観測時点を示す |

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [11](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-11)・UX-000116/K016 | 組織の引受担当者・廃止後に引き渡された結果を確認する | [IA-020170](../../Definitions/IA-020170/ia_definition.md) 参照・更新 | [IA-020164](../../Definitions/IA-020164/ia_definition.md)・[IA-020165](../../Definitions/IA-020165/ia_definition.md) | 受領範囲だけで確認結果を追記。元の権限を復活させない。 閉鎖した画面に依存しない。未確認なら指定済みの確認先に照会し、完了を保留。 |
| [15](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-15)・UX-000101/K002 | 適用先の責任者・標準の適用終了を記録する | [IA-020146](../../Definitions/IA-020146/ia_definition.md) 参照・更新 | [IA-020145](../../Definitions/IA-020145/ia_definition.md) | 過去の有効範囲は残す。 未確認の入口を残し、記録や他案件の設定を削除しない。 |
| [17](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-17)・UX-000107/K001 | 手元の開発者・今回の場所と利用できる範囲を確かめる | [IA-020049](../../Definitions/IA-020049/ia_definition.md)・[IA-020113](../../Definitions/IA-020113/ia_definition.md) 参照 | [IA-020111](../../Definitions/IA-020111/ia_definition.md) | 手元で使える条件のみ。 共有が必要な処置だけを保留し、手元の作業は継続。 |
| [18](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-18)・UX-000107/K005 | 手元の開発者・閉じる前に未処理の仕事を確認する | [IA-020049](../../Definitions/IA-020049/ia_definition.md)・[IA-020053](../../Definitions/IA-020053/ia_definition.md)・[IA-020094](../../Definitions/IA-020094/ia_definition.md) 参照 | [IA-020104](../../Definitions/IA-020104/ia_definition.md) | 未保存と結果未確認を区別。 再開時には保存記録と実行結果を別に照合。 |
| [22](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-22)・UX-000117/K003 | 更新担当者・旧版を候補として評価する | [IA-020145](../../Definitions/IA-020145/ia_definition.md)・[IA-020146](../../Definitions/IA-020146/ia_definition.md) 参照 | [IA-020147](../../Definitions/IA-020147/ia_definition.md) | 復旧未確認を正常更新後の状態にしない。 失敗時のK005を使って無条件に戻さない。 |

利用範囲の判断：規則の改定案、宿題の報告、比較結果は別の記録。追記と元の記録の置換を分ける。直接扱う例は[IA-000011 案内と参照先](../../Definitions/IA-000011/ia_definition.md#利用範囲)。

確認に使う項目：[IA-000122/K005](../../Definitions/IA-000122/ia_definition.md#ia-000122-k005) 比較結果、[IA-000123/K004](../../Definitions/IA-000123/ia_definition.md#ia-000123-k004) 観測点、[IA-000014/K008](../../Definitions/IA-000014/ia_definition.md#ia-000014-k008) 移行判断。

| 不足・矛盾・判断 | IA-ID／項目 | LIF-ID・REL-ID・MAP-ID | 反映内容または変更不要の根拠 |
|---|---|---|---|
| 原本と後から作った要約 | [IA-000036](../../Definitions/IA-000036/ia_definition.md)、[IA-000037](../../Definitions/IA-000037/ia_definition.md)、[IA-000040](../../Definitions/IA-000040/ia_definition.md) | [LIF-000002/K001](../../Definitions/LIF-000002/lif_definition.md#lif-000002-k001) | 作成元、対象版、記録時点と責任者を保つ。経路を替えてもこの状態の履歴を引き継ぐ。 |
| 根拠を開ける範囲 | [IA-000036](../../Definitions/IA-000036/ia_definition.md) K003、[IA-000037](../../Definitions/IA-000037/ia_definition.md) K009〜K017 | [REL-020015](../../Definitions/REL-020015/rel_definition.md)、[MAP-000002](../../Definitions/MAP-000002/map_definition.md) | 比較資料の配布先と各案件の閲覧範囲は一致するとは限らない。利用条件に主体と方式を残し、同じ対象の型を増やさない。 |
| 共有環境の利用 | [IA-020162](../../Definitions/IA-020162/ia_definition.md) | [MAP-000004](../../Definitions/MAP-000004/map_definition.md) | 画面を開く前に読める案内は共有先と版で識別する。稼働状態そのものを転記しない。 |

## 未決事項と下流への引き渡し

比較後の更新で比較時の根拠を失わないこと。配布可否を決められなければ原本の管理者へ戻す。

UIは許された範囲で「原本と後から作った要約」の見分け方を、SPECは「根拠を開ける範囲」の判断条件を照合する。品質保証では「過去の約束を最新の報告で置き換えると未履行を発見できない」を反例とし、検証した対象版と検証手順の版を区別する。

## Checklist

- [x] 同じチャネルを利用する仕事を横断して比較した
- [x] 共通条件・固有差・不足の判断を根拠へ戻せる
- [x] 他経路との照合不能や許可の違いを確認した
- [x] 定義への反映と未決事項を区別した
