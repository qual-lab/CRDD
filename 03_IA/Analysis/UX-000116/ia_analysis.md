# IA分析: 共有環境を利用できる状態に保つ

成果物種別: IA分析
分析対象: [UX-000116](../../../02_UX/Definitions/UX-000116/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 共有利用の開始、範囲変更、管理者の回復が必要になる | K001 | 対象環境・操作の目的と権限 |
| 招待を受け、本人として利用を始めたい | K007 | 有効な招待の宛先と本人の確認手段 |
| 管理者が離任し、管理を継続する人を確かめる | K008 | 離任対象と、現在管理を継続できる本人 |
| 正当な緊急失効の指示がある | K009 | 環境・失効対象と指示権限 |
| 管理できる人がおらず、従来の本人も回復できない | K010 | 不在と本人回復不能の根拠 |
| 事前指定された本人が対象の申請を受け取る | K011 | 同じ申請と現在の指定・資格 |
| 承認対象の本人が同じ交代の招待を確認する | K012 | 同じ承認・宛先と現在の効力 |
| 組織が一人の利用終了を決めた | K013 | 対象本人と終了判断、残りの依頼 |
| 組織が移行元と先を決めた | K014 | 元・先・基準時点と対象範囲 |
| 組織が共有環境の廃止を決めた | K015 | 同じ廃止判断と閉鎖前の引受先 |
| 組織の引受担当者が閉鎖前に引き渡された記録を持つ | K016 | 手元の記録、同じ廃止対象と確認権限 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 共有の現在地 | [IA-020134](../../Definitions/IA-020134/ia_definition.md)<br>[IA-020135](../../Definitions/IA-020135/ia_definition.md) | 運用者が状態を観測 | UC-000051<br>UC-000052<br>UC-000053 |
| K002 | 管理権限と設定の証拠 | [IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020135](../../Definitions/IA-020135/ia_definition.md)<br>[IA-020125](../../Definitions/IA-020125/ia_definition.md) | 運用者が前提を照合 | UC-000051<br>UC-000052<br>UC-000053 |
| K003 | 初回設定の実績 | [IA-020135](../../Definitions/IA-020135/ia_definition.md) | 権限者が設定を開始 | UC-000051 |
| K004 | 本人の明示確認、閲覧・変更ごとの許可と対象 | [IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020125](../../Definitions/IA-020125/ia_definition.md)<br>[IA-020129](../../Definitions/IA-020129/ia_definition.md)<br>[IA-020166](../../Definitions/IA-020166/ia_definition.md) | 管理担当または管理者が操作を選び、サービスがその都度、本人と現在の権限を確かめる | UC-000052 |
| K005 | 元の管理者と旧資格 | [IA-020136](../../Definitions/IA-020136/ia_definition.md)<br>[IA-020137](../../Definitions/IA-020137/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 回復担当が結合を修復 | UC-000053 |
| K006 | 実施対象と処置結果 | [IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md)<br>[IA-020167](../../Definitions/IA-020167/ia_definition.md)<br>[IA-020168](../../Definitions/IA-020168/ia_definition.md)<br>[IA-020169](../../Definitions/IA-020169/ia_definition.md) | 担当が元の処置に戻り、経路別の反映、残務の引受けおよび移行先の再開範囲を別に照合する | UC-000051<br>UC-000052<br>UC-000053<br>UC-000077<br>UC-000078<br>UC-000079<br>UC-000080<br>UC-000081 |
| K007 | 招待と本人確認 | [IA-020131](../../Definitions/IA-020131/ia_definition.md)<br>[IA-020138](../../Definitions/IA-020138/ia_definition.md)<br>[IA-020132](../../Definitions/IA-020132/ia_definition.md)<br>[IA-020133](../../Definitions/IA-020133/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 受け手が宛先との一致を確認 | UC-000054 |
| K008 | 管理を継続できる人に引き継ぐ | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 管理者：交代前後の実効権限。兼任者も資格別に判定。 | UC-000077 |
| K009 | 緊急失効の反映を確かめる | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 正当に失効を指示できる人：緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 | UC-000078 |
| K010 | 管理不能時に再確立を申請する | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 後任候補：自分の申請だけ。管理者一覧や指定者の名簿を返さない。 | UC-000079 |
| K011 | 別人への再確立の可否を決める | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 事前指定された承認者：承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 | UC-000079 |
| K012 | 承認後の本人確認と管理可否を確かめる | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 承認対象の後任者：付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 | UC-000079 |
| K013 | 一人の利用を終え、残務を引き継ぐ | [IA-020168](../../Definitions/IA-020168/ia_definition.md) | 管理者：最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 | UC-000080 |
| K014 | 移行先で利用を再開できる範囲を決める／切替前後の稼働と未完了件数を確認する | [IA-020169](../../Definitions/IA-020169/ia_definition.md)<br>[IA-020160](../../Definitions/IA-020160/ia_definition.md) | 移行元・先の各管理者：両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。<br>ホスト運用者：対象個体、受付状況と集計まで。個別内容を見せない。 | UC-000081 |
| K015 | 廃止前に利用終了と引き渡しを確認する | [IA-020170](../../Definitions/IA-020170/ia_definition.md) | 管理者：移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 | UC-000082 |
| K016 | 廃止後に引き渡された結果を確認する | [IA-020170](../../Definitions/IA-020170/ia_definition.md) | 組織の引受担当者：受領範囲だけで確認結果を追記。元の権限を復活させない。 | UC-000082 |

---

## 情報の引き継ぎと連続性

K003・K005：ホスト端末での処置結果を確認してから通常の管理画面へ移る。設定の有無が分からないときはホストで確認し直す。

接点を替えるときの確認：K003 初回設定はホスト端末で未設定を確認する。K004の日常管理は専用画面、K005の回復はホスト端末。確認不能なら既存登録の調査へ戻し、再初期化しない。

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
| K008→K006 | 元の交代と離任対象 | 継続者の実効権限と旧資格の反映 | 人数だけで解除して管理不能にする |
| K009→K006 | 正当な失効指示 | 失効先ごとの実績と管理可能性 | 失効で交代も完了とみなす |
| K010→UX-000117/K016 | 同じ環境・申請 | 稼働と不通の原因、観測時点 | 単なる不通を管理不能とみなす |
| K010→K011 | 同じ申請と管理不能の観測 | 事前の指定・資格・利害関係 | 申請を付与とみなす |
| K011→K012 | 同じ申請と承認根拠 | 認めた相手、指定の効力と管理不能・本人回復不能 | 管理者が復帰しても付与する |
| K012→K006 | 元の承認と結び付けた本人 | 旧資格の失効と後任の管理可否 | 招待の受領で管理可能とみなす |
| K013→UX-000117/K016 | 終了対象と本人 | 本人が見られる利用可否だけ | 他人の残務を本人に開示する |
| K013→K006 | 終了一件と残務 | 資格・招待・指定の失効、引受先 | ログアウトで離脱完了とみなす |
| K014→UX-000117/K016 | 同じ移行の元・先と時点 | 稼働と受付の観測範囲 | 未確認を未移行に置き換える |
| K014→K006 | 同じ移行と元の依頼 | 移行先の実効権限と旧側の未処置 | 旧依頼を二重発行する |
| K015→UX-000117/K017 | 同じ廃止の対象と保全状況 | 停止時の受付と残務、引受可否 | 停止で廃止も完了とみなす |
| K015→K016 | 閉鎖前に引き渡した同じ廃止の記録 | 停止実績、旧入口の無効、保全と受領 | 閉鎖後も旧画面が必要になる |
| K016→停止 | 引渡し記録と指定確認先 | 確認不能時の問い合わせ先 | 未確認なのに完了とする |

---

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [1](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-1)・UX-000116/K004 | 管理者・任意の承認者指定を記録・変更・解除する | [IA-020166](../../Definitions/IA-020166/ia_definition.md) 作成・更新 | [IA-020125](../../Definitions/IA-020125/ia_definition.md)・[IA-020127](../../Definitions/IA-020127/ia_definition.md)・[IA-020137](../../Definitions/IA-020137/ia_definition.md) | 指定なしも選べる。既存の判断履歴は上書きしない。 管理不能後の差し替え不可。通常の管理者変更も最後の一人を失わないか再判定。 |
| [2](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-2)・UX-000116/K008 | 管理者・管理を継続できる人に引き継ぐ | [IA-020167](../../Definitions/IA-020167/ia_definition.md) 作成・更新 | [IA-020124](../../Definitions/IA-020124/ia_definition.md)・[IA-020125](../../Definitions/IA-020125/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md)・[IA-020134](../../Definitions/IA-020134/ia_definition.md)・[IA-020137](../../Definitions/IA-020137/ia_definition.md)・[IA-020127](../../Definitions/IA-020127/ia_definition.md)・[IA-020131](../../Definitions/IA-020131/ia_definition.md)・[IA-020132](../../Definitions/IA-020132/ia_definition.md)・[IA-020133](../../Definitions/IA-020133/ia_definition.md) | 交代前後の実効権限。兼任者も資格別に判定。 資格変更・同時解除・確認不能なら確定しない。中断後は交代履歴から未反映分だけ確認。 |
| [3](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-3)・UX-000116/K009 | 正当に失効を指示できる人・緊急失効の反映を確かめる | [IA-020167](../../Definitions/IA-020167/ia_definition.md) 作成・更新 | [IA-020125](../../Definitions/IA-020125/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md)・[IA-020137](../../Definitions/IA-020137/ia_definition.md)・[IA-020166](../../Definitions/IA-020166/ia_definition.md)・[IA-020127](../../Definitions/IA-020127/ia_definition.md)・[IA-020131](../../Definitions/IA-020131/ia_definition.md)・[IA-020132](../../Definitions/IA-020132/ia_definition.md)・[IA-020133](../../Definitions/IA-020133/ia_definition.md) | 緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 疑いのある資格での承認は使わない。本人回復はK005、別人ならK010。 |
| [4](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-4)・UX-000116/K010 | 後任候補・管理不能時に再確立を申請する | [IA-020167](../../Definitions/IA-020167/ia_definition.md) 作成 | [IA-020134](../../Definitions/IA-020134/ia_definition.md)・[IA-020136](../../Definitions/IA-020136/ia_definition.md)・[IA-020166](../../Definitions/IA-020166/ia_definition.md)・[IA-020124](../../Definitions/IA-020124/ia_definition.md)・[IA-020125](../../Definitions/IA-020125/ia_definition.md)・[IA-020137](../../Definitions/IA-020137/ia_definition.md) | 自分の申請だけ。管理者一覧や指定者の名簿を返さない。 管理不能と単なる不通を区別。申請に管理者資格を要求せず、申請を権限付与としない。 |
| [5](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-5)・UX-000116/K011 | 事前指定された承認者・別人への再確立の可否を決める | [IA-020167](../../Definitions/IA-020167/ia_definition.md) 参照・更新 | [IA-020166](../../Definitions/IA-020166/ia_definition.md)・[IA-020137](../../Definitions/IA-020137/ia_definition.md)・[IA-020124](../../Definitions/IA-020124/ia_definition.md)・[IA-020125](../../Definitions/IA-020125/ia_definition.md)・[IA-020134](../../Definitions/IA-020134/ia_definition.md)・[IA-020136](../../Definitions/IA-020136/ia_definition.md)・[IA-020127](../../Definitions/IA-020127/ia_definition.md) | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 管理者復帰・確認不能・未指定・条件不足・自己承認・矛盾なら付与しない。判断変更時は同じ申請を再確認。 |
| [6](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-6)・UX-000116/K012 | 承認対象の後任者・承認後の本人確認と管理可否を確かめる | [IA-020167](../../Definitions/IA-020167/ia_definition.md) 参照 | [IA-020124](../../Definitions/IA-020124/ia_definition.md)・[IA-020125](../../Definitions/IA-020125/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md)・[IA-020137](../../Definitions/IA-020137/ia_definition.md)・[IA-020166](../../Definitions/IA-020166/ia_definition.md)・[IA-020134](../../Definitions/IA-020134/ia_definition.md)・[IA-020136](../../Definitions/IA-020136/ia_definition.md)・[IA-020127](../../Definitions/IA-020127/ia_definition.md)・[IA-020131](../../Definitions/IA-020131/ia_definition.md)・[IA-020132](../../Definitions/IA-020132/ia_definition.md)・[IA-020133](../../Definitions/IA-020133/ia_definition.md) | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 管理者復帰・確認不能なら付与を止め、結果不明なら照会。前任者の資格や内容権限は継承しない。 |
| [7](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-7)・UX-000116/K013 | 管理者・一人の利用を終え、残務を引き継ぐ | [IA-020168](../../Definitions/IA-020168/ia_definition.md) 作成・更新 | [IA-020124](../../Definitions/IA-020124/ia_definition.md)・[IA-020125](../../Definitions/IA-020125/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md)・[IA-020137](../../Definitions/IA-020137/ia_definition.md)・[IA-020166](../../Definitions/IA-020166/ia_definition.md)・[IA-020167](../../Definitions/IA-020167/ia_definition.md)・[IA-020083](../../Definitions/IA-020083/ia_definition.md)・[IA-020084](../../Definitions/IA-020084/ia_definition.md)・[IA-020127](../../Definitions/IA-020127/ia_definition.md)・[IA-020131](../../Definitions/IA-020131/ia_definition.md)・[IA-020132](../../Definitions/IA-020132/ia_definition.md)・[IA-020133](../../Definitions/IA-020133/ia_definition.md) | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 最後の承認者なら再確立できなくなるリスクを伝え、離脱を妨げない。最後の管理者を兼ねるなら通常解除を止めK008、緊急時はK009。未処置の引受先と確認先を残す。 |
| [8](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-8)・UX-000116/K014 | 移行元・先の各管理者・移行先で利用を再開できる範囲を決める | [IA-020169](../../Definitions/IA-020169/ia_definition.md) 作成・更新 | [IA-020129](../../Definitions/IA-020129/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md)・[IA-020134](../../Definitions/IA-020134/ia_definition.md)・[IA-020137](../../Definitions/IA-020137/ia_definition.md)・[IA-020166](../../Definitions/IA-020166/ia_definition.md)・[IA-020167](../../Definitions/IA-020167/ia_definition.md)・[IA-020168](../../Definitions/IA-020168/ia_definition.md)・[IA-020083](../../Definitions/IA-020083/ia_definition.md)・[IA-020094](../../Definitions/IA-020094/ia_definition.md)・[IA-020080](../../Definitions/IA-020080/ia_definition.md)・[IA-020127](../../Definitions/IA-020127/ia_definition.md)・[IA-020131](../../Definitions/IA-020131/ia_definition.md)・[IA-020132](../../Definitions/IA-020132/ia_definition.md)・[IA-020133](../../Definitions/IA-020133/ia_definition.md) | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 旧側を確認できなければ未移行と不明を分ける。移行元の廃止はK015の別判断。 |
| [9](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-9)・UX-000116/K014 | ホスト運用者・切替前後の稼働と未完了件数を確認する | [IA-020160](../../Definitions/IA-020160/ia_definition.md)・[IA-020169](../../Definitions/IA-020169/ia_definition.md) 参照 | [IA-020161](../../Definitions/IA-020161/ia_definition.md)・[IA-020163](../../Definitions/IA-020163/ia_definition.md)・[IA-020165](../../Definitions/IA-020165/ia_definition.md) | 対象個体、受付状況と集計まで。個別内容を見せない。 構成や稼働だけで資格を有効にしない。接続不能ならUX-000117/K016へ。 |
| [10](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-10)・UX-000116/K015 | 管理者・廃止前に利用終了と引き渡しを確認する | [IA-020170](../../Definitions/IA-020170/ia_definition.md) 作成・更新 | [IA-020129](../../Definitions/IA-020129/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md)・[IA-020137](../../Definitions/IA-020137/ia_definition.md)・[IA-020163](../../Definitions/IA-020163/ia_definition.md)・[IA-020164](../../Definitions/IA-020164/ia_definition.md)・[IA-020165](../../Definitions/IA-020165/ia_definition.md)・[IA-020166](../../Definitions/IA-020166/ia_definition.md)・[IA-020167](../../Definitions/IA-020167/ia_definition.md)・[IA-020168](../../Definitions/IA-020168/ia_definition.md)・[IA-020169](../../Definitions/IA-020169/ia_definition.md)・[IA-020127](../../Definitions/IA-020127/ia_definition.md)・[IA-020131](../../Definitions/IA-020131/ia_definition.md)・[IA-020132](../../Definitions/IA-020132/ia_definition.md)・[IA-020133](../../Definitions/IA-020133/ia_definition.md) | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 対象が不明なら管理を残す。運用停止はUX-000117/K017〜K018へ。 |
| [11](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-11)・UX-000116/K016 | 組織の引受担当者・廃止後に引き渡された結果を確認する | [IA-020170](../../Definitions/IA-020170/ia_definition.md) 参照・更新 | [IA-020164](../../Definitions/IA-020164/ia_definition.md)・[IA-020165](../../Definitions/IA-020165/ia_definition.md) | 受領範囲だけで確認結果を追記。元の権限を復活させない。 閉鎖した画面に依存しない。未確認なら指定済みの確認先に照会し、完了を保留。 |
| [14](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-14)・UX-000116/K004 | 管理者・管理担当・許された範囲で登録先を再照合する | [IA-020129](../../Definitions/IA-020129/ia_definition.md) 参照・更新 | [IA-020047](../../Definitions/IA-020047/ia_definition.md)・[IA-020127](../../Definitions/IA-020127/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 許可された登録に限定。 同名の別対象なら旧参照を保持。 |

利用範囲の判断：K004の管理者・管理担当（CH-000004）は[IA-020123 利用者](../../Definitions/IA-020123/ia_definition.md#利用範囲)を参照・更新、K005の回復権限を持つホスト運用者・既存管理者（CH-000005）は[IA-020136 管理者と本人確認先の再設定](../../Definitions/IA-020136/ia_definition.md#利用範囲)を作成する。初期設定と回復は同じ端末でも同じ操作ではない。段階のすべての情報を各経路の操作対象にはしない。

再探索の段階では、変更とその反映、管理継続と残務の引き渡しを別々に判定する。元と先の環境は個別に認可し、引き受ける人へは必要な情報だけを渡す。閉鎖後の照会は旧画面ではなく引渡し記録を起点にする。

照合のために読む情報と、許可を得て反映する情報は別である。事前指定、通常交代、緊急失効、承認と本人確認、利用終了、移行・廃止および登録の再照合では、操作ごとの明示確認・現在許可から処置結果へつなぐ。承認は同じ申請に限る例外であり、通常の管理資格にはしない。

- 通常交代と別人への再確立では、新任の登録・招待は必要な場合だけ行い、役割付与は現在の効力を確認した正規の処置として記録する。承認対象の後任には付与操作を渡さない。
- 緊急失効、利用終了、廃止の反映先は、その判断が対象にした役割・資格・指定・招待に限る。再発行元の招待と新しい招待を別に照合し、移行時に照合しただけでは旧招待の効力を変更しない。
- リポジトリ移転では同名や旧パスだけで登録を付け替えない。移行では元の受付・処置と照会先を結び、結果不明なら同じ依頼に戻って再発行しない。

利用経路の照合：[CH-000005](../CH-000005/ia_analysis.md)、[CH-000004](../CH-000004/ia_analysis.md)、[CH-000002](../CH-000002/ia_analysis.md)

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
| K004 | [IA-020166](../../Definitions/IA-020166/ia_definition.md) | 利用 | 現在有効な管理者だけが事前指定を記録し、過去の判断は上書きしない。 |
| K008 | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 利用 | 交代前後の実効権限。兼任者も資格別に判定。 |
| K009 | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 利用 | 緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 |
| K010 | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 利用 | 自分の申請だけ。管理者一覧や指定者の名簿を返さない。 |
| K011 | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 利用 | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |
| K012 | [IA-020167](../../Definitions/IA-020167/ia_definition.md) | 利用 | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |
| K013 | [IA-020168](../../Definitions/IA-020168/ia_definition.md) | 利用 | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| K014 | [IA-020169](../../Definitions/IA-020169/ia_definition.md)<br>[IA-020160](../../Definitions/IA-020160/ia_definition.md) | 利用 | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 対象個体、受付状況と集計まで。個別内容を見せない。 |
| K015 | [IA-020170](../../Definitions/IA-020170/ia_definition.md) | 利用 | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| K016 | [IA-020170](../../Definitions/IA-020170/ia_definition.md) | 利用 | 受領範囲だけで確認結果を追記。元の権限を復活させない。 |
| 管理継続と引き渡し | [LIF-020018/K001](../../Definitions/LIF-020018/lif_definition.md#lif-020018-k001)<br>[LIF-020018/K002](../../Definitions/LIF-020018/lif_definition.md#lif-020018-k002)<br>[LIF-020018/K003](../../Definitions/LIF-020018/lif_definition.md#lif-020018-k003)<br>[LIF-020018/K004](../../Definitions/LIF-020018/lif_definition.md#lif-020018-k004) | 利用 | 指定、継続、反映、引き渡しのいずれかだけで完了にしない。 |
| 管理継続と移行 | [REL-020036](../../Definitions/REL-020036/rel_definition.md)<br>[REL-020037](../../Definitions/REL-020037/rel_definition.md) | 利用 | 同じ環境の有効な管理者、同じ依頼の受付と残務をたどる。 |
| K004 | [IA-020125](../../Definitions/IA-020125/ia_definition.md)<br>[IA-020129](../../Definitions/IA-020129/ia_definition.md) | 利用 | 役割ごとに操作できる登録先を絞る |
| K005 | [IA-020136](../../Definitions/IA-020136/ia_definition.md) | 拡張 | 管理者を復旧しても旧資格の失効は別に確かめる |
| K005 | [IA-020137](../../Definitions/IA-020137/ia_definition.md) | 利用 | 管理者を復旧しても旧資格の失効は別に確かめる |
| K006 | [IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md) | 拡張 | 一部の変更だけ反映された場合を追う |
| K006 | [IA-020167](../../Definitions/IA-020167/ia_definition.md)<br>[IA-020168](../../Definitions/IA-020168/ia_definition.md)<br>[IA-020169](../../Definitions/IA-020169/ia_definition.md) | 利用 | 同じ対象に限って反映と未処置を照合する。不明を未反映や再実施の許可としない。 |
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
