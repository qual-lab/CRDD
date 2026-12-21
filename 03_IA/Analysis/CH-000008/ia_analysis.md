# CH-000008 製品情報の公開の情報設計分析

成果物種別: CH別IA分析

- 分析対象: [CH-000008](../../../02_UX/Definitions/CH-000008/channel_definition.md)
- 入力版・承認範囲・除外: [8acc49e64957・UX承認範囲](../../../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)と[今回の改訂範囲・移行判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。要求指定とUXで選んだ経路を含む。見送り・検討中の経路は除く。[利用段階の逆引き](../../../02_UX/03_Journey_Map.md#利用チャネルの全体像)

## どの仕事を比較したか

| UC-ID・操作 | UX-ID・段階 | 主体・方式 | 必要な情報・利用条件 | 根拠となる分析 |
|---|---|---|---|---|
| [UC-000069](../UC-000069/ia_analysis.md) 媒体向けの主張を準備する | [UX-000122](../UX-000122/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000122/ux_definition.md#k003)・[K005](../../../02_UX/Definitions/UX-000122/ux_definition.md#k005) | 原稿担当者／方式指定なし | 掲載する主張・省略と適用条件。提供義務（A・すべて） | [成果の条件](../UC-000069/ia_analysis.md)・[引き継ぎ](../UX-000122/ia_analysis.md) |
| [UC-000070](../UC-000070/ia_analysis.md) 承認した内容を掲載・訂正する | [UX-000122](../UX-000122/ia_analysis.md) [K006](../../../02_UX/Definitions/UX-000122/ux_definition.md#k006)・[K007](../../../02_UX/Definitions/UX-000122/ux_definition.md#k007) | 公開判断者・掲載担当者／方式指定なし | 公開判断・媒体別の掲載と訂正。提供義務（A・すべて） | [成果の条件](../UC-000070/ia_analysis.md)・[引き継ぎ](../UX-000122/ia_analysis.md) |
| [UC-000071](../UC-000071/ia_analysis.md) 反応が指す掲載版を調べる | [UX-000122](../UX-000122/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000122/ux_definition.md#k008)・[K009](../../../02_UX/Definitions/UX-000122/ux_definition.md#k009)・[K010](../../../02_UX/Definitions/UX-000122/ux_definition.md#k010) | 反応の分析担当者／方式指定なし | 反応の出所・当時の掲載版。提供義務（A・すべて） | [成果の条件](../UC-000071/ia_analysis.md)・[引き継ぎ](../UX-000122/ia_analysis.md) |

## 何を共通にし、何を分けるか

| 比較した論点 | 共通に保つ意味 | 固有の差・開示範囲 | 判断理由・反例 |
|---|---|---|---|
| 公開判断と実際の掲載 | 製品版、媒体別原稿、残した主張と条件、公開判断の範囲を結ぶ | 短縮時に省略した主張は掲載したものとして扱わない | 製品の版が同じでも掲載文と根拠は媒体で異なり得る |
| 訂正と反応 | 観測した時点と当時の掲載版を保持する | 訂正前後の主張と反応を分け、反応の解釈を事実としない | 訂正後の文章に古い反応を付け替えると根拠を誤る。 |

## 他の経路に移るとき何を照合するか

| 相手CH-ID・接点 | 同じ対象を特定する情報 | 状態・時点・権限の再確認 | 確認不能時の扱い |
|---|---|---|---|
| [CH-000007](../CH-000007/ia_analysis.md) 個別の報告を照合 | 報告が指す媒体・掲載時点と対象版 | 出所と利用・開示許可 | 掲載版を特定できなければ帰属を保留 |

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [20](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-20)・UX-000122/K007 | 公開判断者・掲載担当者・取り下げの対象と反映結果を確認する | [IA-000142](../../Definitions/IA-000142/ia_definition.md) 参照・更新 | [IA-000143](../../Definitions/IA-000143/ia_definition.md) | 実際の反映と判断の時点を分ける。 結果不明なら同じ掲載先を再確認。 |
| [21](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-21)・UX-000122/K008 | 反応を調べる人・撤回前の反応を当時の掲載版で確かめる | [IA-020152](../../Definitions/IA-020152/ia_definition.md)・[IA-000142](../../Definitions/IA-000142/ia_definition.md) 参照 | [IA-000143](../../Definitions/IA-000143/ia_definition.md) | 掲載内容と当時の主張だけ。 不明な反応は帰属保留。 |

利用範囲の判断：公開する主張と観測した反応を掲載時の版で結ぶ。訂正前の反応を移さない。直接扱う例は[IA-000138 発信内容](../../Definitions/IA-000138/ia_definition.md#利用範囲)。

確認に使う項目：[IA-000142/K005](../../Definitions/IA-000142/ia_definition.md#ia-000142-k005) 掲載した原稿の版、[IA-000142/K007](../../Definitions/IA-000142/ia_definition.md#ia-000142-k007) 訂正履歴、[IA-020153/K001](../../Definitions/IA-020153/ia_definition.md#ia-020153-k001) 当時の掲載記録。

| 不足・矛盾・判断 | IA-ID／項目 | LIF-ID・REL-ID・MAP-ID | 反映内容または変更不要の根拠 |
|---|---|---|---|
| 公開判断と実際の掲載 | [IA-000036](../../Definitions/IA-000036/ia_definition.md)、[IA-000040](../../Definitions/IA-000040/ia_definition.md)、[IA-000051](../../Definitions/IA-000051/ia_definition.md) | [LIF-000009/K001](../../Definitions/LIF-000009/lif_definition.md#lif-000009-k001)、[LIF-000009/K002](../../Definitions/LIF-000009/lif_definition.md#lif-000009-k002) | 製品版、媒体別原稿、残した主張と条件、公開判断の範囲を結ぶ。経路を替えてもこの状態の履歴を引き継ぐ。 |
| 訂正と反応 | [IA-000036](../../Definitions/IA-000036/ia_definition.md) K003、[IA-000037](../../Definitions/IA-000037/ia_definition.md) K009〜K017 | [REL-020031](../../Definitions/REL-020031/rel_definition.md)、[MAP-000002](../../Definitions/MAP-000002/map_definition.md) | 訂正前後の主張と反応を分け、反応の解釈を事実としない。利用条件に主体と方式を残し、同じ対象の型を増やさない。 |

## 未決事項と下流への引き渡し

媒体別の省略と訂正前の反応を同時に試す。不明な掲載版は発信担当に戻す。外部媒体そのものの設計は含めない。

UIは許された範囲で「公開判断と実際の掲載」の見分け方を、SPECは「訂正と反応」の判断条件を照合する。品質保証では「製品の版が同じでも掲載文と根拠は媒体で異なり得る」を反例とし、検証した対象版と検証手順の版を区別する。外部運営で完結する場合は運用で確認し、専用のソフトウェア機能を前提としない。

## Checklist

- [x] 同じチャネルを利用する仕事を横断して比較した
- [x] 共通条件・固有差・不足の判断を根拠へ戻せる
- [x] 他経路との照合不能や許可の違いを確認した
- [x] 定義への反映と未決事項を区別した
