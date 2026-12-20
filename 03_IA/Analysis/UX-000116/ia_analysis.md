# IA分析: 共有環境を利用できる状態に保つ

成果物種別: IA分析
分析対象: [UX-000116](../../../02_UX/Definitions/UX-000116/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 共有利用の開始、範囲変更、管理者の回復が必要になる | K001 | 対象環境・操作の目的と権限 |
| 招待を受け、本人として利用を始めたい | K007 | 有効な招待の宛先と本人の確認手段 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 共有の現在地 | [IA-020134](../../Definitions/IA-020134/ia_definition.md)<br>[IA-020135](../../Definitions/IA-020135/ia_definition.md) | 運用者が状態を観測 | UC-000051<br>UC-000052<br>UC-000053 |
| K002 | 管理権限と設定の証拠 | [IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020135](../../Definitions/IA-020135/ia_definition.md)<br>[IA-020125](../../Definitions/IA-020125/ia_definition.md) | 運用者が前提を照合 | UC-000051<br>UC-000052<br>UC-000053 |
| K003 | 初回設定の実績 | [IA-020135](../../Definitions/IA-020135/ia_definition.md) | 権限者が設定を開始 | UC-000051 |
| K004 | 本人の明示確認、閲覧・変更ごとの許可と対象 | [IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020125](../../Definitions/IA-020125/ia_definition.md)<br>[IA-020129](../../Definitions/IA-020129/ia_definition.md) | 管理担当または管理者が操作を選び、サービスがその都度、本人と現在の権限を確かめる | UC-000052 |
| K005 | 元の管理者と旧資格 | [IA-020136](../../Definitions/IA-020136/ia_definition.md)<br>[IA-020137](../../Definitions/IA-020137/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 回復担当が結合を修復 | UC-000053 |
| K006 | 実施対象と処置結果 | [IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md) | 担当が反映を照合 | UC-000051<br>UC-000052<br>UC-000053 |
| K007 | 招待と本人確認 | [IA-020131](../../Definitions/IA-020131/ia_definition.md)<br>[IA-020138](../../Definitions/IA-020138/ia_definition.md)<br>[IA-020132](../../Definitions/IA-020132/ia_definition.md)<br>[IA-020133](../../Definitions/IA-020133/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 受け手が宛先との一致を確認 | UC-000054 |

---

## 情報の引き継ぎと連続性

通常管理では役割と操作の組を確かめる。たとえば、管理担当はリポジトリを登録できるが、管理者を招待することはできない。
回復時は同じ管理者と既存情報を維持し、以前の資格ごとに失効を確かめる。招待の結合からは本人としての利用に必要な範囲だけを渡す。

[ドメイン理解：構成・共有と見える範囲](../../../01_Discovery/02_Domain_Understanding.md#repositories-and-sharing)と照合し、対象の所在が分かることと、本人が読み書きできることは別に確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→停止 | 設定の確認結果 | 以前に初期設定した証拠 | 取得できない環境を未設定として初期化する |
| K002→停止 | 本人・権限・対象のうち確認できない点 | 許された確認先。管理一覧は開示せず、変更もしない | 設定済みなら誰でも管理できるとみなす |
| K002→K003 | 未設定の根拠 | ホスト運用権限 | 初期化の重複 |
| K002→K004 | 登録済みの対象 | 現在有効な役割と、その操作に必要な権限 | 通常の管理操作を管理者の回復として扱う |
| K002→K005 | 既存管理者の識別 | 結合の相手と回復権限 | 権限の付け替え |
| K004→K006 | 登録解除の対象 | 既開始の仕事への影響 | 解除で自動停止 |
| K006→K006 | 元の管理処置 | 実際の結果 | 二重実施 |
| K006→UX-000117/K007 | 障害の発生点 | 回復後の同じ対象 | 回復で設定成功 |
| K006→K007 | 招待先と発行結果 | 招待の効力 | 発行で利用開始 |
| K006→終了 | 反映の証拠 | 変更前後の利用範囲 | 全員に適用 |
| K007→UX-000115/K001 | 招待先と本人 | 現在の資格 | 他人の範囲で利用 |
| K007→停止 | 招待の宛先 | 本人との一致と有効性 | 別人の結合 |

---

## 情報設計への反映

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-020135](../../Definitions/IA-020135/ia_definition.md) | 利用 | 初回設定と既存環境の管理を区別する |
| K002 | [IA-020125](../../Definitions/IA-020125/ia_definition.md) | 利用 | 役割の適用開始と解除時点から、その利用先で現在有効な役割を特定する |
| K005 | [IA-020130](../../Definitions/IA-020130/ia_definition.md) | 利用 | 管理者を復旧しても旧資格の失効は別に確かめる |
| K007 | [IA-020132](../../Definitions/IA-020132/ia_definition.md)<br>[IA-020133](../../Definitions/IA-020133/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 利用 | 招待を受けた人と許可された範囲を照合する |
| K001 | [IA-020134](../../Definitions/IA-020134/ia_definition.md) | 利用 | 初回設定と既存環境の管理を区別する |
| K002 | [IA-020127](../../Definitions/IA-020127/ia_definition.md) | 拡張 | 対象・本人の明示確認・現在の操作許可を照合し、設定済みでも権限が失効していれば停止する |
| K002 | [IA-020135](../../Definitions/IA-020135/ia_definition.md) | 利用 | 未設定の証拠と取得失敗を分ける |
| K003 | [IA-020135](../../Definitions/IA-020135/ia_definition.md) | 利用 | 登録が済んだ管理者を二重に作らない |
| K004 | [IA-020127](../../Definitions/IA-020127/ia_definition.md) | 利用 | 一覧の閲覧後に権限が失効した場合、先の確認を変更許可に使わない |
| K004 | [IA-020125](../../Definitions/IA-020125/ia_definition.md)<br>[IA-020129](../../Definitions/IA-020129/ia_definition.md) | 利用 | 役割ごとに操作できる登録先を絞る |
| K005 | [IA-020136](../../Definitions/IA-020136/ia_definition.md) | 拡張 | 管理者を復旧しても旧資格の失効は別に確かめる |
| K005 | [IA-020137](../../Definitions/IA-020137/ia_definition.md) | 利用 | 管理者を復旧しても旧資格の失効は別に確かめる |
| K006 | [IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md) | 拡張 | 一部の変更だけ反映された場合を追う |
| K007 | [IA-020131](../../Definitions/IA-020131/ia_definition.md)<br>[IA-020138](../../Definitions/IA-020138/ia_definition.md) | 利用 | 招待を受けた人と許可された範囲を照合する |
| 共有利用の開始と終了 | [LIF-020016/K001](../../Definitions/LIF-020016/lif_definition.md#lif-020016-k001)<br>[LIF-020016/K002](../../Definitions/LIF-020016/lif_definition.md#lif-020016-k002)<br>[LIF-020016/K003](../../Definitions/LIF-020016/lif_definition.md#lif-020016-k003) | 利用 | 未設定の確認、招待の結合、旧資格の失効は別に追う |
| 管理操作の確認 | [LIF-020006/K001](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k001)<br>[LIF-020002/K002](../../Definitions/LIF-020002/lif_definition.md#lif-020002-k002) | 利用 | 権限と変更実績を区別し、結果不明なら同じ処置に戻る |
| UX-000116 | [REL-020021](../../Definitions/REL-020021/rel_definition.md) | 利用 | 登録の変更前に現在の許可を確かめる。自分で進める範囲と相談先が分かる。 |
| UX-000116 | [REL-020022](../../Definitions/REL-020022/rel_definition.md) | 利用 | 以前の管理者として回復したか調べる。管理を再開する前に残る確認が分かる。 |

照合する情報マップ：[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　管理者の回復と新規登録を区別し、管理操作の結果を照合できるか。

後続の照合：UIでは「初期設定と既存管理者の回復」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
