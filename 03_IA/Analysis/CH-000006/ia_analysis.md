# CH-000006 システム連携の情報設計分析

> IAは採用済み。UIへ全件移行し、改訂版のSPECへの移行判断は保留。

成果物種別: CH別IA分析

- 分析対象: [CH-000006](../../../02_UX/Definitions/CH-000006/channel_definition.md)
- 入力版・承認範囲・除外: [8acc49e64957・UX承認範囲](../../../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)と[今回の改訂範囲・移行判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。要求指定とUXで選んだ経路を含む。見送り・検討中の経路は除く。[利用段階の逆引き](../../../02_UX/03_Journey_Map.md#利用チャネルの全体像)

> 差し戻し後の経路と役割を含む。表の「UXで採用」は製品の提供方針であり、要求による方式指定とは区別する。

## どの仕事を比較したか

| UC-ID・操作 | UX-ID・段階 | 主体・方式 | 必要な情報・利用条件 | 根拠となる分析 |
|---|---|---|---|---|
| [UC-000049](../UC-000049/ia_analysis.md) 切断した依頼の受付と結果を再照会する | [UX-000115](../UX-000115/ia_analysis.md) [K008](../../../02_UX/Definitions/UX-000115/ux_definition.md#k008) | 外部ツール／方式指定なし | 受付を照合できる場合だけ。再実行権限を含まない。 UXで採用（E・すべて） | [成果の条件](../UC-000049/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000027](../UC-000027/ia_analysis.md) 専用画面なしで同じ文書・記録と公開済み機能を使う | [UX-000107](../UX-000107/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000107/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000107/ux_definition.md#k003)・[K004](../../../02_UX/Definitions/UX-000107/ux_definition.md#k004) | CH-000006/K002：AIツール／MCP | ブランチ・版・差分・ステージ・競合。提供義務（C・すべて） | [成果の条件](../UC-000027/ia_analysis.md)・[引き継ぎ](../UX-000107/ia_analysis.md) |
| [UC-000027](../UC-000027/ia_analysis.md) 公開済みの差分照会・ステージ・解除・取り込み | [UX-000107](../UX-000107/ia_analysis.md) [K002](../../../02_UX/Definitions/UX-000107/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000107/ux_definition.md#k003)・[K004](../../../02_UX/Definitions/UX-000107/ux_definition.md#k004) | CH-000006/K001：許可された既存連携元／HTTP API | ブランチ・版・差分・ステージ・競合。提供義務（D・すべて） | [成果の条件](../UC-000027/ia_analysis.md)・[引き継ぎ](../UX-000107/ia_analysis.md) |
| [UC-000029](../UC-000029/ia_analysis.md) 専用画面なしで同じ文書・記録と公開済み機能を使う | [UX-000107](../UX-000107/ia_analysis.md) [K006](../../../02_UX/Definitions/UX-000107/ux_definition.md#k006) | CH-000006/K002：AIツール／MCP | 共有先と送る版・反映結果。公開済みの操作・許可範囲に限る。提供義務（C・すべて） | [成果の条件](../UC-000029/ia_analysis.md)・[引き継ぎ](../UX-000107/ia_analysis.md) |
| [UC-000029](../UC-000029/ia_analysis.md) 公開済みのコミット・設定済み送信先への通常送信 | [UX-000107](../UX-000107/ia_analysis.md) [K006](../../../02_UX/Definitions/UX-000107/ux_definition.md#k006) | CH-000006/K001：許可された既存連携元／HTTP API | 共有先と送る版・反映結果。公開済みの操作・許可範囲に限る。提供義務（D・すべて） | [成果の条件](../UC-000029/ia_analysis.md)・[引き継ぎ](../UX-000107/ia_analysis.md) |
| [UC-000028](../UC-000028/ia_analysis.md) 会議記録・論点の登録、編集、削除、一覧、取得 | [UX-000111](../UX-000111/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000111/ux_definition.md#k001)・[K005](../../../02_UX/Definitions/UX-000111/ux_definition.md#k005)・[K009](../../../02_UX/Definitions/UX-000111/ux_definition.md#k009)・[K010](../../../02_UX/Definitions/UX-000111/ux_definition.md#k010)・[K011](../../../02_UX/Definitions/UX-000111/ux_definition.md#k011) | CH-000006/K002：AIツール／MCP | 会議記録・論点と操作結果。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000028/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000028](../UC-000028/ia_analysis.md) 会議記録・論点の登録、編集、削除、一覧、取得 | [UX-000111](../UX-000111/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000111/ux_definition.md#k001)・[K005](../../../02_UX/Definitions/UX-000111/ux_definition.md#k005)・[K009](../../../02_UX/Definitions/UX-000111/ux_definition.md#k009)・[K010](../../../02_UX/Definitions/UX-000111/ux_definition.md#k010)・[K011](../../../02_UX/Definitions/UX-000111/ux_definition.md#k011) | CH-000006/K001：外部アプリ／HTTP API | 会議記録・論点と操作結果。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000028/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000035](../UC-000035/ia_analysis.md) 会議記録・論点の登録、編集、一覧、取得 | [UX-000111](../UX-000111/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000111/ux_definition.md#k001)・[K005](../../../02_UX/Definitions/UX-000111/ux_definition.md#k005)・[K009](../../../02_UX/Definitions/UX-000111/ux_definition.md#k009) | CH-000006/K002：AIツール／MCP | 修正前の記録と反映先。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000035/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000035](../UC-000035/ia_analysis.md) 会議記録・論点の登録、編集、一覧、取得 | [UX-000111](../UX-000111/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000111/ux_definition.md#k001)・[K005](../../../02_UX/Definitions/UX-000111/ux_definition.md#k005)・[K009](../../../02_UX/Definitions/UX-000111/ux_definition.md#k009) | CH-000006/K001：外部アプリ／HTTP API | 修正前の記録と反映先。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000035/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000036](../UC-000036/ia_analysis.md) 会議記録の一覧、取得 | [UX-000111](../UX-000111/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000111/ux_definition.md#k007) | CH-000006/K002：AIツール／MCP | 当時の約束・最新の報告・確認有無。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000036/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000036](../UC-000036/ia_analysis.md) 会議記録の一覧、取得 | [UX-000111](../UX-000111/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000111/ux_definition.md#k007) | CH-000006/K001：外部アプリ／HTTP API | 当時の約束・最新の報告・確認有無。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000036/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000038](../UC-000038/ia_analysis.md) 会議記録・論点の削除 | [UX-000111](../UX-000111/ia_analysis.md) [K010](../../../02_UX/Definitions/UX-000111/ux_definition.md#k010) | CH-000006/K002：AIツール／MCP | 明示確認した一件と削除結果。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000038/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000038](../UC-000038/ia_analysis.md) 会議記録・論点の削除 | [UX-000111](../UX-000111/ia_analysis.md) [K010](../../../02_UX/Definitions/UX-000111/ux_definition.md#k010) | CH-000006/K001：外部アプリ／HTTP API | 明示確認した一件と削除結果。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000038/ia_analysis.md)・[引き継ぎ](../UX-000111/ia_analysis.md) |
| [UC-000050](../UC-000050/ia_analysis.md) 許可対象を確認して利用する | [UX-000115](../UX-000115/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000115/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000115/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000115/ux_definition.md#k003) | CH-000006/K002：AIツール／MCP | 外部ログイン後の本人と許可対象。提供義務（A・すべて）、利用者の選択（B・いずれか） | [成果の条件](../UC-000050/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000049](../UC-000049/ia_analysis.md) 共有先で切断した依頼を照会する | [UX-000115](../UX-000115/ia_analysis.md) [K007](../../../02_UX/Definitions/UX-000115/ux_definition.md#k007)・[K008](../../../02_UX/Definitions/UX-000115/ux_definition.md#k008) | CH-000006/K002：AIツール／MCP | 依頼・試行・受領結果。提供義務（C・すべて）、利用者の選択（D・いずれか） | [成果の条件](../UC-000049/ia_analysis.md)・[引き継ぎ](../UX-000115/ia_analysis.md) |
| [UC-000062](../UC-000062/ia_analysis.md) 実行の事実を記録し照会する | [UX-000118](../UX-000118/ia_analysis.md) [K001](../../../02_UX/Definitions/UX-000118/ux_definition.md#k001)・[K002](../../../02_UX/Definitions/UX-000118/ux_definition.md#k002)・[K003](../../../02_UX/Definitions/UX-000118/ux_definition.md#k003) | 記録元のアプリ・ツール／方式指定なし | 別の実行環境やアプリでも同じ意味の実行・記録試行・保存結果。提供義務（A・すべて） | [成果の条件](../UC-000062/ia_analysis.md)・[引き継ぎ](../UX-000118/ia_analysis.md) |
| [UC-000075](../UC-000075/ia_analysis.md) 許可された呼び出し元が依頼された操作の可否を調べる | [UX-000117](../UX-000117/ia_analysis.md) [K016](../../../02_UX/Definitions/UX-000117/ux_definition.md#k016) | 本人から許可されたAI・外部システム／方式指定なし | 本人・呼び出し元・委任範囲・対象操作・時点。UXで採用（F・すべて） | [成果の条件](../UC-000075/ia_analysis.md)・[引き継ぎ](../UX-000117/ia_analysis.md) |

## 何を共通にし、何を分けるか

両方式で対象・版・操作結果を共有する。ツールの委任とアプリの呼出資格は別に確認し、接続し直しても権限は広げない。方式を指定しない実行記録は、どちらの必須件数にも含めない。

| 比較した論点 | 共通に保つ意味 | 固有の差・開示範囲 | 判断理由・反例 |
|---|---|---|---|
| 会議の提供範囲と利用者の選択 | 会議記録と論点の各々で登録・編集・削除・一覧・取得を画面・MCP・HTTP APIのすべてに提供する（2×5×3＝30）。利用時は一つを選べる | 編集は基準版と反映差、削除は対象ごとの明示確認と影響先が要る | MCPの更新応答が途切れた後、応答がないだけで未反映と決めて再登録してしまう |
| 呼出元と本人 | 依頼・操作・対象・結果の対応を本人の許可範囲で追う | 実行記録は別の環境・アプリから読み書きできることが必要。方式の指定はない | 会議で両方式が必要でも、別の仕事の方式や権限を増やさない。 |

## 他の経路に移るとき何を照合するか

| 相手CH-ID・接点 | 同じ対象を特定する情報 | 状態・時点・権限の再確認 | 確認不能時の扱い |
|---|---|---|---|
| [CH-000004](../CH-000004/ia_analysis.md) 画面で照会 | 元の依頼、対象ID・版、反映先 | 現在の権限と変更済みの範囲 | 照合不能なら結果不明を保ち再登録しない |
| [CH-000003](../CH-000003/ia_analysis.md) 対話への回答 | 呼出主体と依頼者、受領先 | 本人に開示できる結果だけ | 届かなければ同じ依頼の受付を確認 |

## 情報設計への反映

### 再探索で照合した場面

根拠：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。行22〜27は既存条件の反証だけで、新しい提供義務・利用範囲ではない。

| 場面 | 主体・操作 | 利用する情報と処置 | 内部照合 | 照合条件・反例 |
|---|---|---|---|---|
| [13](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-13)・UX-000115/K002 | AIツール・再接続先の許可範囲を確認する | [IA-020047](../../Definitions/IA-020047/ia_definition.md) 参照 | [IA-020025](../../Definitions/IA-020025/ia_definition.md)・[IA-020129](../../Definitions/IA-020129/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 許可されない対象の識別情報を返さない。 対象を確認できなければ内容や存在を返さない。画面でも同じ境界。 |
| [19](../../../99_Roadmap/Changes/CHG-000083/channel-review/ux-delta.md#row-19)・UX-000115/K008 | 外部ツール・切断した依頼の受付と結果を再照会する | [IA-020080](../../Definitions/IA-020080/ia_definition.md)・[IA-020083](../../Definitions/IA-020083/ia_definition.md)・[IA-020095](../../Definitions/IA-020095/ia_definition.md) 参照 | [IA-020025](../../Definitions/IA-020025/ia_definition.md)・[IA-020094](../../Definitions/IA-020094/ia_definition.md)・[IA-020130](../../Definitions/IA-020130/ia_definition.md) | 受付を照合できる場合だけ。再実行権限を含まない。 応答がなくても同じ依頼に戻る。取消・再作成しない。 |

[IA-000036/K016](../../Definitions/IA-000036/ia_definition.md#ia-000036-k016)で区分の意味を識別し、[IA-000037/K018](../../Definitions/IA-000037/ia_definition.md#ia-000037-k018)で操作に必要な区分を参照する。UC-000062 は経路のみ指定し、区分は空とする。

利用範囲の判断：操作主体と方式を対で絞る。会議の方式指定を実行記録に転用しない。直接扱う例は[IA-000119 プロジェクトの現在地](../../Definitions/IA-000119/ia_definition.md#利用範囲)。

確認に使う項目：[IA-020062/K010](../../Definitions/IA-020062/ia_definition.md#ia-020062-k010) 対象の変更結果、[IA-020104/K003](../../Definitions/IA-020104/ia_definition.md#ia-020104-k003) 実行記録の保存状態、[IA-020083/K003](../../Definitions/IA-020083/ia_definition.md#ia-020083-k003) 依頼の受付状態。

| 不足・矛盾・判断 | IA-ID／項目 | LIF-ID・REL-ID・MAP-ID | 反映内容または変更不要の根拠 |
|---|---|---|---|
| 会議の提供範囲と利用者の選択 | [IA-000037](../../Definitions/IA-000037/ia_definition.md)、[IA-000039](../../Definitions/IA-000039/ia_definition.md)、[IA-000040](../../Definitions/IA-000040/ia_definition.md)、[IA-000054](../../Definitions/IA-000054/ia_definition.md) | [LIF-020006/K001](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k001)、[REL-020008](../../Definitions/REL-020008/rel_definition.md) | 会議記録と論点の各々で登録・編集・削除・一覧・取得を画面・MCP・HTTP APIのすべてに提供する（2×5×3＝30）。利用時は一つを選べる。削除前に残す仕事を確認する。応答断なら同じ依頼・対象・版・反映先を照合し、不明な間は再処置しない。 |
| 呼出元と本人 | [IA-000036](../../Definitions/IA-000036/ia_definition.md) K003、[IA-000037](../../Definitions/IA-000037/ia_definition.md) K009〜K017 | [LIF-020013/K001](../../Definitions/LIF-020013/lif_definition.md#lif-020013-k001)、[REL-020026](../../Definitions/REL-020026/rel_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md) | 実行記録は別の環境・アプリから読み書きできることが必要。方式の指定はない。UX-000118/K001・K002の連携操作と、K003での保存結果の確認を分ける。保存失敗を未実行としない。 |
| 共有環境の利用 | [IA-020161](../../Definitions/IA-020161/ia_definition.md)、[IA-020137](../../Definitions/IA-020137/ia_definition.md) | [LIF-020017](../../Definitions/LIF-020017/lif_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md) | 実行記録の受領と異なり、本人に代わる可否照会では試行を作らない。方式指定なし。画面と同時に利用不能でも停止と決めない。 |

## 未決事項と下流への引き渡し

画面への切替は一例。画面がなくても、許された連携先から元の依頼・対象・版と反映結果を確認できればよい。照合できない間は再処置しない。30条件とは別に拒否・競合・取消・遅延応答を試す。実行記録の方式と再試行条件はSPECで比較し、必要な提供範囲の変更はUXへ。

UIは許された範囲で「会議の提供範囲と利用者の選択」の見分け方を、SPECは「呼出元と本人」の判断条件を照合する。品質保証では「MCPの更新応答が途切れた後、応答がないだけで未反映と決めて再登録してしまう」を反例とし、検証した対象版と検証手順の版を区別する。

## Checklist

- [x] 同じチャネルを利用する仕事を横断して比較した
- [x] 共通条件・固有差・不足の判断を根拠へ戻せる
- [x] 他経路との照合不能や許可の違いを確認した
- [x] 定義への反映と未決事項を区別した
