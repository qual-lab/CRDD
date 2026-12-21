# IA分析: 確認して次の工程へ渡す

成果物種別: IA分析
分析対象: [UX-000104](../../../02_UX/Definitions/UX-000104/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 工程の現在地を知る必要がある | K001 | 工程と現在有効な概要 |
| 引き渡したい版と根拠を特定できる | K004 | 固定版・要求・渡す範囲 |
| 対象版と確認材料を受け取り、独立して確認する | K005 | 同じ版の材料と独立性 |
| 新しい事実が過去の判断に影響する | K011 | 再考を要する判断と新事実 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 工程と成果物の所在 | [IA-000012](../../Definitions/IA-000012/ia_definition.md) | 担当が現在地を指定 | UC-000014 |
| K002 | 個別の版と根拠 | [IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-000002](../../Definitions/IA-000002/ia_definition.md) | 読者が参照先を照合 | UC-000014 |
| K003 | 欠落と確認先 | [IA-020004](../../Definitions/IA-020004/ia_definition.md) | 所管が回答 | UC-000014 |
| K004 | 提出範囲と資料 | [IA-000014](../../Definitions/IA-000014/ia_definition.md)<br>[IA-000092](../../Definitions/IA-000092/ia_definition.md) | 作り手が対象を固定 | UC-000015 |
| K005 | 観点別の独立確認 | [IA-000089](../../Definitions/IA-000089/ia_definition.md)<br>[IA-000091](../../Definitions/IA-000091/ia_definition.md) | 確認者が結果を提出 | UC-000016 |
| K006 | 内容の採否 | [IA-020008](../../Definitions/IA-020008/ia_definition.md) | 権限者が対象範囲を指定 | UC-000017<br>UC-000015 |
| K007 | 移行判断と除外範囲 | [IA-000089](../../Definitions/IA-000089/ia_definition.md)<br>[IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-020068](../../Definitions/IA-020068/ia_definition.md)<br>[IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-000014](../../Definitions/IA-000014/ia_definition.md) | 移行責任者が条件を確定 | UC-000015 |
| K008 | 保つ条件と委ねる事項 | [IA-000015](../../Definitions/IA-000015/ia_definition.md) | 受け手が条件を照合 | UC-000018 |
| K009 | 限定範囲と残件 | [IA-000014](../../Definitions/IA-000014/ia_definition.md)<br>[IA-020044](../../Definitions/IA-020044/ia_definition.md) | 受け手が保留を記録 | UC-000018 |
| K010 | 是正版と指摘 | [IA-020016](../../Definitions/IA-020016/ia_definition.md)<br>[IA-020018](../../Definitions/IA-020018/ia_definition.md) | 作り手が対応を報告 | UC-000016<br>UC-000017 |
| K011 | 判断の前提と新事実 | [IA-020009](../../Definitions/IA-020009/ia_definition.md) | 担当が根拠を返す | UC-000013 |
| K012 | 再判断の理由 | [IA-020008](../../Definitions/IA-020008/ia_definition.md) | 権限者が処置を選択 | UC-000013 |
| K013 | 各反映先の結果 | [IA-020012](../../Definitions/IA-020012/ia_definition.md)<br>[IA-020044](../../Definitions/IA-020044/ia_definition.md) | 担当が反映漏れを記録 | UC-000013 |
| K014 | 見送り理由と回答先 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md) | 判断者が結論を返す | UC-000013 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K004 会話から記録に移るときは対象版・承認範囲を照合する。決定と移行判断がそろわなければ渡さない。

確認者には元の要求と固定版を渡し、受け手には移行の判断と限定条件を渡す。是正時も前の版と判断を残す。

[ドメイン理解：手順・判断・根拠](../../../01_Discovery/02_Domain_Understanding.md#rules-and-reasoning)と照合し、当時の判断の根拠を残し、現在も適用できるかを別に確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K001→終了 | 閲覧目的 | 概要の範囲 | 詳細確認済み |
| K001→K002 | 確認目的 | 必要な根拠 | 概要で承認 |
| K002→終了 | 調査した対象版と確認範囲 | 根拠と調査目的の一致 | 調査だけで提出済みとする |
| K002→K003 | 食い違いの箇所 | 判断の所管 | 概要を優先 |
| K002→K004 | 提出対象 | 版と根拠の対応 | 別の版を渡す |
| K003→K002 | 問いと回答 | 参照版 | 欠落を非該当 |
| K006→K010 | 不採用の箇所 | 修正対象 | 全件採用 |
| K006→K011 | 変わった前提 | 判断者 | 単なる誤記 |
| K006→K007 | 採用した範囲 | 必要な確認結果 | 採用で移行 |
| K007→K009 | 限定条件 | 除外した範囲 | 全面移行 |
| K007→K010 | 指摘と確認版 | 是正の必要性 | 承認で解消 |
| K007→K011 | 新しい事実 | 移行判断の根拠 | 旧条件で移行 |
| K007→K008 | 通常移行の判断 | 正式入力の版 | 別の版を利用 |
| K007→停止 | 未評価の影響 | 限定できる根拠 | 分離できると断定 |
| K008→K011 | 移行後の差 | 影響先 | 着手後は見直せない |
| K009→K011 | 限定の前提 | 条件の変化 | 限定解除 |
| K009→K004 | 広げたい範囲 | 新しい確認材料 | 承認を流用 |
| K010→K004 | 修正箇所 | 再提出版 | 旧確認を流用 |
| K012→K014 | 見送り理由 | 再検討条件 | 保留を棄却 |
| K012→K013 | 変更判断と理由 | 実際の反映先 | 判断で反映済み |
| K013→K004 | 反映後の版 | 移行可否 | 反映で移行済み |
| K013→終了 | 未反映の範囲 | 残件の追跡先 | 全先で更新済み |

---

## 情報設計への反映

利用範囲の判断：K001の人・AI（CH-000002）は[IA-000012 工程の成果物一覧](../../Definitions/IA-000012/ia_definition.md#利用範囲)を参照、K008の後続工程の担当者（CH-000003）は[IA-000012 工程の成果物一覧](../../Definitions/IA-000012/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000002](../CH-000002/ia_analysis.md)、[CH-000003](../CH-000003/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-000012](../../Definitions/IA-000012/ia_definition.md) | 利用 | 工程名から必要な成果物に戻る |
| K002 | [IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-000002](../../Definitions/IA-000002/ia_definition.md) | 利用 | 参照した版を最新の版で置き換えない |
| K003 | [IA-020004](../../Definitions/IA-020004/ia_definition.md) | 利用 | 資料がない場合と閲覧できない場合を分ける |
| K004 | [IA-000014](../../Definitions/IA-000014/ia_definition.md)<br>[IA-000092](../../Definitions/IA-000092/ia_definition.md) | 拡張 | 提出した範囲と未提出の範囲を示す |
| K005 | [IA-000089](../../Definitions/IA-000089/ia_definition.md) | 拡張 | 同じ版に対する独立した所見を比べる |
| K005 | [IA-000091](../../Definitions/IA-000091/ia_definition.md) | 新設 | 同じ版に対する独立した所見を比べる |
| K006 | [IA-020008](../../Definitions/IA-020008/ia_definition.md) | 利用 | 成果の採用を工程移行と分ける |
| K007 | [IA-000014](../../Definitions/IA-000014/ia_definition.md) | 拡張 | 承認が及ばない範囲を見分ける |
| K008 | [IA-000015](../../Definitions/IA-000015/ia_definition.md) | 利用 | 維持すべき条件と次工程で選べる手段を区別する |
| K009 | [IA-000014](../../Definitions/IA-000014/ia_definition.md) | 拡張 | 限定承認の外に残る課題を拾う |
| K009 | [IA-020044](../../Definitions/IA-020044/ia_definition.md) | 利用 | 限定承認の外に残る課題を拾う |
| K010 | [IA-020016](../../Definitions/IA-020016/ia_definition.md)<br>[IA-020018](../../Definitions/IA-020018/ia_definition.md) | 利用 | 是正後の版に対する再確認を追う |
| K011 | [IA-020009](../../Definitions/IA-020009/ia_definition.md) | 利用 | 改定で失われた前提を特定する |
| K012 | [IA-020008](../../Definitions/IA-020008/ia_definition.md) | 利用 | 以前の結論を上書きせず理由を残す |
| K013 | [IA-020012](../../Definitions/IA-020012/ia_definition.md)<br>[IA-020044](../../Definitions/IA-020044/ia_definition.md) | 利用 | 反映先ごとに未反映を特定する |
| K014 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020007](../../Definitions/IA-020007/ia_definition.md) | 利用 | 見送りを提案の消失と混同しない |
| 次工程の正式入力・レビュー・監査の指摘・判断の有効性と反映 | [LIF-000002/K001](../../Definitions/LIF-000002/lif_definition.md#lif-000002-k001)<br>[LIF-000003/K001](../../Definitions/LIF-000003/lif_definition.md#lif-000003-k001)<br>[LIF-020001/K001](../../Definitions/LIF-020001/lif_definition.md#lif-020001-k001)<br>[LIF-020001/K002](../../Definitions/LIF-020001/lif_definition.md#lif-020001-k002) | 利用 | 内容の採否・移行判断の有効性・利用先ごとの反映を分ける |
| 引き継いだ問い | [LIF-020011/K002](../../Definitions/LIF-020011/lif_definition.md#lif-020011-k002) | 利用 | 回答があっても正式入力の範囲は自動で変わらない |
| K007 | [IA-000089](../../Definitions/IA-000089/ia_definition.md)<br>[IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-020068](../../Definitions/IA-020068/ia_definition.md)<br>[IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020008](../../Definitions/IA-020008/ia_definition.md) | 利用 | 何を守るための指摘か分かる。 |
| UX-000104 | [REL-000007](../../Definitions/REL-000007/rel_definition.md) | 利用 | 次工程に渡せる版を確かめる。受け手がすぐ始められる作業と相談が要る範囲を分けられる。 |
| UX-000104 | [REL-000001](../../Definitions/REL-000001/rel_definition.md) | 利用 | 変更時の判断と現在の前提を比べる。変化した前提だけを取り上げて判断を見直せる。 |
| UX-000104 | [REL-000002](../../Definitions/REL-000002/rel_definition.md) | 利用 | 確認結果から判断の背景を知る。何を守るための指摘か分かる。 |

照合する情報マップ：[MAP-000002](../../Definitions/MAP-000002/map_definition.md)、[MAP-000003](../../Definitions/MAP-000003/map_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　作業を始めた範囲からその版の移行判断・独立確認へ戻れるか。

後続の照合：UIでは「内容の採否と限定移行の範囲」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
