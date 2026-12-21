# IA分析: 標準を変更・検証・公開する

成果物種別: IA分析
分析対象: [UX-000105](../../../02_UX/Definitions/UX-000105/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 標準の変更が必要になる | K001 | 変更理由と守る対象・基準版 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 変更理由と選択経路 | [IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-000132](../../Definitions/IA-000132/ia_definition.md) | 担当が範囲を指定 | UC-000019 |
| K002 | 対象版と影響先 | [IA-000135](../../Definitions/IA-000135/ia_definition.md)<br>[IA-020149](../../Definitions/IA-020149/ia_definition.md) | 保守者が差分を確定 | UC-000019 |
| K003 | 機械確認の範囲 | [IA-000089](../../Definitions/IA-000089/ia_definition.md)<br>[IA-000091](../../Definitions/IA-000091/ia_definition.md) | 検査結果から未評価を分離 | UC-000020 |
| K004 | 必要な保証と既存証拠 | [IA-000097](../../Definitions/IA-000097/ia_definition.md)<br>[IA-000112](../../Definitions/IA-000112/ia_definition.md) | 検証担当が不足を特定 | UC-000021 |
| K005 | 対象版と観測 | [IA-000102](../../Definitions/IA-000102/ia_definition.md)<br>[IA-000103](../../Definitions/IA-000103/ia_definition.md) | 検証担当が結果を記録 | UC-000021<br>UC-000017<br>UC-000019 |
| K006 | 現在の品質と不足 | [IA-000107](../../Definitions/IA-000107/ia_definition.md)<br>[IA-000109](../../Definitions/IA-000109/ia_definition.md) | 判断者が証拠を評価 | UC-000022 |
| K007 | 是正箇所と更新版 | [IA-020016](../../Definitions/IA-020016/ia_definition.md)<br>[IA-020018](../../Definitions/IA-020018/ia_definition.md) | 担当が是正を報告 | UC-000017 |
| K008 | 公開範囲と判断 | [IA-020140](../../Definitions/IA-020140/ia_definition.md)<br>[IA-020008](../../Definitions/IA-020008/ia_definition.md) | 公開担当が可否を確定 | UC-000022<br>UC-000023 |
| K009 | 残件と再開の契機 | [IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020046](../../Definitions/IA-020046/ia_definition.md) | 所管が追跡先を登録 | UC-000024 |

---

## 情報の引き継ぎと連続性

K003：検査を本人または許可されたAIが起動した後、確認者は同版の検査結果と未確認範囲へ戻る。

接点を替えるときの確認：K003 検査の版・範囲と原本を照合する。更新後は旧結果を流用せず同じ対象の確認へ戻る。

検証には変更した範囲と影響先を、公開担当には同じ版で未評価の保証と保留事項も渡す。

[ドメイン理解：手順・判断・根拠](../../../01_Discovery/02_Domain_Understanding.md#rules-and-reasoning)と照合し、当時の判断の根拠を残し、現在も適用できるかを別に確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→UX-000114/K001 | 許した作業 | 返された版 | 任せた範囲を承認済み |
| K002→K001 | 広がった影響 | 変更経路と許可 | 従来の許可で続行 |
| K004→K005 | 高費用の試験と実境界 | 人の指示と未評価範囲 | 代替試験で実証済み |
| K006→UX-000122/K001 | 表現への影響 | 説明と製品の版 | 変更前の説明を流用 |
| K006→K007 | 指摘と未確認範囲 | 是正対象 | 旧版で承認 |
| K006→K008 | 提供候補版 | 現在品質と残る影響 | 品質判定で公開 |
| K006→終了 | 公開しない理由 | 利用先への反映 | 公開済み |
| K006→K009 | 切り離した仕事 | 担当と再開条件 | 未処置を失う |
| K007→K003 | 是正版と影響先 | 検査範囲 | 旧証拠で合格 |
| K008→終了 | 公開判断の版 | 提供先の実績と未提供時の承認の効力 | 判断で公開済み、失効後も再提供 |
| K008→停止 | 公開を保留した理由 | 再検討の条件 | 提供済み |
| K009→UX-000110/K001 | 残件の由来 | 再検討の根拠 | 保留を自動採用 |

---

## 情報設計への反映

利用範囲の判断：K002の人・AI（CH-000002）は[IA-000131 変更](../../Definitions/IA-000131/ia_definition.md#利用範囲)を参照、K003の文書の作成者（CH-000005）は[IA-000092 確認の前提](../../Definitions/IA-000092/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000002](../CH-000002/ia_analysis.md)、[CH-000005](../CH-000005/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-000131](../../Definitions/IA-000131/ia_definition.md) | 拡張 | 変更の理由から確認すべき範囲を決める |
| K001 | [IA-000132](../../Definitions/IA-000132/ia_definition.md) | 新設 | 変更の理由から確認すべき範囲を決める |
| K002 | [IA-000135](../../Definitions/IA-000135/ia_definition.md)<br>[IA-020149](../../Definitions/IA-020149/ia_definition.md) | 利用 | 同じ変更に対する各利用先の影響を比べる |
| K003 | [IA-000089](../../Definitions/IA-000089/ia_definition.md) | 拡張 | 検査の通過を意味の確認としない |
| K003 | [IA-000091](../../Definitions/IA-000091/ia_definition.md) | 新設 | 検査の通過を意味の確認としない |
| K004 | [IA-000097](../../Definitions/IA-000097/ia_definition.md)<br>[IA-000112](../../Definitions/IA-000112/ia_definition.md) | 利用 | 変更後も使える証拠を見分ける |
| K005 | [IA-000102](../../Definitions/IA-000102/ia_definition.md)<br>[IA-000103](../../Definitions/IA-000103/ia_definition.md) | 利用 | どの版で観測したかを確かめる |
| K006 | [IA-000107](../../Definitions/IA-000107/ia_definition.md)<br>[IA-000109](../../Definitions/IA-000109/ia_definition.md) | 利用 | 根拠不足と確認した不成立を分ける |
| K007 | [IA-020016](../../Definitions/IA-020016/ia_definition.md)<br>[IA-020018](../../Definitions/IA-020018/ia_definition.md) | 利用 | 旧版の結果で是正版を閉じない |
| K008 | [IA-020140](../../Definitions/IA-020140/ia_definition.md)<br>[IA-020008](../../Definitions/IA-020008/ia_definition.md) | 利用 | 確認済みでも公開を許されていない範囲を見分ける |
| K009 | [IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020046](../../Definitions/IA-020046/ia_definition.md) | 利用 | 次に見直す条件と担当を特定する |
| 変更記録・現在の品質・提供先ごとのリリース | [LIF-000007/K001](../../Definitions/LIF-000007/lif_definition.md#lif-000007-k001)<br>[LIF-000004/K001](../../Definitions/LIF-000004/lif_definition.md#lif-000004-k001)<br>[LIF-000004/K002](../../Definitions/LIF-000004/lif_definition.md#lif-000004-k002)<br>[LIF-000004/K003](../../Definitions/LIF-000004/lif_definition.md#lif-000004-k003)<br>[LIF-000008/K001](../../Definitions/LIF-000008/lif_definition.md#lif-000008-k001) | 利用 | 変更・品質・提供の判断は独立 |
| 指摘の解消と残件 | [LIF-000003/K001](../../Definitions/LIF-000003/lif_definition.md#lif-000003-k001)<br>[LIF-000006/K003](../../Definitions/LIF-000006/lif_definition.md#lif-000006-k003) | 利用 | 確認した版での是正と別に追う残件を混ぜない |
| UX-000105 | [REL-000008](../../Definitions/REL-000008/rel_definition.md) | 利用 | 変更後も使える検証根拠を選ぶ。再検証が必要な条件に時間を使える。 |

照合する情報マップ：[MAP-000002](../../Definitions/MAP-000002/map_definition.md)、[MAP-000003](../../Definitions/MAP-000003/map_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　公開対象の版から検証範囲と残る影響までを追えるか。

後続の照合：UIでは「検証の対象版と公開版」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
