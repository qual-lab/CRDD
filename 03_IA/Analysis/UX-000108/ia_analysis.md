# IA分析: プロジェクトの現在地を判断する

成果物種別: IA分析
分析対象: [UX-000108](../../../02_UX/Definitions/UX-000108/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 案件の状況から次の仕事を選びたい | K001 | 対象案件・観測時点・閲覧可能な範囲 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 現況と出所 | [IA-000119](../../Definitions/IA-000119/ia_definition.md)<br>[IA-000120](../../Definitions/IA-000120/ia_definition.md) | 運営者が観測点を選択 | UC-000030<br>UC-000028 |
| K002 | 残作業・期限・問い | [IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020041](../../Definitions/IA-020041/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md) | 担当が記録から確認 | UC-000030 |
| K003 | 停止理由と見通し | [IA-000121](../../Definitions/IA-000121/ia_definition.md)<br>[IA-020038](../../Definitions/IA-020038/ia_definition.md) | 運営者が見直し条件を指定 | UC-000030 |
| K004 | 作業と差分 | [IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-000133](../../Definitions/IA-000133/ia_definition.md)<br>[IA-020053](../../Definitions/IA-020053/ia_definition.md)<br>[IA-020054](../../Definitions/IA-020054/ia_definition.md)<br>[IA-020051](../../Definitions/IA-020051/ia_definition.md)<br>[IA-020052](../../Definitions/IA-020052/ia_definition.md) | 開発者が同じ対象へ復帰 | UC-000027 |
| K005 | 会議結果と宿題 | [IA-000120](../../Definitions/IA-000120/ia_definition.md)<br>[IA-020032](../../Definitions/IA-020032/ia_definition.md)<br>[IA-000119](../../Definitions/IA-000119/ia_definition.md)<br>[IA-020060](../../Definitions/IA-020060/ia_definition.md)<br>[IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020070](../../Definitions/IA-020070/ia_definition.md) | 担当者が現在の記録へ接続 | UC-000030 |
| K006 | 管理元と基点 | [IA-020035](../../Definitions/IA-020035/ia_definition.md)<br>[IA-020050](../../Definitions/IA-020050/ia_definition.md) | 担当者が所管を照合 | UC-000031 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K001 対話や記録の要約から案件を選び直すときは、同名の別案件なら選択に戻す。

比較・日程・宿題の照会から戻るときは、同じ案件の残作業に新しい根拠を照合する。委任・調査には対象と判断待ちの範囲を渡す。

[ドメイン理解：計画・作業](../../../01_Discovery/02_Domain_Understanding.md#planning-and-work)と照合し、目標の達成、個々の作業の完了、期限の見通しは独立して確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→停止 | 要約との食い違い | 管理元の観測点 | 要約で実行 |
| K003→UX-000109/K001 | 期限の対象 | 見通しの算出時点 | 古い日程で続行 |
| K003→UX-000112/K001 | 案件と観測点 | 比較可能範囲 | 未取得をゼロとする |
| K003→UX-000102/K001 | 困りごとと出所 | 当事者の理解 | 仮説を採用 |
| K003→UX-000114/K001 | 仕事の目的 | 委任範囲 | 担当の権限まで渡す |
| K003→K004 | 案件と残作業 | 対象の作業領域 | 別作業へ移る |
| K003→K005 | 宿題の出所 | 会議時点と現在 | 当時の状態を流用 |
| K003→K006 | 案件と役割 | 記録を持つ場所 | 任意の複製を選ぶ |
| K004→UX-000107/K001 | 作業の基点 | 手元の差分 | 別件を変更 |
| K005→UX-000111/K007 | 会議と宿題の対応 | 現在の担当と結果 | 会議で完了 |
| K005→停止 | 見えない宿題 | 結果の所管 | 残件なし |
| K006→停止 | 競合する管理元 | 一意な基点 | 任意の場所を操作 |
| K006→終了 | 特定した対象 | 操作可能な範囲 | 特定だけで変更可 |

---

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [12](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-12)・UX-000108/K006 | 作業を依頼する人・移転後の作業先を選び直す | [IA-020032](../../Definitions/IA-020032/ia_definition.md)・[IA-020047](../../Definitions/IA-020047/ia_definition.md) 参照 | [IA-020129](../../Definitions/IA-020129/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 識別不能なら再指定。 不一致なら未特定で戻る。会話での選択にも同じ条件を適用。 |

利用範囲の判断：K002で残件の根拠、K003で停止理由、K005で会議後の変化を同じ案件に照合する。K001の人・AI（CH-000002）は[IA-000119 プロジェクトの現在地](../../Definitions/IA-000119/ia_definition.md#利用範囲)を参照、K006の作業を依頼する人（CH-000004）は[IA-020032 プロジェクト](../../Definitions/IA-020032/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000002](../CH-000002/ia_analysis.md)、[CH-000003](../CH-000003/ia_analysis.md)、[CH-000004](../CH-000004/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-000119](../../Definitions/IA-000119/ia_definition.md)<br>[IA-000120](../../Definitions/IA-000120/ia_definition.md) | 利用 | 現況の要約から確認時点へ戻る |
| K002 | [IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020041](../../Definitions/IA-020041/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md) | 利用 | 残作業と未回答の判断を分ける |
| K003 | [IA-000121](../../Definitions/IA-000121/ia_definition.md)<br>[IA-020038](../../Definitions/IA-020038/ia_definition.md) | 利用 | 期限の超過と見込みの悪化を区別する |
| K004 | [IA-020051](../../Definitions/IA-020051/ia_definition.md)<br>[IA-020052](../../Definitions/IA-020052/ia_definition.md) | 利用 | 作業が生んだ差を元の版に結ぶ |
| K005 | [IA-020059](../../Definitions/IA-020059/ia_definition.md)<br>[IA-020070](../../Definitions/IA-020070/ia_definition.md) | 利用 | 決定と実施状況を取り違えない |
| K006 | [IA-020035](../../Definitions/IA-020035/ia_definition.md)<br>[IA-020050](../../Definitions/IA-020050/ia_definition.md) | 利用 | 要約の対象と実際の作業場所を一致させる |
| 未完了事項 | [LIF-000006/K003](../../Definitions/LIF-000006/lif_definition.md#lif-000006-k003) | 利用 | 宿題や未完了事項の現在は管理元で確認する |
| 期限と宿題 | [LIF-020005/K001](../../Definitions/LIF-020005/lif_definition.md#lif-020005-k001)<br>[LIF-020005/K002](../../Definitions/LIF-020005/lif_definition.md#lif-020005-k002)<br>[LIF-020009/K003](../../Definitions/LIF-020009/lif_definition.md#lif-020009-k003) | 利用 | 会議の時点とは別に、現在の期限と引き受けた仕事の達成を確認する |
| K005 | [IA-000120](../../Definitions/IA-000120/ia_definition.md)<br>[IA-020032](../../Definitions/IA-020032/ia_definition.md)<br>[IA-000119](../../Definitions/IA-000119/ia_definition.md)<br>[IA-020060](../../Definitions/IA-020060/ia_definition.md) | 利用 | 会議後に新しく分かったリスクに絞って相談できる。 |
| K004 | [IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-000133](../../Definitions/IA-000133/ia_definition.md)<br>[IA-020053](../../Definitions/IA-020053/ia_definition.md)<br>[IA-020054](../../Definitions/IA-020054/ia_definition.md) | 利用 | 意図と実際の変更を並べて説明できる。 |
| UX-000108 | [REL-020012](../../Definitions/REL-020012/rel_definition.md) | 利用 | 進捗の要約から停止の根拠に戻る。誰のどの判断があれば仕事が進むか分かる。 |
| UX-000108 | [REL-020002](../../Definitions/REL-020002/rel_definition.md) | 利用 | 会議から今の案件の状況を知る。会議後に新しく分かったリスクに絞って相談できる。 |
| UX-000108 | [REL-000003](../../Definitions/REL-000003/rel_definition.md) | 利用 | 変更から実際に直した箇所を読む。意図と実際の変更を並べて説明できる。 |

照合する情報マップ：[MAP-000001](../../Definitions/MAP-000001/map_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　次の作業から根拠の記録と作業する場所を一意に特定できるか。

後続の照合：UIでは「現在地の根拠と作業の基点」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
