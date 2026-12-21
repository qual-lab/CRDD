# CH-000005 コマンド操作の情報設計分析

> IAは採用済み。UIへ全件移行し、改訂版のSPECへの移行判断は保留。

成果物種別: CH別IA分析

- 分析対象: [CH-000005](../../../02_UX/Definitions/CH-000005/channel_definition.md)
- 入力版・承認範囲・除外: [8acc49e64957・UX承認範囲](../../../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)と[今回の改訂範囲・移行判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。要求指定とUXで選んだ経路を含む。見送り・検討中の経路は除く。[利用段階の逆引き](../../../02_UX/03_Journey_Map.md#利用チャネルの全体像)

## どの仕事を比較したか

| UC-ID・操作 | UX-ID・段階 | 主体・方式 | 必要な情報・利用条件 | 根拠となる分析 |
|---|---|---|---|---|
| [UC-000081](../UC-000081/ia_analysis.md) 切替前後の稼働と未完了件数を確認する | [UX-000116](../UX-000116/ia_analysis.md) [K014](../../../02_UX/Definitions/UX-000116/ux_definition.md#k014) | CH-000005/K002：ホスト運用者／方式指定なし | 対象個体、受付状況と集計まで。個別内容を見せない。 UXで採用（B・すべて） | [成果の条件](../UC-000081/ia_analysis.md)・[引き継ぎ](../UX-000116/ia_analysis.md) |
| [UC-000020](../UC-000020/ia_analysis.md) 対象を指定して事前検査を実行する | [UX-000105](../UX-000105/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000105/ux_definition.md#k003) | CH-000005/K001：文書の作成者（本人・許可されたAI）／方式指定なし | 対象版・検査範囲・結果と未確認箇所。UXで採用（A・すべて） | [成果の条件](../UC-000020/ia_analysis.md)・[引き継ぎ](../UX-000105/ia_analysis.md) |
| [UC-000051](../UC-000051/ia_analysis.md) 最初の管理者を設定する | [UX-000116](../UX-000116/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000116/ux_definition.md#k003) | CH-000005/K002：ホスト運用者／ホスト端末 | 対象環境・未設定の確認範囲と処置結果。提供義務（A・すべて） | [成果の条件](../UC-000051/ia_analysis.md)・[引き継ぎ](../UX-000116/ia_analysis.md) |
| [UC-000053](../UC-000053/ia_analysis.md) 管理を再開する | [UX-000116](../UX-000116/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000116/ux_definition.md#k005) | CH-000005/K002：回復権限を持つホスト運用者・既存管理者／ホスト端末 | 既存管理者の本人確認と復旧結果。提供義務（A・すべて） | [成果の条件](../UC-000053/ia_analysis.md)・[引き継ぎ](../UX-000116/ia_analysis.md) |
| [UC-000055](../UC-000055/ia_analysis.md) 同じ版に含まれる代表ツールを起動して結果を確かめる | [UX-000117](../UX-000117/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000117/ux_definition.md#k002)・[K006](../../../02_UX/Definitions/UX-000117/ux_definition.md#k006) | CH-000005/K001：基盤の導入担当者／方式指定なし | 取り込んだ版・対応ツール・起動条件。UXで採用（B・すべて） | [成果の条件](../UC-000055/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000056](../UC-000056/ia_analysis.md) 候補を試し、現在有効な版と区別する | [UX-000117](../UX-000117/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000117/ux_definition.md#k003)・[K006](../../../02_UX/Definitions/UX-000117/ux_definition.md#k006) | CH-000005/K002：更新担当者／方式指定なし | 候補版・現行版・確認結果・有効化の判断。UXで採用（B・すべて） | [成果の条件](../UC-000056/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000057](../UC-000057/ia_analysis.md) 単体で手元の構成候補と実際の選択を照合する | [UX-000117](../UX-000117/ia_analysis.md) [K003](../../../02_UX/Definitions/UX-000117/ux_definition.md#k003)・[K006](../../../02_UX/Definitions/UX-000117/ux_definition.md#k006) | CH-000005/K002：ローカル設定者／方式指定なし | 利用環境・役・許可された候補・実効構成。UXで採用（B・すべて） | [成果の条件](../UC-000057/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000058](../UC-000058/ia_analysis.md) 以前の構成に戻し、復旧結果を確認する | [UX-000117](../UX-000117/ia_analysis.md) [K005](../../../02_UX/Definitions/UX-000117/ux_definition.md#k005)・[K006](../../../02_UX/Definitions/UX-000117/ux_definition.md#k006) | CH-000005/K002：更新担当者／方式指定なし | 環境・以前の有効版・復旧結果。UXで採用（B・すべて） | [成果の条件](../UC-000058/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000059](../UC-000059/ia_analysis.md) 通常の入口を使わずに故障箇所を調べる | [UX-000117](../UX-000117/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000117/ux_definition.md#k007)・[K008](../../../02_UX/Definitions/UX-000117/ux_definition.md#k008) | CH-000005/K002：許可された運用者／方式指定なし | 仕事・環境・停止箇所・観測時点。UXで採用（B・すべて） | [成果の条件](../UC-000059/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000048](../UC-000048/ia_analysis.md) 許可された回復後に同じ仕事の再開可否を確認する | [UX-000117](../UX-000117/ia_analysis.md) [K009](../../../02_UX/Definitions/UX-000117/ux_definition.md#k009)・[K010](../../../02_UX/Definitions/UX-000117/ux_definition.md#k010) | CH-000005/K002：復旧担当者／方式指定なし | 元の依頼・試行・確認済みの作用・回復義務。UXで採用（C・すべて） | [成果の条件](../UC-000048/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000060](../UC-000060/ia_analysis.md) 対象を再確認して回復・清掃し、残存を確かめる | [UX-000117](../UX-000117/ia_analysis.md) [K009](../../../02_UX/Definitions/UX-000117/ux_definition.md#k009)・[K013](../../../02_UX/Definitions/UX-000117/ux_definition.md#k013)・[K014](../../../02_UX/Definitions/UX-000117/ux_definition.md#k014) | CH-000005/K002：復旧担当者／方式指定なし | 作業・資源の所有者・回復義務・観測結果。UXで採用（B・すべて） | [成果の条件](../UC-000060/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000061](../UC-000061/ia_analysis.md) 使用状況を確認し、許可されたデータだけ手動で清掃する | [UX-000117](../UX-000117/ia_analysis.md) [K013](../../../02_UX/Definitions/UX-000117/ux_definition.md#k013) | CH-000005/K002：実行環境の管理者／方式指定なし | 保持条件・参照状況・回復に必要な記録。UXで採用（B・すべて） | [成果の条件](../UC-000061/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000074](../UC-000074/ia_analysis.md) 設定済みの共有環境を起動して利用開始を判断する | [UX-000117](../UX-000117/ia_analysis.md) [K015](../../../02_UX/Definitions/UX-000117/ux_definition.md#k015) | CH-000005/K002：ホスト運用者／方式指定なし | 対象環境・今回の起動結果・必要なサービス。UXで採用（A・すべて） | [成果の条件](../UC-000074/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000075](../UC-000075/ia_analysis.md) 担当サーバーの稼働と必要なサービスの応答を確認する | [UX-000117](../UX-000117/ia_analysis.md) [K016](../../../02_UX/Definitions/UX-000117/ux_definition.md#k016) | CH-000005/K002：ホスト運用者／方式指定なし | 環境・個体・今回の起動・観測時点。UXで採用（A・すべて） | [成果の条件](../UC-000075/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000076](../UC-000076/ia_analysis.md) 仕事と受付への影響から停止するか決める | [UX-000117](../UX-000117/ia_analysis.md) [K017](../../../02_UX/Definitions/UX-000117/ux_definition.md#k017) | CH-000005/K002：ホスト運用者／方式指定なし | 環境・集計範囲と時点・待機数・保全と再開の見込み。UXで採用（A・すべて） | [成果の条件](../UC-000076/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |
| [UC-000076](../UC-000076/ia_analysis.md) 停止を実施して結果と残る処置を確認する | [UX-000117](../UX-000117/ia_analysis.md) [K018](../../../02_UX/Definitions/UX-000117/ux_definition.md#k018) | CH-000005/K002：ホスト運用者／方式指定なし | 対象・停止依頼・観測時点・保存と残存・引受先。UXで採用（D・すべて） | [成果の条件](../UC-000076/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |

## 何を共通にし、何を分けるか

単体ツールでは実行者・契機・入力版と確認結果を追う。保守操作ではさらに対象環境の稼働状況、処置の許可と実際の反映が必要。代表ツールの起動成功は通常運転の証拠ではない。

| 比較した論点 | 共通に保つ意味 | 固有の差・開示範囲 | 判断理由・反例 |
|---|---|---|---|
| 初回設定と回復 | ホスト・環境・管理者登録の対応と確認時点を保持する | 初回は未設定の積極的な確認、回復は以前の登録との同一性と旧資格の効力が必要 | 画面が使えないことは未設定の証明にならない |
| 手動確認と自動処理 | 操作の対象版・引数の意味、終了事実、確認できた範囲を分ける | 検査では未検査範囲、清掃では残存と観測不能を区別する | コマンドの終了だけで検査合格や残存なしにしない。Git標準操作を独自コマンドにしない。 |

## 他の経路に移るとき何を照合するか

| 相手CH-ID・接点 | 同じ対象を特定する情報 | 状態・時点・権限の再確認 | 確認不能時の扱い |
|---|---|---|---|
| [CH-000004](../CH-000004/ia_analysis.md) 日常管理に移る | 同じ共有環境・管理者の結び付き | 有効資格と管理権限、設定の進行 | ホスト側で確認し初期化を繰り返さない |
| [CH-000002](../CH-000002/ia_analysis.md) 検査記録へ戻る | 入力の版と検査対象範囲 | 実行時の版と現在の版の差 | 根拠不足を明記し必要箇所を再確認 |

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [9](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-9)・UX-000116/K014 | ホスト運用者・切替前後の稼働と未完了件数を確認する | [IA-020160](../../Definitions/IA-020160/ia_definition.md)・[IA-020169](../../Definitions/IA-020169/ia_definition.md) 参照 | [IA-020161](../../Definitions/IA-020161/ia_definition.md)・[IA-020163](../../Definitions/IA-020163/ia_definition.md)・[IA-020165](../../Definitions/IA-020165/ia_definition.md) | 対象個体、受付状況と集計まで。個別内容を見せない。 構成や稼働だけで資格を有効にしない。接続不能ならUX-000117/K016へ。 |
| [25](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-25)・UX-000117/K013 | 復旧担当者・仕事固有の残存物を見分ける | [IA-020105](../../Definitions/IA-020105/ia_definition.md)・[IA-020108](../../Definitions/IA-020108/ia_definition.md) 参照 | [IA-020111](../../Definitions/IA-020111/ia_definition.md) | 不明な所有物を破棄しない。 共用設備や不明な資源は残す。 |

[IA-000036/K016](../../Definitions/IA-000036/ia_definition.md#ia-000036-k016)で区分の意味を識別し、[IA-000037/K018](../../Definitions/IA-000037/ia_definition.md#ia-000037-k018)で操作に必要な区分を参照する。ホスト端末の指定は区分そのものに含めない。

利用範囲の判断：初期登録時の未設定と回復時の旧資格を区別し、日常の管理権限を補わない。直接扱う例は[IA-000092 確認の前提](../../Definitions/IA-000092/ia_definition.md#利用範囲)。

確認に使う項目：[IA-020134/K001](../../Definitions/IA-020134/ia_definition.md#ia-020134-k001) 初期化の確認、[IA-020136/K006](../../Definitions/IA-020136/ia_definition.md#ia-020136-k006) 旧資格の失効、[IA-020136/K007](../../Definitions/IA-020136/ia_definition.md#ia-020136-k007) 本人との結び付け。

| 不足・矛盾・判断 | IA-ID／項目 | LIF-ID・REL-ID・MAP-ID | 反映内容または変更不要の根拠 |
|---|---|---|---|
| 初回設定と回復 | [IA-000037](../../Definitions/IA-000037/ia_definition.md)、[IA-000039](../../Definitions/IA-000039/ia_definition.md)、[IA-000040](../../Definitions/IA-000040/ia_definition.md) | [LIF-020016/K001](../../Definitions/LIF-020016/lif_definition.md#lif-020016-k001)、[LIF-020016/K003](../../Definitions/LIF-020016/lif_definition.md#lif-020016-k003)、[REL-020022](../../Definitions/REL-020022/rel_definition.md) | ホスト・環境・管理者登録の対応と確認時点を保持する。初回設定の有無と、既存管理者の資格・旧資格の失効を別に確認する。 |
| 手動確認と自動処理 | [IA-000036](../../Definitions/IA-000036/ia_definition.md) K003、[IA-000037](../../Definitions/IA-000037/ia_definition.md) K009〜K017 | [REL-020025](../../Definitions/REL-020025/rel_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md) | 検査では未検査範囲、清掃では残存と観測不能を区別する。清掃後はUX-000117/K014で資源ごとに発生元と処置結果を照合する。 |
| 共有環境の利用 | [IA-020160](../../Definitions/IA-020160/ia_definition.md)、[IA-020161](../../Definitions/IA-020161/ia_definition.md)、[IA-020163](../../Definitions/IA-020163/ia_definition.md)、[IA-020164](../../Definitions/IA-020164/ia_definition.md)、[IA-020165](../../Definitions/IA-020165/ia_definition.md) | [LIF-020017](../../Definitions/LIF-020017/lif_definition.md)、[REL-020034](../../Definitions/REL-020034/rel_definition.md)、[REL-020035](../../Definitions/REL-020035/rel_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md) | 初期設定と起動、業務の停止とホストの停止を区別する。待機は試行開始前の予定を数え、個別の業務は見せない。 |

## 未決事項と下流への引き渡し

通常ログインが使えない例で循環を確認。本人の照合手順と資格失効の設計はSPECへ。未確定なら管理者に戻す。

UIは許された範囲で「初回設定と回復」の見分け方を、SPECは「手動確認と自動処理」の判断条件を照合する。品質保証では「画面が使えないことは未設定の証明にならない」を反例とし、検証した対象版と検証手順の版を区別する。

## Checklist

- [x] 同じチャネルを利用する仕事を横断して比較した
- [x] 共通条件・固有差・不足の判断を根拠へ戻せる
- [x] 他経路との照合不能や許可の違いを確認した
- [x] 定義への反映と未決事項を区別した
