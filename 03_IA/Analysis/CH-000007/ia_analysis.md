# CH-000007 製品フィードバックの情報設計分析

成果物種別: CH別IA分析

- 分析対象: [CH-000007](../../../02_UX/Definitions/CH-000007/channel_definition.md)
- 入力版・承認範囲・除外: [8acc49e64957・UX承認範囲](../../../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)と[今回の改訂範囲・移行判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。要求指定とUXで選んだ経路を含む。見送り・検討中の経路は除く。[利用段階の逆引き](../../../02_UX/03_Journey_Map.md#利用チャネルの全体像)

## どの仕事を比較したか

| UC-ID・操作 | UX-ID・段階 | 主体・方式 | 必要な情報・利用条件 | 根拠となる分析 |
|---|---|---|---|---|
| [UC-000072](../UC-000072/ia_analysis.md) 不具合や提案を届けて回答を読む | [UX-000123](../UX-000123/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000123/ux_definition.md#k001)・[K003](../../../02_UX/Definitions/UX-000123/ux_definition.md#k003)・[K005](../../../02_UX/Definitions/UX-000123/ux_definition.md#k005) | 提出者／方式指定なし | 提出内容・受領と回答。提供義務（A・すべて） | [成果の条件](../UC-000072/ia_analysis.md)・[引き継ぎ](../UX-000123/ia_analysis.md) |
| [UC-000073](../UC-000073/ia_analysis.md) 利用結果や提案を受け付けて回答する | [UX-000123](../UX-000123/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000123/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000123/ux_definition.md#k003)・[K004](../../../02_UX/Definitions/UX-000123/ux_definition.md#k004) | 受付担当者／方式指定なし | 提出者・受付先・開示範囲と対応理由。提供義務（A・すべて） | [成果の条件](../UC-000073/ia_analysis.md)・[引き継ぎ](../UX-000123/ia_analysis.md) |

## 何を共通にし、何を分けるか

| 比較した論点 | 共通に保つ意味 | 固有の差・開示範囲 | 判断理由・反例 |
|---|---|---|---|
| 提出と受領 | 提出した内容・時点、対象の製品版、受付の有無を結ぶ | 提出者が知る送信の事実と、受付側が知る到着は別 | 送った記録だけでは相手が受領したと判断できない |
| 採否と回答 | 追加確認、判断と理由、回答の到達を分ける | 連絡先、ライセンス、利用許可、公開できる範囲を区別する | 回答済みでも相手の受領や公開への同意を推定しない。 |

## 他の経路に移るとき何を照合するか

| 相手CH-ID・接点 | 同じ対象を特定する情報 | 状態・時点・権限の再確認 | 確認不能時の扱い |
|---|---|---|---|
| [CH-000008](../CH-000008/ia_analysis.md) 許可された事例の紹介 | 提出した版と利用許可が及ぶ箇所 | 引用の許可・権利と訂正の有無 | 対応不能なら引用せず元の受付に確認 |

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [26](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-26)・UX-000123/K004 | 受付担当者・未回答の報告を引き継ぐ | [IA-020155](../../Definitions/IA-020155/ia_definition.md)・[IA-020157](../../Definitions/IA-020157/ia_definition.md) 参照 | [IA-020025](../../Definitions/IA-020025/ia_definition.md) | 許された引受先・回答先だけ。 媒体を閉じただけでは完了としない。 |
| [27](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-27)・UX-000123/K005 | 提出者・移転後の回答先で元の報告を確認する | [IA-020155](../../Definitions/IA-020155/ia_definition.md)・[IA-020157](../../Definitions/IA-020157/ia_definition.md) 参照 | [IA-020025](../../Definitions/IA-020025/ia_definition.md) | 自分の報告と実際に届いた回答のみ。 到達不明なら新規報告を強いず、案内した先へ照会。 |

利用範囲の判断：提出者の追加材料と受け手の採否・回答を区別する。直接扱う例は[IA-020155 外部からの報告](../../Definitions/IA-020155/ia_definition.md#利用範囲)。

確認に使う項目：[IA-020157/K004](../../Definitions/IA-020157/ia_definition.md#ia-020157-k004) 回答が届いたか、[IA-020157/K006](../../Definitions/IA-020157/ia_definition.md#ia-020157-k006) 対応の根拠。

| 不足・矛盾・判断 | IA-ID／項目 | LIF-ID・REL-ID・MAP-ID | 反映内容または変更不要の根拠 |
|---|---|---|---|
| 提出と受領 | [IA-000036](../../Definitions/IA-000036/ia_definition.md)、[IA-000039](../../Definitions/IA-000039/ia_definition.md)、[IA-000040](../../Definitions/IA-000040/ia_definition.md) | [LIF-020007/K001](../../Definitions/LIF-020007/lif_definition.md#lif-020007-k001) | 提出した内容・時点、対象の製品版、受付の有無を結ぶ。経路を替えてもこの状態の履歴を引き継ぐ。 |
| 採否と回答 | [IA-000036](../../Definitions/IA-000036/ia_definition.md) K003、[IA-000037](../../Definitions/IA-000037/ia_definition.md) K009〜K017 | [REL-020033](../../Definitions/REL-020033/rel_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md) | 連絡先、ライセンス、利用許可、公開できる範囲を区別する。利用条件に主体と方式を残し、同じ対象の型を増やさない。 |

## 未決事項と下流への引き渡し

外部窓口だけで運営しても受領から回答まで追えるか。受付先と製品機能の要否は運営責任者へ。専用画面を前提としない。

UIは許された範囲で「提出と受領」の見分け方を、SPECは「採否と回答」の判断条件を照合する。品質保証では「送った記録だけでは相手が受領したと判断できない」を反例とし、検証した対象版と検証手順の版を区別する。外部運営で完結する場合は運用で確認し、専用のソフトウェア機能を前提としない。

## Checklist

- [x] 同じチャネルを利用する仕事を横断して比較した
- [x] 共通条件・固有差・不足の判断を根拠へ戻せる
- [x] 他経路との照合不能や許可の違いを確認した
- [x] 定義への反映と未決事項を区別した
