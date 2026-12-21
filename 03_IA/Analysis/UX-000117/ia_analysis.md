# IA分析: 実行基盤を導入・更新・回復する

成果物種別: IA分析
分析対象: [UX-000117](../../../02_UX/Definitions/UX-000117/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 初めて使うか、版や構成を見直す | K001 | 配布版と利用環境 |
| 起動時や利用中に仕事が止まる、または停止の連絡を受ける | K007 | 停止した仕事・最後に確認した作用 |
| 作業が終わるか、残ったものの確認を引き継ぐ | K012 | 生成元と保持の必要性 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 適用版と利用環境 | [IA-020146](../../Definitions/IA-020146/ia_definition.md)<br>[IA-020111](../../Definitions/IA-020111/ia_definition.md) | 運用者が現状を確認 | UC-000055<br>UC-000056 |
| K002 | 版に対応する構成 | [IA-000003](../../Definitions/IA-000003/ia_definition.md) | 導入者が配布元を照合 | UC-000055 |
| K003 | 構成の適合と役ごとのAI候補 | [IA-020113](../../Definitions/IA-020113/ia_definition.md)<br>[IA-020114](../../Definitions/IA-020114/ia_definition.md)<br>[IA-020115](../../Definitions/IA-020115/ia_definition.md) | 導入者が利用可否を確認 | UC-000056<br>UC-000057 |
| K004 | 切替範囲・役別の選定理由と復旧条件 | [IA-020145](../../Definitions/IA-020145/ia_definition.md)<br>[IA-020114](../../Definitions/IA-020114/ia_definition.md)<br>[IA-020116](../../Definitions/IA-020116/ia_definition.md) | 運用者が採否を判断 | UC-000056<br>UC-000057 |
| K005 | 復旧元と確認結果 | [IA-020145](../../Definitions/IA-020145/ia_definition.md)<br>[IA-020110](../../Definitions/IA-020110/ia_definition.md)<br>[IA-020113](../../Definitions/IA-020113/ia_definition.md) | 運用者が復旧を照合 | UC-000058 |
| K006 | 使える機能と役に適用された実効構成 | [IA-020120](../../Definitions/IA-020120/ia_definition.md)<br>[IA-020122](../../Definitions/IA-020122/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020087](../../Definitions/IA-020087/ia_definition.md)<br>[IA-020114](../../Definitions/IA-020114/ia_definition.md)<br>[IA-020111](../../Definitions/IA-020111/ia_definition.md)<br>[IA-020113](../../Definitions/IA-020113/ia_definition.md)<br>[IA-020116](../../Definitions/IA-020116/ia_definition.md) | 担当が着手可能範囲を確認 | UC-000057<br>UC-000056<br>UC-000058<br>UC-000055 |
| K007 | 仕事と障害点 | [IA-020120](../../Definitions/IA-020120/ia_definition.md)<br>[IA-020121](../../Definitions/IA-020121/ia_definition.md) | 運用者が診断 | UC-000059 |
| K008 | 影響範囲と不明点 | [IA-020120](../../Definitions/IA-020120/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020087](../../Definitions/IA-020087/ia_definition.md)<br>[IA-020114](../../Definitions/IA-020114/ia_definition.md)<br>[IA-020111](../../Definitions/IA-020111/ia_definition.md)<br>[IA-020113](../../Definitions/IA-020113/ia_definition.md)<br>[IA-020122](../../Definitions/IA-020122/ia_definition.md) | 担当が継続可否を分類 | UC-000059 |
| K009 | 元の作用と回復対象 | [IA-020108](../../Definitions/IA-020108/ia_definition.md)<br>[IA-020109](../../Definitions/IA-020109/ia_definition.md) | 運用者が処置を選ぶ | UC-000048<br>UC-000060 |
| K010 | 再開条件と実績 | [IA-020110](../../Definitions/IA-020110/ia_definition.md)<br>[IA-020095](../../Definitions/IA-020095/ia_definition.md) | 担当が元の仕事を照合 | UC-000048 |
| K011 | 保全対象 | [IA-020105](../../Definitions/IA-020105/ia_definition.md)<br>[IA-020109](../../Definitions/IA-020109/ia_definition.md) | 運用者が停止理由を記録 | UC-000060 |
| K012 | 所有と保持条件 | [IA-020106](../../Definitions/IA-020106/ia_definition.md)<br>[IA-020107](../../Definitions/IA-020107/ia_definition.md) | 担当が対象を選別 | UC-000061 |
| K013 | 参照関係と清掃許可 | [IA-020107](../../Definitions/IA-020107/ia_definition.md)<br>[IA-020025](../../Definitions/IA-020025/ia_definition.md) | 運用者が削除可否を確認 | UC-000061<br>UC-000060 |
| K014 | 処置後の残存 | [IA-020094](../../Definitions/IA-020094/ia_definition.md)<br>[IA-020107](../../Definitions/IA-020107/ia_definition.md) | 担当が観測結果を記録 | UC-000060 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K007 通常経路の停止中はホスト側の診断を使う。復旧確認後に同じ環境と仕事に戻し、観測不能なら清掃しない。

構成の確認を引き継いでも、元の仕事の作用と再開条件を再評価する。回復に使う根拠は清掃担当にも識別できるようにする。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→停止 | 取り込んだ版 | 対応する構成と適合 | 別の版で起動 |
| K003→K004 | 候補と現行の差 | 許可と復旧条件 | 勝手に切替 |
| K003→K006 | 確認済みの版 | 現在の適合 | 不要な再適用 |
| K004→K005 | 適用時の結果 | 旧構成の確認先 | 切替成功 |
| K004→K006 | 選定の記録 | 実際の適用結果 | 候補を使用中 |
| K004→停止 | 保留理由 | 現在の有効な構成 | 候補を適用済み |
| K005→K007 | 旧構成と変更結果 | 戻った範囲 | 復旧済み |
| K005→停止 | 復旧不明の範囲 | 安全な再開条件 | 旧構成で動作中 |
| K005→K006 | 復旧元の構成 | 実際に戻った範囲 | 復旧操作で成功 |
| K006→K007 | 利用中の構成 | 停止した仕事 | 環境全体が障害 |
| K006→K012 | 作業の結果 | 保持する証拠 | 全削除 |
| K006→K009 | 停止していた仕事 | 再開の許可 | 構成復旧で再開 |
| K008→停止 | 影響不明の仕事 | 診断できる箇所 | 影響なし |
| K008→終了 | 影響のない仕事 | 診断の範囲 | 全停止 |
| K008→K009 | 影響した仕事 | 許可された回復 | 無断で再実行 |
| K009→K001 | 影響した構成 | 候補の適合 | 変更だけで回復 |
| K009→K011 | 未回復の作用 | 保全した根拠 | 再開可能 |
| K009→K010 | 回復した対象 | 同じ仕事の再開許可 | 別の仕事を開始 |
| K010→UX-000114/K005 | 再開した試行 | 委任元の進行 | 別件の開始 |
| K010→UX-000115/K007 | 元の依頼 | 照会の許可 | 再接続で完了 |
| K011→K012 | 保全する手掛かり | 残存物の所管 | 証拠を清掃 |
| K013→K007 | 生成時の由来 | 回復への依存 | 清掃可 |
| K013→停止 | 保持の不明点 | 生成元と参照 | 保持不要 |
| K013→K014 | 清掃の対象 | 実施後の観測 | 受付で削除 |
| K014→K012 | 残存した対象 | 保留すべき範囲 | 一括消去 |
| K014→K014 | 処置後の記録 | 観測可否 | 再削除 |
| K014→UX-000114/K007 | 残った処置 | 受入条件 | 全件解決 |
| K014→終了 | 不存在の証拠 | 確認した対象範囲 | 他の残存もなし |

---

## 情報設計への反映

利用範囲の判断：K001の基盤の導入担当者（CH-000002）は[IA-020111 実行環境](../../Definitions/IA-020111/ia_definition.md#利用範囲)を参照、K013の実行環境の管理者（CH-000005）は[IA-020105 作業で生じた残存物](../../Definitions/IA-020105/ia_definition.md#利用範囲)を参照・削除する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000002](../CH-000002/ia_analysis.md)、[CH-000005](../CH-000005/ia_analysis.md)、[CH-000004](../CH-000004/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K005 | [IA-020113](../../Definitions/IA-020113/ia_definition.md) | 利用 | 戻した版で必要な機能を再確認する |
| K001 | [IA-020146](../../Definitions/IA-020146/ia_definition.md)<br>[IA-020111](../../Definitions/IA-020111/ia_definition.md) | 利用 | 利用先の環境に合う版を特定する |
| K002 | [IA-000003](../../Definitions/IA-000003/ia_definition.md) | 利用 | 配布版と実際の設定の差を残す |
| K003 | [IA-020113](../../Definitions/IA-020113/ia_definition.md)<br>[IA-020114](../../Definitions/IA-020114/ia_definition.md)<br>[IA-020115](../../Definitions/IA-020115/ia_definition.md) | 利用 | 役割別に使える候補を見分ける |
| K004 | [IA-020145](../../Definitions/IA-020145/ia_definition.md)<br>[IA-020114](../../Definitions/IA-020114/ia_definition.md)<br>[IA-020116](../../Definitions/IA-020116/ia_definition.md) | 利用 | 切替を止める条件を選定理由と結ぶ |
| K005 | [IA-020145](../../Definitions/IA-020145/ia_definition.md)<br>[IA-020110](../../Definitions/IA-020110/ia_definition.md) | 利用 | 戻した版で必要な機能を再確認する |
| K006 | [IA-020111](../../Definitions/IA-020111/ia_definition.md)<br>[IA-020113](../../Definitions/IA-020113/ia_definition.md)<br>[IA-020116](../../Definitions/IA-020116/ia_definition.md) | 利用 | 設定と実際に使った構成を照合する |
| K007 | [IA-020120](../../Definitions/IA-020120/ia_definition.md)<br>[IA-020121](../../Definitions/IA-020121/ia_definition.md) | 利用 | 障害が起きた仕事を特定する |
| K008 | [IA-020122](../../Definitions/IA-020122/ia_definition.md) | 利用 | 確認できた被害と調べられない範囲を分ける |
| K009 | [IA-020108](../../Definitions/IA-020108/ia_definition.md)<br>[IA-020109](../../Definitions/IA-020109/ia_definition.md) | 利用 | 同じ資源を回復まで追う |
| K010 | [IA-020110](../../Definitions/IA-020110/ia_definition.md) | 利用 | 再開の許可と実行結果を区別する |
| K010 | [IA-020095](../../Definitions/IA-020095/ia_definition.md) | 拡張 | 再開の許可と実行結果を区別する |
| K011 | [IA-020105](../../Definitions/IA-020105/ia_definition.md)<br>[IA-020109](../../Definitions/IA-020109/ia_definition.md) | 利用 | 原因調査に必要な記録を残す |
| K012 | [IA-020106](../../Definitions/IA-020106/ia_definition.md) | 利用 | 保持期限だけで不要としない |
| K012 | [IA-020107](../../Definitions/IA-020107/ia_definition.md) | 拡張 | 保持期限だけで不要としない |
| K013 | [IA-020107](../../Definitions/IA-020107/ia_definition.md) | 拡張 | 参照中の資源を削除しない |
| K013 | [IA-020025](../../Definitions/IA-020025/ia_definition.md) | 利用 | 参照中の資源を削除しない |
| K014 | [IA-020094](../../Definitions/IA-020094/ia_definition.md)<br>[IA-020107](../../Definitions/IA-020107/ia_definition.md) | 拡張 | 残存なしと確認不能を区別する |
| 環境ごとの利用可否・中断した処置の結果・記録の保持 | [LIF-020015/K001](../../Definitions/LIF-020015/lif_definition.md#lif-020015-k001)<br>[LIF-020006/K002](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k002)<br>[LIF-020004/K001](../../Definitions/LIF-020004/lif_definition.md#lif-020004-k001) | 利用 | 構成の利用可否、仕事の回復、記録の保持は別に判断 |
| 項目の指定と実効値 | [LIF-020003/K001](../../Definitions/LIF-020003/lif_definition.md#lif-020003-k001)<br>[LIF-020003/K002](../../Definitions/LIF-020003/lif_definition.md#lif-020003-k002) | 利用 | 個別指定を解除した項目で、継承した値が実際に使われるかを確認する |
| 適用と障害時の照合 | [LIF-020008/K001](../../Definitions/LIF-020008/lif_definition.md#lif-020008-k001)<br>[LIF-020006/K001](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k001) | 利用 | 復旧した版が分かっても中断した処置の結果は別に確かめる |
| K006 | [IA-020120](../../Definitions/IA-020120/ia_definition.md)<br>[IA-020122](../../Definitions/IA-020122/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020087](../../Definitions/IA-020087/ia_definition.md)<br>[IA-020114](../../Definitions/IA-020114/ia_definition.md) | 利用 | 同じ仕事を続けられる代替を選べる。 |
| K008 | [IA-020120](../../Definitions/IA-020120/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020087](../../Definitions/IA-020087/ia_definition.md)<br>[IA-020114](../../Definitions/IA-020114/ia_definition.md)<br>[IA-020111](../../Definitions/IA-020111/ia_definition.md)<br>[IA-020113](../../Definitions/IA-020113/ia_definition.md) | 利用 | 同じ仕事を続けられる代替を選べる。 |
| UX-000117 | [REL-020023](../../Definitions/REL-020023/rel_definition.md) | 利用 | 切替に失敗した環境を元に戻す。どの機能を試せば復旧を確かめられるか分かる。 |
| UX-000117 | [REL-020025](../../Definitions/REL-020025/rel_definition.md) | 利用 | 清掃後も残る資源を特定する。元の仕事で使うものを残し、清掃対象を絞れる。 |
| UX-000117 | [REL-020024](../../Definitions/REL-020024/rel_definition.md) | 利用 | 環境の不調時に使える代替手段を探す。同じ仕事を続けられる代替を選べる。 |

照合する情報マップ：[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　利用可能な構成から、再開できる仕事と清掃してよい範囲を区別できるか。

後続の照合：UIでは「使える構成と仕事の再開可否」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
