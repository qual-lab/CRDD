# IA分析: 人が必要な判断を行う

成果物種別: IA分析
分析対象: [UX-000113](../../../02_UX/Definitions/UX-000113/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| AIに任せる前、または進行中に人の判断が要る | K001 | 目的と委任予定の範囲 |
| 進行中の依頼で、委任範囲を超える判断が生じた | K003 | 進行中の依頼・止めた処置と問い |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 目的と委任範囲 | [IA-020001](../../Definitions/IA-020001/ia_definition.md)<br>[IA-020002](../../Definitions/IA-020002/ia_definition.md) | 依頼者が対象を指定 | UC-000040<br>UC-000041 |
| K002 | 許可と停止条件 | [IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020086](../../Definitions/IA-020086/ia_definition.md)<br>[IA-020085](../../Definitions/IA-020085/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md)<br>[IA-020025](../../Definitions/IA-020025/ia_definition.md)<br>[IA-020003](../../Definitions/IA-020003/ia_definition.md) | 実行役が照合 | UC-000042<br>UC-000041 |
| K003 | 問いと選択肢 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020009](../../Definitions/IA-020009/ia_definition.md)<br>[IA-020010](../../Definitions/IA-020010/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020006](../../Definitions/IA-020006/ia_definition.md) | 担当が不足を提示 | UC-000042<br>UC-000041 |
| K004 | 人の回答と効力 | [IA-020010](../../Definitions/IA-020010/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020006](../../Definitions/IA-020006/ia_definition.md)<br>[IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020009](../../Definitions/IA-020009/ia_definition.md) | 権限者が範囲を決定 | UC-000042 |
| K005 | 実際の反映先 | [IA-020012](../../Definitions/IA-020012/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md) | 実行役が結果を報告 | UC-000041 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K002 会話と画面で判断事項・権限者と回答時点をそろえ、回答不明なら同じ問いの確認へ戻る。

人には回答対象・影響と代替案だけを渡す。回答を受けた役は、同じ依頼の現在の権限で許された部分だけを再開する。

[ドメイン理解：委任・引き継ぎ](../../../01_Discovery/02_Domain_Understanding.md#delegation-and-handoff)と照合し、実施を任せた範囲と、成果を受け入れる権限を区別する。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→終了 | 既存の許可 | 対象・操作の一致 | 同じ判断を再要求 |
| K002→K003 | 境界を越える処置 | 権限者と不足 | AIが判断 |
| K003→停止 | 不足材料 | 回答の前提 | 黙認で進行 |
| K003→K004 | そろった材料 | 問いとの対応 | 別の回答を採用 |
| K004→K005 | 決めた範囲 | 今の許可 | 回答で全件実行 |
| K004→終了 | 見送り理由 | 独立して続けられる部分 | 全作業を中止 |
| K005→UX-000121/K001 | 受け渡す情報 | 送信先と用途の許可 | 委任で送信可 |
| K005→UX-000114/K005 | 判断と依頼 | 再開できる処置 | 全件再開 |

---

## 情報設計への反映

利用範囲の判断：K002の続行範囲は委任者が確認する。決定権限者が理由を尋ねる操作とは別。K001の人（CH-000003）は[IA-020001 委任範囲](../../Definitions/IA-020001/ia_definition.md#利用範囲)を作成、K004の決定権限者（CH-000004）は[IA-020004 判断事項](../../Definitions/IA-020004/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000003](../CH-000003/ia_analysis.md)、[CH-000004](../CH-000004/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-020001](../../Definitions/IA-020001/ia_definition.md)<br>[IA-020002](../../Definitions/IA-020002/ia_definition.md) | 利用 | 目的ごとに人に残した判断を特定する |
| K002 | [IA-020025](../../Definitions/IA-020025/ia_definition.md)<br>[IA-020003](../../Definitions/IA-020003/ia_definition.md) | 利用 | 委任だけで許可されたと考えない |
| K003 | [IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020006](../../Definitions/IA-020006/ia_definition.md) | 利用 | 別々に保留できる問いを区別する |
| K004 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020009](../../Definitions/IA-020009/ia_definition.md) | 利用 | 回答した範囲と有効な時点を特定する |
| K005 | [IA-020012](../../Definitions/IA-020012/ia_definition.md) | 利用 | 決定後に実際に変わった箇所を照合する |
| K005 | [IA-020094](../../Definitions/IA-020094/ia_definition.md) | 拡張 | 決定後に実際に変わった箇所を照合する |
| 作業の進行と取消し・本人の同意と操作の許可 | [LIF-020011/K002](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k002)<br>[LIF-020002/K002](../../Definitions/LIF-020002/lif_definition.md#lif-020002-k002) | 利用 | 回答時と実行時の許可を分ける |
| 判断の反映と実際の処置 | [LIF-020001/K002](../../Definitions/LIF-020001/lif_definition.md#lif-020001-k002)<br>[LIF-020006/K001](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k001) | 利用 | 決めた内容と対象に生じた変化を分けて確かめる |
| K003 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020009](../../Definitions/IA-020009/ia_definition.md)<br>[IA-020010](../../Definitions/IA-020010/ia_definition.md) | 利用 | 前提の変化で有力になった案から再検討できる。 |
| K004 | [IA-020010](../../Definitions/IA-020010/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020006](../../Definitions/IA-020006/ia_definition.md) | 利用 | 前提の変化で有力になった案から再検討できる。 |
| K002 | [IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020086](../../Definitions/IA-020086/ia_definition.md)<br>[IA-020085](../../Definitions/IA-020085/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md) | 利用 | 待ち時間を他の仕事に使える。 |
| UX-000113 | [REL-020010](../../Definitions/REL-020010/rel_definition.md) | 利用 | 回答で進められる範囲を確かめる。別の問いへの回答を待たずに進める仕事が分かる。 |
| UX-000113 | [REL-020009](../../Definitions/REL-020009/rel_definition.md) | 利用 | 以前見送った案をもう一度検討する。前提の変化で有力になった案から再検討できる。 |
| UX-000113 | [REL-020011](../../Definitions/REL-020011/rel_definition.md) | 利用 | 待ち時間に進められる仕事を探す。待ち時間を他の仕事に使える。 |

照合する情報マップ：[MAP-000003](../../Definitions/MAP-000003/map_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　回答と許可の両方を実際の処置に照合できるか。

後続の照合：UIでは「人の回答と操作の許可」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
