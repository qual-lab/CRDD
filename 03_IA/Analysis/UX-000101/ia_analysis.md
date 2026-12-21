# IA分析: 必要な規則や根拠を読んで使う

成果物種別: IA分析
分析対象: [UX-000101](../../../02_UX/Definitions/UX-000101/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 規則を初めて使う、または仕事を再開する | K001 | 仕事の目的と使っている版 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 仕事と参照元 | [IA-000011](../../Definitions/IA-000011/ia_definition.md)<br>[IA-000119](../../Definitions/IA-000119/ia_definition.md) | 読者が現在地を特定 | UC-000001<br>UC-000002 |
| K002 | 規則の版と有効な手順 | [IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-000124](../../Definitions/IA-000124/ia_definition.md) | 案内から担当の定めた版を取得 | UC-000002<br>UC-000003 |
| K003 | 例の前提と適用範囲 | [IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020146](../../Definitions/IA-020146/ia_definition.md) | 読者が差を所管へ返す | UC-000002<br>UC-000001 |
| K004 | 取り込んだ版と環境 | [IA-020146](../../Definitions/IA-020146/ia_definition.md)<br>[IA-020111](../../Definitions/IA-020111/ia_definition.md) | 導入者が適合を確認 | UC-000001 |
| K005 | 最初の材料と判断 | [IA-000124](../../Definitions/IA-000124/ia_definition.md)<br>[IA-020008](../../Definitions/IA-020008/ia_definition.md) | 作業者が適用先を確定 | UC-000001 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K001 規則を適用するAIと正本を読む人で参照版をそろえる。不一致なら発効条件まで戻る。

直接読んでもAIを介しても、案内ではなく適用版の根拠を次の担当に渡す。

[ドメイン理解：手順・判断・根拠](../../../01_Discovery/02_Domain_Understanding.md#rules-and-reasoning)と照合し、当時の判断の根拠を残し、現在も適用できるかを別に確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K001→K002 | 案内またはAI回答の出所 | 共通規則と固有補足の境界 | 補足を標準とする |
| K003→停止 | 例の前提・廃止理由 | 後継と適用条件 | 旧手順を流用 |
| K003→UX-000104/K011 | 案内と規則の差 | 判断の所管 | 案内だけを改めれば足りるとする |
| K003→K003 | 例との相違または廃止版 | 適用前提と後継 | 別条件を流用 |
| K003→K004 | 適用できる規則 | 導入済みの版 | 必要な版を取り違える |
| K004→UX-000117/K001 | 導入した版 | 環境ごとの利用可否 | 未確認で着手 |

---

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [15](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-15)・UX-000101/K002 | 適用先の責任者・標準の適用終了を記録する | [IA-020146](../../Definitions/IA-020146/ia_definition.md) 参照・更新 | [IA-020145](../../Definitions/IA-020145/ia_definition.md) | 過去の有効範囲は残す。 未確認の入口を残し、記録や他案件の設定を削除しない。 |
| [16](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-16)・UX-000101/K001 | AI・終了した指示を適用対象から外す | [IA-020146](../../Definitions/IA-020146/ia_definition.md) 適用・参照 | [IA-020145](../../Definitions/IA-020145/ia_definition.md) | 適用範囲の判定。全文表示の指示ではない。 後継不明なら旧規則を勝手に再適用しない。 |

利用範囲の判断：K001のAI（CH-000001）は[IA-000011 案内と参照先](../../Definitions/IA-000011/ia_definition.md#利用範囲)を参照、K003の人（CH-000003）は[IA-000011 案内と参照先](../../Definitions/IA-000011/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000001](../CH-000001/ia_analysis.md)、[CH-000002](../CH-000002/ia_analysis.md)、[CH-000003](../CH-000003/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-000011](../../Definitions/IA-000011/ia_definition.md)<br>[IA-000119](../../Definitions/IA-000119/ia_definition.md) | 利用 | 例示の仕事と自分の目的を比べる |
| K002 | [IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-000124](../../Definitions/IA-000124/ia_definition.md) | 利用 | 案内から有効な正本へ戻る |
| K003 | [IA-020004](../../Definitions/IA-020004/ia_definition.md)<br>[IA-020146](../../Definitions/IA-020146/ia_definition.md) | 利用 | 前提が違えば手順を流用しない |
| K004 | [IA-020146](../../Definitions/IA-020146/ia_definition.md)<br>[IA-020111](../../Definitions/IA-020111/ia_definition.md) | 利用 | 手元の導入版と案内の版を突き合わせる |
| K005 | [IA-000124](../../Definitions/IA-000124/ia_definition.md)<br>[IA-020008](../../Definitions/IA-020008/ia_definition.md) | 利用 | 不足する入力と人の判断を分ける |
| 手順の版 | [LIF-000010/K001](../../Definitions/LIF-000010/lif_definition.md#lif-000010-k001) | 利用 | 有効な手順の版を照合する |
| 利用開始時の確認 | [LIF-020008/K001](../../Definitions/LIF-020008/lif_definition.md#lif-020008-k001)<br>[LIF-020015/K001](../../Definitions/LIF-020015/lif_definition.md#lif-020015-k001) | 利用 | 案内を参照できても、標準の適用や機能の利用が成立したとは限らない |
| UX-000101 | [REL-010001](../../Definitions/REL-010001/rel_definition.md) | 利用 | 案内から現在使える規則に戻る。今日の仕事に使える手順と、読み替えが必要な箇所が分かる。 |

照合する情報マップ：[MAP-000003](../../Definitions/MAP-000003/map_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　仕事に適用した手順から有効な版と規則へ戻れるか。

後続の照合：UIでは「適用する規則と補足の出所」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
