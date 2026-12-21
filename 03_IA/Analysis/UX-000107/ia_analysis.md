# IA分析: リポジトリで日常作業を進める

成果物種別: IA分析
分析対象: [UX-000107](../../../02_UX/Definitions/UX-000107/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 手元で作業したい対象がある | K001 | 手元の基点・対象の作業と権限 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 作業の基点 | [IA-020047](../../Definitions/IA-020047/ia_definition.md)<br>[IA-020049](../../Definitions/IA-020049/ia_definition.md) | 開発者が対象を特定 | UC-000026 |
| K002 | 仕事と作業領域 | [IA-000119](../../Definitions/IA-000119/ia_definition.md)<br>[IA-020051](../../Definitions/IA-020051/ia_definition.md) | 開発者が現在地から復帰 | UC-000027<br>UC-000028 |
| K003 | 基準と変更部分 | [IA-020052](../../Definitions/IA-020052/ia_definition.md)<br>[IA-020053](../../Definitions/IA-020053/ia_definition.md) | 担当が差を確認 | UC-000027 |
| K004 | 取り込み先と破棄影響 | [IA-020054](../../Definitions/IA-020054/ia_definition.md)<br>[IA-020055](../../Definitions/IA-020055/ia_definition.md) | 担当が選択と競合を記録 | UC-000027 |
| K005 | 残す変更と確定範囲 | [IA-020049](../../Definitions/IA-020049/ia_definition.md)<br>[IA-020052](../../Definitions/IA-020052/ia_definition.md) | 担当が手元の結果を整理 | UC-000026 |
| K006 | 送り先と共有版 | [IA-020056](../../Definitions/IA-020056/ia_definition.md)<br>[IA-020058](../../Definitions/IA-020058/ia_definition.md)<br>[IA-020057](../../Definitions/IA-020057/ia_definition.md) | 送信結果を担当が照合 | UC-000026<br>UC-000028<br>UC-000029 |

---

## 情報の引き継ぎと連続性

K002〜K004・K006：ツールと既存アプリでは提供範囲が異なる。切替時には同じ作業先・版・実際の反映を照合する。

接点を替えるときの確認：K002 リポジトリ・ブランチ・作業領域を保つ。K006で応答が途切れたら送信先の版を照合し、未保存・未コミットの差分を置き換えない。

手段を替えても同じ基点と差分を開く。共有先には確定した版だけを渡し、未確定分は手元で追う。

[ドメイン理解：構成・共有と見える範囲](../../../01_Discovery/02_Domain_Understanding.md#repositories-and-sharing)と照合し、対象の所在が分かることと、本人が読み書きできることは別に確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→UX-000108/K001 | 仕事の候補 | 案件の管理元 | 誤った基点で変更 |
| K004→K003 | 取り込み元と先 | 取り込み直後・中止後の差、選択範囲、競合や不明点 | 未確認の変更を確定・共有 |
| K004→K005 | 取り込み・破棄後の差 | 残す変更 | 競合中も確定 |
| K005→終了 | 手元に残る差 | 作業領域 | 共有済み |
| K005→K006 | 選択した変更 | 確定版と送り先 | 未確定分も送る |
| K006→K006 | 元の送り先と版 | 相手側の実績 | 重ねて送信 |
| K006→終了 | 共有した範囲 | 実際に届いた版 | 全差分を反映 |
| K006→停止 | 不受理の根拠 | 手元に残る変更 | 手元からも消滅 |

---

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [17](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-17)・UX-000107/K001 | 手元の開発者・今回の場所と利用できる範囲を確かめる | [IA-020049](../../Definitions/IA-020049/ia_definition.md)・[IA-020113](../../Definitions/IA-020113/ia_definition.md) 参照 | [IA-020111](../../Definitions/IA-020111/ia_definition.md) | 手元で使える条件のみ。 共有が必要な処置だけを保留し、手元の作業は継続。 |
| [18](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-18)・UX-000107/K005 | 手元の開発者・閉じる前に未処理の仕事を確認する | [IA-020049](../../Definitions/IA-020049/ia_definition.md)・[IA-020053](../../Definitions/IA-020053/ia_definition.md)・[IA-020094](../../Definitions/IA-020094/ia_definition.md) 参照 | [IA-020104](../../Definitions/IA-020104/ia_definition.md) | 未保存と結果未確認を区別。 再開時には保存記録と実行結果を別に照合。 |

利用範囲の判断：K001の人・AI（CH-000002）は[IA-020049 作業領域](../../Definitions/IA-020049/ia_definition.md#利用範囲)を参照、K006の許可された既存連携元（CH-000006）は[IA-020056 共有先への送信](../../Definitions/IA-020056/ia_definition.md#利用範囲)を作成する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000002](../CH-000002/ia_analysis.md)、[CH-000004](../CH-000004/ia_analysis.md)、[CH-000003](../CH-000003/ia_analysis.md)、[CH-000006](../CH-000006/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K006 | [IA-020057](../../Definitions/IA-020057/ia_definition.md) | 利用 | 共有先で確認できた版と送信した版を比べる |
| K001 | [IA-020047](../../Definitions/IA-020047/ia_definition.md)<br>[IA-020049](../../Definitions/IA-020049/ia_definition.md) | 利用 | 作業の起点を同名の別の枝と区別する |
| K002 | [IA-000119](../../Definitions/IA-000119/ia_definition.md)<br>[IA-020051](../../Definitions/IA-020051/ia_definition.md) | 利用 | 作業場所を替えても元の仕事をたどる |
| K003 | [IA-020052](../../Definitions/IA-020052/ia_definition.md)<br>[IA-020053](../../Definitions/IA-020053/ia_definition.md) | 利用 | 比較に使う版を固定する |
| K004 | [IA-020054](../../Definitions/IA-020054/ia_definition.md)<br>[IA-020055](../../Definitions/IA-020055/ia_definition.md) | 利用 | 消える変更を選択前に見分ける |
| K005 | [IA-020049](../../Definitions/IA-020049/ia_definition.md)<br>[IA-020052](../../Definitions/IA-020052/ia_definition.md) | 利用 | 確定しなかった部分を後から追う |
| K006 | [IA-020056](../../Definitions/IA-020056/ia_definition.md)<br>[IA-020058](../../Definitions/IA-020058/ia_definition.md) | 利用 | 共有先で確認できた版と送信した版を比べる |
| 共有先への反映 | [LIF-020014/K001](../../Definitions/LIF-020014/lif_definition.md#lif-020014-k001) | 利用 | 送信結果不明なら元の送信を照合する |
| 手元の変更部分 | [LIF-020014/K002](../../Definitions/LIF-020014/lif_definition.md#lif-020014-k002) | 利用 | 同じファイルでも記録対象と残りを分け、コミットを共有先の反映とみなさない |
| UX-000107 | [REL-020018](../../Definitions/REL-020018/rel_definition.md) | 利用 | 共有先で反映された版を確かめる。同じ送信から、待つか残りを送るか判断できる。 |

照合する情報マップ：[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　手元の差分から実際に届いた版と残る変更を区別できるか。

後続の照合：UIでは「未確定の差分と実際に届いた版」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
