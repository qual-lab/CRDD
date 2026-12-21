# CRDDの情報アーキテクチャ

> [改訂版の判断記録](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)：Qual-Labが採用し、UIへ全範囲の移行を承認。今回のSPECへの移行範囲はSPEC検討時に判断する。
> [UX改訂版の引き渡し](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)を受けたIA：分析113件（82 UC・23 UX・8 CH）、情報型577件・状態定義28件・関連性46件・情報マップ4件。情報利用索引では経路全体をCH-IDで、区分を含む場面をCH-ID/K-IDで、区分のない場面を「CH-ID ／」で検索する。

承認者: Qual-Lab

> 旧版の履歴：[利用範囲を含む改訂版 6bc8a8375ca8](../99_Roadmap/Changes/CHG-000083/change.md#usage-review)：Qual-Labが採用し、UI・SPECへの通常移行を承認。情報マップはUIのみに渡す。
工程規則: [23_IA.md](../23_IA.md)

```text
UC定義（UC-*）            UX定義（UX-*）                 CH定義（CH-*）
    ↓ 必要な情報と理由          ↓ 段階間の引き継ぎと復帰      ↓ 経路をまたぐ条件
UC別IA分析       ← 照合 →    UX別IA分析      ← 照合 →    CH別IA分析
    ↓ 複数の体験で共有する情報をまとめ、区別が必要なものを分ける
情報モデル（IA-*） ⇄ 情報のライフサイクル（LIF-*）／利用時の関連性（REL-*）
    ↓ 構造と利用目的を重ねて確認
情報マップ（MAP-*、移行を承認した範囲）
    └─→ UI分析の入力           比較・移動・復帰に必要な情報を見直す

承認した範囲のUC定義・IA定義
    └─→ UI / SPEC             操作と表現、振る舞いの共通条件を渡す

IA定義の作成と並行 → Quality Analysis / IA  情報の見分け方や見つけ方の検証につなぐ
```

---

## 成果物一覧

| 成果物 | 説明 |
|---|---|
| [UC別IA分析](Analysis/) | 成果を得るために、何をどう見分ける必要があるか |
| [UX別IA分析](Analysis/) | 各段階でどの情報を使い、途中からの開始や中断後も同じ仕事を続けられるか |
| [CH別IA分析](#利用経路からの分析) | 同じ経路で何を共有し、別の経路に移るときに何を確かめ直すか |
| [情報モデル](02_Information_Model.md) | 何を区別し、どう結び、誰が記録・閲覧・判断できるか |
| [情報のライフサイクル](03_Information_Lifecycle.md) | いつ何が変わり、以前の情報をどこまで使えるか |
| [利用時の関連性](04_Information_Relationships.md) | 何を併せて知れば、探す手間が減り次の判断がしやすくなるか |
| [情報マップ](05_Information_Map.md) | 製品全体と一連の体験を通して、必要な情報が結び付くか |
| [IA台帳](#ia台帳) | 情報のまとまりと関連する分析を探す |

---

[情報利用索引](#情報利用索引)ではチャネル別に、UC・組・段階・主体・方式と操作を選ぶ。状態軸は対象項目から参照する。関連性の開示条件はリンク先で照合する。索引は個別定義から再生成し、直接編集しない。未決の経路は末尾に分離した。

## IA台帳

現行655件は採用済み。移行先欄のUIは現行全件、SPECは旧版（6bc8a8375ca8）で承認した634件の履歴だけを示す。現行版をSPECの正式入力に含めない。以下は基準版 a54b7d547 での新設4件（IA-000145〜148）と改訂39件の記録。

- IA：[IA-000005](#ia-000005)、[IA-000036](#ia-000036)、[IA-000037](#ia-000037)、[IA-000038](#ia-000038)、[IA-000039](#ia-000039)、[IA-000040](#ia-000040)、[IA-000046](#ia-000046)、[IA-000047](#ia-000047)、[IA-000050](#ia-000050)、[IA-000051](#ia-000051)、[IA-000054](#ia-000054)、[IA-000059](#ia-000059)、[IA-000061](#ia-000061)、[IA-000063](#ia-000063)、[IA-000068](#ia-000068)、[IA-010126](#ia-010126)、[IA-010127](#ia-010127)
- LIF：[LIF-000002](#lif-000002)、[LIF-000009](#lif-000009)、[LIF-000010](#lif-000010)、[LIF-020006](#lif-020006)、[LIF-020007](#lif-020007)、[LIF-020009](#lif-020009)、[LIF-020011](#lif-020011)、[LIF-020013](#lif-020013)、[LIF-020016](#lif-020016)
- REL：[REL-010001](#rel-010001)、[REL-020005](#rel-020005)、[REL-020008](#rel-020008)、[REL-020012](#rel-020012)、[REL-020015](#rel-020015)、[REL-020022](#rel-020022)、[REL-020025](#rel-020025)、[REL-020026](#rel-020026)、[REL-020031](#rel-020031)、[REL-020033](#rel-020033)
- MAP：[MAP-000002](#map-000002)、[MAP-000003](#map-000003)、[MAP-000004](#map-000004)

採否は各定義に対する判断。次工程の正式入力は、採用後に移行を承認した版・範囲だけとする。[旧定義・検討時の番号から探す](../99_Roadmap/Changes/CHG-000083/ia-cutover.md)。


### 成果物モデル

| ID | 名称 | 採否 | 移行先（承認済み） |
|---|---|---|---|
| <a id="ia-000001"></a>[IA-000001](Definitions/IA-000001/ia_definition.md) | 成果物 | 採用 | UI、SPEC |
| <a id="ia-000002"></a>[IA-000002](Definitions/IA-000002/ia_definition.md) | 成果物の版 | 採用 | UI、SPEC |
| <a id="ia-000003"></a>[IA-000003](Definitions/IA-000003/ia_definition.md) | 実装と設定を再現するための情報 | 採用 | UI、SPEC |
| <a id="ia-000004"></a>[IA-000004](Definitions/IA-000004/ia_definition.md) | 安定コンテキストID | 採用 | UI、SPEC |
| <a id="ia-000005"></a>[IA-000005](Definitions/IA-000005/ia_definition.md) | 工程固有の識別子 | 採用 | UI、SPEC |
| <a id="ia-000006"></a>[IA-000006](Definitions/IA-000006/ia_definition.md) | ローカルキー（ローカルID） | 採用 | UI、SPEC |
| <a id="ia-000007"></a>[IA-000007](Definitions/IA-000007/ia_definition.md) | 成果物への参照 | 採用 | UI、SPEC |
| <a id="ia-000008"></a>[IA-000008](Definitions/IA-000008/ia_definition.md) | 参照する成果物と箇所 | 採用 | UI、SPEC |
| <a id="ia-000009"></a>[IA-000009](Definitions/IA-000009/ia_definition.md) | どの改訂版を参照するか | 採用 | UI、SPEC |
| <a id="ia-000010"></a>[IA-000010](Definitions/IA-000010/ia_definition.md) | 用語 | 採用 | UI、SPEC |
| <a id="ia-000011"></a>[IA-000011](Definitions/IA-000011/ia_definition.md) | 案内と参照先 | 採用 | UI、SPEC |
| <a id="ia-000012"></a>[IA-000012](Definitions/IA-000012/ia_definition.md) | 工程の成果物一覧 | 採用 | UI、SPEC |
| <a id="ia-000013"></a>[IA-000013](Definitions/IA-000013/ia_definition.md) | 成果物の案内 | 採用 | UI、SPEC |
| <a id="ia-000014"></a>[IA-000014](Definitions/IA-000014/ia_definition.md) | 次の工程への引き渡し記録 | 採用 | UI、SPEC |
| <a id="ia-000015"></a>[IA-000015](Definitions/IA-000015/ia_definition.md) | 他工程への引き渡し条件 | 採用 | UI、SPEC |
| <a id="ia-000016"></a>[IA-000016](Definitions/IA-000016/ia_definition.md) | 探索記録 | 採用 | UI、SPEC |
| <a id="ia-000017"></a>[IA-000017](Definitions/IA-000017/ia_definition.md) | 問題認識の確認 | 採用 | UI、SPEC |
| <a id="ia-000018"></a>[IA-000018](Definitions/IA-000018/ia_definition.md) | 解決方針の候補 | 採用 | UI、SPEC |
| <a id="ia-000019"></a>[IA-000019](Definitions/IA-000019/ia_definition.md) | ドメイン理解 | 採用 | UI、SPEC |
| <a id="ia-000020"></a>[IA-000020](Definitions/IA-000020/ia_definition.md) | 現在の活動 | 採用 | UI、SPEC |
| <a id="ia-000021"></a>[IA-000021](Definitions/IA-000021/ia_definition.md) | 業務理解の根拠 | 採用 | UI、SPEC |
| <a id="ia-000022"></a>[IA-000022](Definitions/IA-000022/ia_definition.md) | 立場と業務ロールの対応 | 採用 | UI、SPEC |
| <a id="ia-000023"></a>[IA-000023](Definitions/IA-000023/ia_definition.md) | 業務上の受け渡し | 採用 | UI、SPEC |
| <a id="ia-000024"></a>[IA-000024](Definitions/IA-000024/ia_definition.md) | 立場・職種 | 採用 | UI、SPEC |
| <a id="ia-000025"></a>[IA-000025](Definitions/IA-000025/ia_definition.md) | 業務ロール | 採用 | UI、SPEC |
| <a id="ia-000026"></a>[IA-000026](Definitions/IA-000026/ia_definition.md) | 業務概念 | 採用 | UI、SPEC |
| <a id="ia-000027"></a>[IA-000027](Definitions/IA-000027/ia_definition.md) | 業務概念の結び付き | 採用 | UI、SPEC |
| <a id="ia-000028"></a>[IA-000028](Definitions/IA-000028/ia_definition.md) | 要求 | 採用 | UI、SPEC |
| <a id="ia-000029"></a>[IA-000029](Definitions/IA-000029/ia_definition.md) | 要求条件 | 採用 | UI、SPEC |
| <a id="ia-000030"></a>[IA-000030](Definitions/IA-000030/ia_definition.md) | 探索台帳 | 採用 | UI、SPEC |
| <a id="ia-000031"></a>[IA-000031](Definitions/IA-000031/ia_definition.md) | 要求台帳 | 採用 | UI、SPEC |
| <a id="ia-000032"></a>[IA-000032](Definitions/IA-000032/ia_definition.md) | 将来検討する候補 | 採用 | UI、SPEC |
| <a id="ia-000033"></a>[IA-000033](Definitions/IA-000033/ia_definition.md) | 目指す利用体験 | 採用 | UI、SPEC |
| <a id="ia-000034"></a>[IA-000034](Definitions/IA-000034/ia_definition.md) | 利用者像 | 採用 | UI、SPEC |
| <a id="ia-000035"></a>[IA-000035](Definitions/IA-000035/ia_definition.md) | 利用場面 | 採用 | UI、SPEC |
| <a id="ia-000036"></a>[IA-000036](Definitions/IA-000036/ia_definition.md) | 利用チャネル | 採用 | UI、SPEC |
| <a id="ia-000037"></a>[IA-000037](Definitions/IA-000037/ia_definition.md) | 利用手段の必要性 | 採用 | UI、SPEC |
| <a id="ia-000038"></a>[IA-000038](Definitions/IA-000038/ia_definition.md) | 接点 | 採用 | UI、SPEC |
| <a id="ia-000039"></a>[IA-000039](Definitions/IA-000039/ia_definition.md) | 接点での行為 | 採用 | UI、SPEC |
| <a id="ia-000040"></a>[IA-000040](Definitions/IA-000040/ia_definition.md) | 接点間の引き継ぎと結果確認 | 採用 | UI、SPEC |
| <a id="ia-000041"></a>[IA-000041](Definitions/IA-000041/ia_definition.md) | UX分析 | 採用 | UI、SPEC |
| <a id="ia-000042"></a>[IA-000042](Definitions/IA-000042/ia_definition.md) | 体験候補 | 採用 | UI、SPEC |
| <a id="ia-000043"></a>[IA-000043](Definitions/IA-000043/ia_definition.md) | 要求条件と利用者が得る成果の対応 | 採用 | UI、SPEC |
| <a id="ia-000044"></a>[IA-000044](Definitions/IA-000044/ia_definition.md) | 場面ごとの分析 | 採用 | UI、SPEC |
| <a id="ia-000045"></a>[IA-000045](Definitions/IA-000045/ia_definition.md) | 要求で後の工程に委ねた問いの検討 | 採用 | UI、SPEC |
| <a id="ia-000046"></a>[IA-000046](Definitions/IA-000046/ia_definition.md) | 未解決事項 | 採用 | UI、SPEC |
| <a id="ia-000047"></a>[IA-000047](Definitions/IA-000047/ia_definition.md) | UC定義 | 採用 | UI、SPEC |
| <a id="ia-000048"></a>[IA-000048](Definitions/IA-000048/ia_definition.md) | 体験の分岐 | 採用 | UI、SPEC |
| <a id="ia-000049"></a>[IA-000049](Definitions/IA-000049/ia_definition.md) | 失敗からの回復 | 採用 | UI、SPEC |
| <a id="ia-000050"></a>[IA-000050](Definitions/IA-000050/ia_definition.md) | UC・UX・CHの台帳 | 採用 | UI、SPEC |
| <a id="ia-000051"></a>[IA-000051](Definitions/IA-000051/ia_definition.md) | 体験マップ | 採用 | UI、SPEC |
| <a id="ia-000052"></a>[IA-000052](Definitions/IA-000052/ia_definition.md) | 利用の流れ | 採用 | UI、SPEC |
| <a id="ia-000053"></a>[IA-000053](Definitions/IA-000053/ia_definition.md) | 利用場面と開始段階の対応 | 採用 | UI、SPEC |
| <a id="ia-000054"></a>[IA-000054](Definitions/IA-000054/ia_definition.md) | 利用の流れを構成する一段階 | 採用 | UI、SPEC |
| <a id="ia-000055"></a>[IA-000055](Definitions/IA-000055/ia_definition.md) | 段階からの分岐と接続 | 採用 | UI、SPEC |
| <a id="ia-000056"></a>[IA-000056](Definitions/IA-000056/ia_definition.md) | 体験品質 | 採用 | UI、SPEC |
| <a id="ia-000057"></a>[IA-000057](Definitions/IA-000057/ia_definition.md) | 品質の優先判断 | 採用 | UI、SPEC |
| <a id="ia-000058"></a>[IA-000058](Definitions/IA-000058/ia_definition.md) | 提供する支援 | 採用 | UI、SPEC |
| <a id="ia-000059"></a>[IA-000059](Definitions/IA-000059/ia_definition.md) | UC別IA分析 | 採用 | UI、SPEC |
| <a id="ia-000060"></a>[IA-000060](Definitions/IA-000060/ia_definition.md) | 成果に必要な情報 | 採用 | UI、SPEC |
| <a id="ia-000061"></a>[IA-000061](Definitions/IA-000061/ia_definition.md) | 分析から設計への反映 | 採用 | UI、SPEC |
| <a id="ia-000062"></a>[IA-000062](Definitions/IA-000062/ia_definition.md) | 情報項目の指定 | 採用 | UI、SPEC |
| <a id="ia-000063"></a>[IA-000063](Definitions/IA-000063/ia_definition.md) | UX別IA分析 | 採用 | UI、SPEC |
| <a id="ia-000064"></a>[IA-000064](Definitions/IA-000064/ia_definition.md) | 各段階で使う情報 | 採用 | UI、SPEC |
| <a id="ia-000065"></a>[IA-000065](Definitions/IA-000065/ia_definition.md) | 利用場面ごとに開始時に確かめる情報 | 採用 | UI、SPEC |
| <a id="ia-000066"></a>[IA-000066](Definitions/IA-000066/ia_definition.md) | 段階間の引き継ぎ | 採用 | UI、SPEC |
| <a id="ia-000067"></a>[IA-000067](Definitions/IA-000067/ia_definition.md) | 分岐・復帰時の情報 | 採用 | UI、SPEC |
| <a id="ia-000145"></a>[IA-000145](Definitions/IA-000145/ia_definition.md) | CH別IA分析 | 採用 | UI、SPEC |
| <a id="ia-000146"></a>[IA-000146](Definitions/IA-000146/ia_definition.md) | 利用経路ごとに比較する仕事 | 採用 | UI、SPEC |
| <a id="ia-000147"></a>[IA-000147](Definitions/IA-000147/ia_definition.md) | 経路で共通にする情報と相違点 | 採用 | UI、SPEC |
| <a id="ia-000148"></a>[IA-000148](Definitions/IA-000148/ia_definition.md) | 経路の切替時に照合する情報 | 採用 | UI、SPEC |
| <a id="ia-000068"></a>[IA-000068](Definitions/IA-000068/ia_definition.md) | 情報型の定義 | 採用 | UI、SPEC |
| <a id="ia-000069"></a>[IA-000069](Definitions/IA-000069/ia_definition.md) | 情報型の構成項目 | 採用 | UI、SPEC |
| <a id="ia-000070"></a>[IA-000070](Definitions/IA-000070/ia_definition.md) | 状態の指定 | 採用 | UI、SPEC |
| <a id="ia-000071"></a>[IA-000071](Definitions/IA-000071/ia_definition.md) | 情報型の制約 | 採用 | UI、SPEC |
| <a id="ia-000072"></a>[IA-000072](Definitions/IA-000072/ia_definition.md) | 情報同士の関係 | 採用 | UI、SPEC |
| <a id="ia-000073"></a>[IA-000073](Definitions/IA-000073/ia_definition.md) | 利用時に必要な情報の関連性 | 採用 | UI、SPEC |
| <a id="ia-000074"></a>[IA-000074](Definitions/IA-000074/ia_definition.md) | 情報マップ | 採用 | UI、SPEC |
| <a id="ia-000075"></a>[IA-000075](Definitions/IA-000075/ia_definition.md) | 状態定義 | 採用 | UI、SPEC |
| <a id="ia-000076"></a>[IA-000076](Definitions/IA-000076/ia_definition.md) | 状態の意味 | 採用 | UI、SPEC |
| <a id="ia-000077"></a>[IA-000077](Definitions/IA-000077/ia_definition.md) | 状態の遷移 | 採用 | UI、SPEC |
| <a id="ia-000078"></a>[IA-000078](Definitions/IA-000078/ia_definition.md) | IA台帳 | 採用 | UI、SPEC |
| <a id="ia-000079"></a>[IA-000079](Definitions/IA-000079/ia_definition.md) | 個別定義の台帳項目 | 採用 | UI、SPEC |
| <a id="ia-000080"></a>[IA-000080](Definitions/IA-000080/ia_definition.md) | 操作と表現の定義 | 採用 | UI、SPEC |
| <a id="ia-000081"></a>[IA-000081](Definitions/IA-000081/ia_definition.md) | 接点別の表現 | 採用 | UI、SPEC |
| <a id="ia-000082"></a>[IA-000082](Definitions/IA-000082/ia_definition.md) | 見本の比較 | 採用 | UI、SPEC |
| <a id="ia-000083"></a>[IA-000083](Definitions/IA-000083/ia_definition.md) | 操作と結果の伝達 | 採用 | UI、SPEC |
| <a id="ia-000084"></a>[IA-000084](Definitions/IA-000084/ia_definition.md) | 操作と振る舞いの対応 | 採用 | UI、SPEC |
| <a id="ia-000085"></a>[IA-000085](Definitions/IA-000085/ia_definition.md) | 振る舞いの定義 | 採用 | UI、SPEC |
| <a id="ia-000086"></a>[IA-000086](Definitions/IA-000086/ia_definition.md) | 個別の振る舞い | 採用 | UI、SPEC |
| <a id="ia-000087"></a>[IA-000087](Definitions/IA-000087/ia_definition.md) | 基本設計 | 採用 | UI、SPEC |
| <a id="ia-000088"></a>[IA-000088](Definitions/IA-000088/ia_definition.md) | 検証した実装と設定 | 採用 | UI、SPEC |
| <a id="ia-000089"></a>[IA-000089](Definitions/IA-000089/ia_definition.md) | 確認結果 | 採用 | UI、SPEC |
| <a id="ia-000090"></a>[IA-000090](Definitions/IA-000090/ia_definition.md) | 是正方針の調整 | 採用 | UI、SPEC |
| <a id="ia-000091"></a>[IA-000091](Definitions/IA-000091/ia_definition.md) | 観点別の評価 | 採用 | UI、SPEC |
| <a id="ia-000092"></a>[IA-000092](Definitions/IA-000092/ia_definition.md) | 確認の前提 | 採用 | UI、SPEC |
| <a id="ia-000093"></a>[IA-000093](Definitions/IA-000093/ia_definition.md) | 確認結果の判定 | 採用 | UI、SPEC |
| <a id="ia-000094"></a>[IA-000094](Definitions/IA-000094/ia_definition.md) | 指摘と再確認 | 採用 | UI、SPEC |
| <a id="ia-000095"></a>[IA-000095](Definitions/IA-000095/ia_definition.md) | 準拠表明 | 採用 | UI、SPEC |
| <a id="ia-000096"></a>[IA-000096](Definitions/IA-000096/ia_definition.md) | 品質保証の定義 | 採用 | UI、SPEC |
| <a id="ia-000097"></a>[IA-000097](Definitions/IA-000097/ia_definition.md) | 検証義務 | 採用 | UI、SPEC |
| <a id="ia-000098"></a>[IA-000098](Definitions/IA-000098/ia_definition.md) | 検証の設計 | 採用 | UI、SPEC |
| <a id="ia-000099"></a>[IA-000099](Definitions/IA-000099/ia_definition.md) | 検証項目 | 採用 | UI、SPEC |
| <a id="ia-000100"></a>[IA-000100](Definitions/IA-000100/ia_definition.md) | 義務別の評価計画 | 採用 | UI、SPEC |
| <a id="ia-000101"></a>[IA-000101](Definitions/IA-000101/ia_definition.md) | 検証手順 | 採用 | UI、SPEC |
| <a id="ia-000102"></a>[IA-000102](Definitions/IA-000102/ia_definition.md) | 検証結果 | 採用 | UI、SPEC |
| <a id="ia-000103"></a>[IA-000103](Definitions/IA-000103/ia_definition.md) | 検証項目の観測 | 採用 | UI、SPEC |
| <a id="ia-000104"></a>[IA-000104](Definitions/IA-000104/ia_definition.md) | 検証の評価 | 採用 | UI、SPEC |
| <a id="ia-000105"></a>[IA-000105](Definitions/IA-000105/ia_definition.md) | 検証項目の判定 | 採用 | UI、SPEC |
| <a id="ia-000106"></a>[IA-000106](Definitions/IA-000106/ia_definition.md) | 検証義務の評価 | 採用 | UI、SPEC |
| <a id="ia-000107"></a>[IA-000107](Definitions/IA-000107/ia_definition.md) | 現在の品質状態 | 採用 | UI、SPEC |
| <a id="ia-000108"></a>[IA-000108](Definitions/IA-000108/ia_definition.md) | 品質の評価 | 採用 | UI、SPEC |
| <a id="ia-000109"></a>[IA-000109](Definitions/IA-000109/ia_definition.md) | 根拠の有効性 | 採用 | UI、SPEC |
| <a id="ia-000110"></a>[IA-000110](Definitions/IA-000110/ia_definition.md) | 検証義務ごとの進み具合 | 採用 | UI、SPEC |
| <a id="ia-000111"></a>[IA-000111](Definitions/IA-000111/ia_definition.md) | 品質指標の算出根拠 | 採用 | UI、SPEC |
| <a id="ia-000112"></a>[IA-000112](Definitions/IA-000112/ia_definition.md) | 検証で確認した範囲 | 採用 | UI、SPEC |
| <a id="ia-000113"></a>[IA-000113](Definitions/IA-000113/ia_definition.md) | ロードマップ | 採用 | UI、SPEC |
| <a id="ia-000114"></a>[IA-000114](Definitions/IA-000114/ia_definition.md) | ロードマップ上の目標 | 採用 | UI、SPEC |
| <a id="ia-000115"></a>[IA-000115](Definitions/IA-000115/ia_definition.md) | 計画 | 採用 | UI、SPEC |
| <a id="ia-000116"></a>[IA-000116](Definitions/IA-000116/ia_definition.md) | 計画の構成 | 採用 | UI、SPEC |
| <a id="ia-000117"></a>[IA-000117](Definitions/IA-000117/ia_definition.md) | 目標達成の見通し | 採用 | UI、SPEC |
| <a id="ia-000118"></a>[IA-000118](Definitions/IA-000118/ia_definition.md) | 計画上の作業項目 | 採用 | UI、SPEC |
| <a id="ia-000119"></a>[IA-000119](Definitions/IA-000119/ia_definition.md) | プロジェクトの現在地 | 採用 | UI、SPEC |
| <a id="ia-000120"></a>[IA-000120](Definitions/IA-000120/ia_definition.md) | 案件の現況 | 採用 | UI、SPEC |
| <a id="ia-000121"></a>[IA-000121](Definitions/IA-000121/ia_definition.md) | 次の判断材料 | 採用 | UI、SPEC |
| <a id="ia-000122"></a>[IA-000122](Definitions/IA-000122/ia_definition.md) | 案件間の比較 | 採用 | UI、SPEC |
| <a id="ia-000123"></a>[IA-000123](Definitions/IA-000123/ia_definition.md) | 比較対象の案件 | 採用 | UI、SPEC |
| <a id="ia-000124"></a>[IA-000124](Definitions/IA-000124/ia_definition.md) | 作業手順 | 採用 | UI、SPEC |
| <a id="ia-000125"></a>[IA-000125](Definitions/IA-000125/ia_definition.md) | 手順の一段階 | 採用 | UI、SPEC |
| <a id="ia-000126"></a>[IA-000126](Definitions/IA-000126/ia_definition.md) | 再利用する手法 | 採用 | UI、SPEC |
| <a id="ia-000127"></a>[IA-000127](Definitions/IA-000127/ia_definition.md) | 完了報告 | 採用 | UI、SPEC |
| <a id="ia-000128"></a>[IA-000128](Definitions/IA-000128/ia_definition.md) | 依頼した範囲と実際の結果の照合 | 採用 | UI、SPEC |
| <a id="ia-000129"></a>[IA-000129](Definitions/IA-000129/ia_definition.md) | 完了時に残った課題 | 採用 | UI、SPEC |
| <a id="ia-000130"></a>[IA-000130](Definitions/IA-000130/ia_definition.md) | 完了条件ごとの達成状況 | 採用 | UI、SPEC |
| <a id="ia-000131"></a>[IA-000131](Definitions/IA-000131/ia_definition.md) | 変更 | 採用 | UI、SPEC |
| <a id="ia-000132"></a>[IA-000132](Definitions/IA-000132/ia_definition.md) | 変更経路の選択と実績 | 採用 | UI、SPEC |
| <a id="ia-000133"></a>[IA-000133](Definitions/IA-000133/ia_definition.md) | 変更対象 | 採用 | UI、SPEC |
| <a id="ia-000134"></a>[IA-000134](Definitions/IA-000134/ia_definition.md) | 変更の反映先 | 採用 | UI、SPEC |
| <a id="ia-000135"></a>[IA-000135](Definitions/IA-000135/ia_definition.md) | 影響分析 | 採用 | UI、SPEC |
| <a id="ia-000136"></a>[IA-000136](Definitions/IA-000136/ia_definition.md) | 依存先と利用側への影響 | 採用 | UI、SPEC |
| <a id="ia-000137"></a>[IA-000137](Definitions/IA-000137/ia_definition.md) | 変更対象ごとの調査 | 採用 | UI、SPEC |
| <a id="ia-000138"></a>[IA-000138](Definitions/IA-000138/ia_definition.md) | 発信内容 | 採用 | UI、SPEC |
| <a id="ia-000139"></a>[IA-000139](Definitions/IA-000139/ia_definition.md) | 発信前の探索判断 | 採用 | UI、SPEC |
| <a id="ia-000140"></a>[IA-000140](Definitions/IA-000140/ia_definition.md) | 発信する主張とその根拠 | 採用 | UI、SPEC |
| <a id="ia-000141"></a>[IA-000141](Definitions/IA-000141/ia_definition.md) | 行動を促す場合の案内 | 採用 | UI、SPEC |
| <a id="ia-000142"></a>[IA-000142](Definitions/IA-000142/ia_definition.md) | 媒体ごとの公開 | 採用 | UI、SPEC |
| <a id="ia-000143"></a>[IA-000143](Definitions/IA-000143/ia_definition.md) | 媒体ごとの主張と掲載内容の対応 | 採用 | UI、SPEC |
| <a id="ia-000144"></a>[IA-000144](Definitions/IA-000144/ia_definition.md) | 利用条件の案内 | 採用 | UI、SPEC |

### 規則モデル

| ID | 名称 | 採否 | 移行先（承認済み） |
|---|---|---|---|
| <a id="ia-010001"></a>[IA-010001](Definitions/IA-010001/ia_definition.md) | 基本理念 | 採用 | UI、SPEC |
| <a id="ia-010002"></a>[IA-010002](Definitions/IA-010002/ia_definition.md) | 人間とAIの関係 | 採用 | UI、SPEC |
| <a id="ia-010003"></a>[IA-010003](Definitions/IA-010003/ia_definition.md) | 決定権限 | 採用 | UI、SPEC |
| <a id="ia-010004"></a>[IA-010004](Definitions/IA-010004/ia_definition.md) | 信頼と検証 | 採用 | UI、SPEC |
| <a id="ia-010005"></a>[IA-010005](Definitions/IA-010005/ia_definition.md) | 行動原則 | 採用 | UI、SPEC |
| <a id="ia-010006"></a>[IA-010006](Definitions/IA-010006/ia_definition.md) | 委任の基準 | 採用 | UI、SPEC |
| <a id="ia-010007"></a>[IA-010007](Definitions/IA-010007/ia_definition.md) | 再委任の基準 | 採用 | UI、SPEC |
| <a id="ia-010008"></a>[IA-010008](Definitions/IA-010008/ia_definition.md) | 作業継続の基準 | 採用 | UI、SPEC |
| <a id="ia-010009"></a>[IA-010009](Definitions/IA-010009/ia_definition.md) | 自己点検と報告の基準 | 採用 | UI、SPEC |
| <a id="ia-010010"></a>[IA-010010](Definitions/IA-010010/ia_definition.md) | 中断後の確認基準 | 採用 | UI、SPEC |
| <a id="ia-010011"></a>[IA-010011](Definitions/IA-010011/ia_definition.md) | 引き継ぎの基準 | 採用 | UI、SPEC |
| <a id="ia-010012"></a>[IA-010012](Definitions/IA-010012/ia_definition.md) | 提案前の調査範囲 | 採用 | UI、SPEC |
| <a id="ia-010013"></a>[IA-010013](Definitions/IA-010013/ia_definition.md) | 代替案の比較基準 | 採用 | UI、SPEC |
| <a id="ia-010014"></a>[IA-010014](Definitions/IA-010014/ia_definition.md) | 提案の再検討基準 | 採用 | UI、SPEC |
| <a id="ia-010015"></a>[IA-010015](Definitions/IA-010015/ia_definition.md) | 自律性の変更基準 | 採用 | UI、SPEC |
| <a id="ia-010016"></a>[IA-010016](Definitions/IA-010016/ia_definition.md) | 規則の運用原則 | 採用 | UI、SPEC |
| <a id="ia-010017"></a>[IA-010017](Definitions/IA-010017/ia_definition.md) | 規範の効力 | 採用 | UI、SPEC |
| <a id="ia-010018"></a>[IA-010018](Definitions/IA-010018/ia_definition.md) | 例外を認める基準 | 採用 | UI、SPEC |
| <a id="ia-010019"></a>[IA-010019](Definitions/IA-010019/ia_definition.md) | 適用の判定基準 | 採用 | UI、SPEC |
| <a id="ia-010020"></a>[IA-010020](Definitions/IA-010020/ia_definition.md) | 規則の併用と競合 | 採用 | UI、SPEC |
| <a id="ia-010021"></a>[IA-010021](Definitions/IA-010021/ia_definition.md) | 成果物の構成と記述 | 採用 | UI、SPEC |
| <a id="ia-010022"></a>[IA-010022](Definitions/IA-010022/ia_definition.md) | 用語と出所の記載基準 | 採用 | UI、SPEC |
| <a id="ia-010023"></a>[IA-010023](Definitions/IA-010023/ia_definition.md) | 判断の管理場所 | 採用 | UI、SPEC |
| <a id="ia-010024"></a>[IA-010024](Definitions/IA-010024/ia_definition.md) | 成果物の構成基準 | 採用 | UI、SPEC |
| <a id="ia-010025"></a>[IA-010025](Definitions/IA-010025/ia_definition.md) | 記述の評価基準 | 採用 | UI、SPEC |
| <a id="ia-010026"></a>[IA-010026](Definitions/IA-010026/ia_definition.md) | ひな型の整合基準 | 採用 | UI、SPEC |
| <a id="ia-010027"></a>[IA-010027](Definitions/IA-010027/ia_definition.md) | 成果物の識別と履歴 | 採用 | UI、SPEC |
| <a id="ia-010028"></a>[IA-010028](Definitions/IA-010028/ia_definition.md) | 識別体系の基準 | 採用 | UI、SPEC |
| <a id="ia-010029"></a>[IA-010029](Definitions/IA-010029/ia_definition.md) | 識別体系の変更基準 | 採用 | UI、SPEC |
| <a id="ia-010030"></a>[IA-010030](Definitions/IA-010030/ia_definition.md) | 採否の管理基準 | 採用 | UI、SPEC |
| <a id="ia-010031"></a>[IA-010031](Definitions/IA-010031/ia_definition.md) | 改定中の参照基準 | 採用 | UI、SPEC |
| <a id="ia-010032"></a>[IA-010032](Definitions/IA-010032/ia_definition.md) | 判断の継承 | 採用 | UI、SPEC |
| <a id="ia-010033"></a>[IA-010033](Definitions/IA-010033/ia_definition.md) | 規則と個別判断の区別 | 採用 | UI、SPEC |
| <a id="ia-010034"></a>[IA-010034](Definitions/IA-010034/ia_definition.md) | 判断の記録基準 | 採用 | UI、SPEC |
| <a id="ia-010035"></a>[IA-010035](Definitions/IA-010035/ia_definition.md) | 判断の再利用条件 | 採用 | UI、SPEC |
| <a id="ia-010036"></a>[IA-010036](Definitions/IA-010036/ia_definition.md) | 判断の参照先 | 採用 | UI、SPEC |
| <a id="ia-010037"></a>[IA-010037](Definitions/IA-010037/ia_definition.md) | 依存関係の管理 | 採用 | UI、SPEC |
| <a id="ia-010038"></a>[IA-010038](Definitions/IA-010038/ia_definition.md) | 個別に管理する依存関係の選び方 | 採用 | UI、SPEC |
| <a id="ia-010039"></a>[IA-010039](Definitions/IA-010039/ia_definition.md) | 依存先の版の選択 | 採用 | UI、SPEC |
| <a id="ia-010040"></a>[IA-010040](Definitions/IA-010040/ia_definition.md) | 依存先の更新基準 | 採用 | UI、SPEC |
| <a id="ia-010041"></a>[IA-010041](Definitions/IA-010041/ia_definition.md) | 適用状況の追跡基準 | 採用 | UI、SPEC |
| <a id="ia-010042"></a>[IA-010042](Definitions/IA-010042/ia_definition.md) | 情報の取得と利用 | 採用 | UI、SPEC |
| <a id="ia-010043"></a>[IA-010043](Definitions/IA-010043/ia_definition.md) | 取得範囲の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010044"></a>[IA-010044](Definitions/IA-010044/ia_definition.md) | 情報源の評価基準 | 採用 | UI、SPEC |
| <a id="ia-010045"></a>[IA-010045](Definitions/IA-010045/ia_definition.md) | 同意の要否 | 採用 | UI、SPEC |
| <a id="ia-010046"></a>[IA-010046](Definitions/IA-010046/ia_definition.md) | 本人の選択の保障 | 採用 | UI、SPEC |
| <a id="ia-010047"></a>[IA-010047](Definitions/IA-010047/ia_definition.md) | 情報の保護 | 採用 | UI、SPEC |
| <a id="ia-010048"></a>[IA-010048](Definitions/IA-010048/ia_definition.md) | 保護区分ごとの条件 | 採用 | UI、SPEC |
| <a id="ia-010049"></a>[IA-010049](Definitions/IA-010049/ia_definition.md) | アクセスの判定基準 | 採用 | UI、SPEC |
| <a id="ia-010050"></a>[IA-010050](Definitions/IA-010050/ia_definition.md) | 保持と削除の基準 | 採用 | UI、SPEC |
| <a id="ia-010051"></a>[IA-010051](Definitions/IA-010051/ia_definition.md) | 事故への対応基準 | 採用 | UI、SPEC |
| <a id="ia-010052"></a>[IA-010052](Definitions/IA-010052/ia_definition.md) | 外部への送信 | 採用 | UI、SPEC |
| <a id="ia-010053"></a>[IA-010053](Definitions/IA-010053/ia_definition.md) | 送信範囲の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010054"></a>[IA-010054](Definitions/IA-010054/ia_definition.md) | 送信許可の判定 | 採用 | UI、SPEC |
| <a id="ia-010055"></a>[IA-010055](Definitions/IA-010055/ia_definition.md) | 送信許可の再確認 | 採用 | UI、SPEC |
| <a id="ia-010056"></a>[IA-010056](Definitions/IA-010056/ia_definition.md) | エージェント（Agent）による分担 | 採用 | UI、SPEC |
| <a id="ia-010057"></a>[IA-010057](Definitions/IA-010057/ia_definition.md) | 分担に必要な能力 | 採用 | UI、SPEC |
| <a id="ia-010058"></a>[IA-010058](Definitions/IA-010058/ia_definition.md) | 担当の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010059"></a>[IA-010059](Definitions/IA-010059/ia_definition.md) | 分担の設計基準 | 採用 | UI、SPEC |
| <a id="ia-010060"></a>[IA-010060](Definitions/IA-010060/ia_definition.md) | 並行作業の調整基準 | 採用 | UI、SPEC |
| <a id="ia-010061"></a>[IA-010061](Definitions/IA-010061/ia_definition.md) | 成果の統合基準 | 採用 | UI、SPEC |
| <a id="ia-010062"></a>[IA-010062](Definitions/IA-010062/ia_definition.md) | 費用と利用枠の比較 | 採用 | UI、SPEC |
| <a id="ia-010063"></a>[IA-010063](Definitions/IA-010063/ia_definition.md) | 支出の許可基準 | 採用 | UI、SPEC |
| <a id="ia-010064"></a>[IA-010064](Definitions/IA-010064/ia_definition.md) | スキル（Skill）の再利用 | 採用 | UI、SPEC |
| <a id="ia-010065"></a>[IA-010065](Definitions/IA-010065/ia_definition.md) | 専門知識の再利用基準 | 採用 | UI、SPEC |
| <a id="ia-010066"></a>[IA-010066](Definitions/IA-010066/ia_definition.md) | 手法の適用範囲 | 採用 | UI、SPEC |
| <a id="ia-010067"></a>[IA-010067](Definitions/IA-010067/ia_definition.md) | 手法の入出力 | 採用 | UI、SPEC |
| <a id="ia-010068"></a>[IA-010068](Definitions/IA-010068/ia_definition.md) | 手法の中断と再開 | 採用 | UI、SPEC |
| <a id="ia-010069"></a>[IA-010069](Definitions/IA-010069/ia_definition.md) | 手法の選択基準 | 採用 | UI、SPEC |
| <a id="ia-010070"></a>[IA-010070](Definitions/IA-010070/ia_definition.md) | 手法の評価基準 | 採用 | UI、SPEC |
| <a id="ia-010071"></a>[IA-010071](Definitions/IA-010071/ia_definition.md) | レビュー・監査の共通原則 | 採用 | UI、SPEC |
| <a id="ia-010072"></a>[IA-010072](Definitions/IA-010072/ia_definition.md) | レビューや監査の選び方 | 採用 | UI、SPEC |
| <a id="ia-010073"></a>[IA-010073](Definitions/IA-010073/ia_definition.md) | 自己点検の基準 | 採用 | UI、SPEC |
| <a id="ia-010074"></a>[IA-010074](Definitions/IA-010074/ia_definition.md) | 確認者の適格性 | 採用 | UI、SPEC |
| <a id="ia-010075"></a>[IA-010075](Definitions/IA-010075/ia_definition.md) | 作業中の独立確認 | 採用 | UI、SPEC |
| <a id="ia-010076"></a>[IA-010076](Definitions/IA-010076/ia_definition.md) | 対象と版の固定基準 | 採用 | UI、SPEC |
| <a id="ia-010077"></a>[IA-010077](Definitions/IA-010077/ia_definition.md) | 監査の例外と停止 | 採用 | UI、SPEC |
| <a id="ia-010078"></a>[IA-010078](Definitions/IA-010078/ia_definition.md) | 工程レビュー | 採用 | UI、SPEC |
| <a id="ia-010079"></a>[IA-010079](Definitions/IA-010079/ia_definition.md) | 工程レビューの対象 | 採用 | UI、SPEC |
| <a id="ia-010080"></a>[IA-010080](Definitions/IA-010080/ia_definition.md) | 工程ごとの目的を満たしたかの確認 | 採用 | UI、SPEC |
| <a id="ia-010081"></a>[IA-010081](Definitions/IA-010081/ia_definition.md) | 網羅性の評価 | 採用 | UI、SPEC |
| <a id="ia-010082"></a>[IA-010082](Definitions/IA-010082/ia_definition.md) | 引き渡しの照合 | 採用 | UI、SPEC |
| <a id="ia-010083"></a>[IA-010083](Definitions/IA-010083/ia_definition.md) | 文書監査 | 採用 | UI、SPEC |
| <a id="ia-010084"></a>[IA-010084](Definitions/IA-010084/ia_definition.md) | 構造の監査基準 | 採用 | UI、SPEC |
| <a id="ia-010085"></a>[IA-010085](Definitions/IA-010085/ia_definition.md) | 用語の監査基準 | 採用 | UI、SPEC |
| <a id="ia-010086"></a>[IA-010086](Definitions/IA-010086/ia_definition.md) | 参照先と変更の反映を調べる基準 | 採用 | UI、SPEC |
| <a id="ia-010087"></a>[IA-010087](Definitions/IA-010087/ia_definition.md) | 責務の監査基準 | 採用 | UI、SPEC |
| <a id="ia-010088"></a>[IA-010088](Definitions/IA-010088/ia_definition.md) | 確認できなかった範囲の扱い | 採用 | UI、SPEC |
| <a id="ia-010089"></a>[IA-010089](Definitions/IA-010089/ia_definition.md) | 準拠監査 | 採用 | UI、SPEC |
| <a id="ia-010090"></a>[IA-010090](Definitions/IA-010090/ia_definition.md) | 準拠の必須条件 | 採用 | UI、SPEC |
| <a id="ia-010091"></a>[IA-010091](Definitions/IA-010091/ia_definition.md) | 準拠の評価基準 | 採用 | UI、SPEC |
| <a id="ia-010092"></a>[IA-010092](Definitions/IA-010092/ia_definition.md) | 準拠表明の基準 | 採用 | UI、SPEC |
| <a id="ia-010093"></a>[IA-010093](Definitions/IA-010093/ia_definition.md) | 不足・影響監査 | 採用 | UI、SPEC |
| <a id="ia-010094"></a>[IA-010094](Definitions/IA-010094/ia_definition.md) | 不足の探索基準 | 採用 | UI、SPEC |
| <a id="ia-010095"></a>[IA-010095](Definitions/IA-010095/ia_definition.md) | 影響の調査基準 | 採用 | UI、SPEC |
| <a id="ia-010096"></a>[IA-010096](Definitions/IA-010096/ia_definition.md) | 変更が利用先に伝わったかの確認基準 | 採用 | UI、SPEC |
| <a id="ia-010097"></a>[IA-010097](Definitions/IA-010097/ia_definition.md) | 影響先ごとの対応の確認 | 採用 | UI、SPEC |
| <a id="ia-010098"></a>[IA-010098](Definitions/IA-010098/ia_definition.md) | 指摘管理 | 採用 | UI、SPEC |
| <a id="ia-010099"></a>[IA-010099](Definitions/IA-010099/ia_definition.md) | 指摘の分析基準 | 採用 | UI、SPEC |
| <a id="ia-010100"></a>[IA-010100](Definitions/IA-010100/ia_definition.md) | 是正方針の統合 | 採用 | UI、SPEC |
| <a id="ia-010101"></a>[IA-010101](Definitions/IA-010101/ia_definition.md) | 是正後の再確認 | 採用 | UI、SPEC |
| <a id="ia-010102"></a>[IA-010102](Definitions/IA-010102/ia_definition.md) | 工程共通の開始条件と成果の定義 | 採用 | UI、SPEC |
| <a id="ia-010103"></a>[IA-010103](Definitions/IA-010103/ia_definition.md) | 工程の入力基準 | 採用 | UI、SPEC |
| <a id="ia-010104"></a>[IA-010104](Definitions/IA-010104/ia_definition.md) | 分析と選択の記録基準 | 採用 | UI、SPEC |
| <a id="ia-010105"></a>[IA-010105](Definitions/IA-010105/ia_definition.md) | 工程別の成果物要件 | 採用 | UI、SPEC |
| <a id="ia-010106"></a>[IA-010106](Definitions/IA-010106/ia_definition.md) | 工程別の評価基準 | 採用 | UI、SPEC |
| <a id="ia-010107"></a>[IA-010107](Definitions/IA-010107/ia_definition.md) | 工程成果の採否 | 採用 | UI、SPEC |
| <a id="ia-010108"></a>[IA-010108](Definitions/IA-010108/ia_definition.md) | 工程共通の移行判断 | 採用 | UI、SPEC |
| <a id="ia-010109"></a>[IA-010109](Definitions/IA-010109/ia_definition.md) | 工程間の引き継ぎ基準 | 採用 | UI、SPEC |
| <a id="ia-010110"></a>[IA-010110](Definitions/IA-010110/ia_definition.md) | 通常の移行基準 | 採用 | UI、SPEC |
| <a id="ia-010111"></a>[IA-010111](Definitions/IA-010111/ia_definition.md) | 移行の決定基準 | 採用 | UI、SPEC |
| <a id="ia-010112"></a>[IA-010112](Definitions/IA-010112/ia_definition.md) | 部分移行の基準 | 採用 | UI、SPEC |
| <a id="ia-010113"></a>[IA-010113](Definitions/IA-010113/ia_definition.md) | 移行時の例外 | 採用 | UI、SPEC |
| <a id="ia-010114"></a>[IA-010114](Definitions/IA-010114/ia_definition.md) | 課題探索・要求形成（Discovery） | 採用 | UI、SPEC |
| <a id="ia-010115"></a>[IA-010115](Definitions/IA-010115/ia_definition.md) | 課題の絞り込み | 採用 | UI、SPEC |
| <a id="ia-010116"></a>[IA-010116](Definitions/IA-010116/ia_definition.md) | 調査の適用限界 | 採用 | UI、SPEC |
| <a id="ia-010117"></a>[IA-010117](Definitions/IA-010117/ia_definition.md) | 要求範囲の決定基準 | 採用 | UI、SPEC |
| <a id="ia-010118"></a>[IA-010118](Definitions/IA-010118/ia_definition.md) | 要求の分割基準 | 採用 | UI、SPEC |
| <a id="ia-010119"></a>[IA-010119](Definitions/IA-010119/ia_definition.md) | 利用体験（UX） | 採用 | UI、SPEC |
| <a id="ia-010120"></a>[IA-010120](Definitions/IA-010120/ia_definition.md) | 利用者像と場面の抽出基準 | 採用 | UI、SPEC |
| <a id="ia-010121"></a>[IA-010121](Definitions/IA-010121/ia_definition.md) | 体験の選択基準 | 採用 | UI、SPEC |
| <a id="ia-010122"></a>[IA-010122](Definitions/IA-010122/ia_definition.md) | 利用の流れの確認範囲 | 採用 | UI、SPEC |
| <a id="ia-010123"></a>[IA-010123](Definitions/IA-010123/ia_definition.md) | 利用者とサービスの分担基準 | 採用 | UI、SPEC |
| <a id="ia-010124"></a>[IA-010124](Definitions/IA-010124/ia_definition.md) | 体験品質の判断基準 | 採用 | UI、SPEC |
| <a id="ia-010125"></a>[IA-010125](Definitions/IA-010125/ia_definition.md) | 体験条件の引き渡し基準 | 採用 | UI、SPEC |
| <a id="ia-010126"></a>[IA-010126](Definitions/IA-010126/ia_definition.md) | 情報設計（IA） | 採用 | UI、SPEC |
| <a id="ia-010127"></a>[IA-010127](Definitions/IA-010127/ia_definition.md) | 情報の構造化基準 | 採用 | UI、SPEC |
| <a id="ia-010128"></a>[IA-010128](Definitions/IA-010128/ia_definition.md) | 情報の可視性の判断基準 | 採用 | UI、SPEC |
| <a id="ia-010129"></a>[IA-010129](Definitions/IA-010129/ia_definition.md) | 設定の継承基準 | 採用 | UI、SPEC |
| <a id="ia-010130"></a>[IA-010130](Definitions/IA-010130/ia_definition.md) | 情報の探索基準 | 採用 | UI、SPEC |
| <a id="ia-010131"></a>[IA-010131](Definitions/IA-010131/ia_definition.md) | 情報設計の引き渡し基準 | 採用 | UI、SPEC |
| <a id="ia-010132"></a>[IA-010132](Definitions/IA-010132/ia_definition.md) | 操作と表現（UI） | 採用 | UI、SPEC |
| <a id="ia-010133"></a>[IA-010133](Definitions/IA-010133/ia_definition.md) | 表示の判別基準 | 採用 | UI、SPEC |
| <a id="ia-010134"></a>[IA-010134](Definitions/IA-010134/ia_definition.md) | 操作の設計基準 | 採用 | UI、SPEC |
| <a id="ia-010135"></a>[IA-010135](Definitions/IA-010135/ia_definition.md) | 見本との比較基準 | 採用 | UI、SPEC |
| <a id="ia-010136"></a>[IA-010136](Definitions/IA-010136/ia_definition.md) | 視覚表現の選択基準 | 採用 | UI、SPEC |
| <a id="ia-010137"></a>[IA-010137](Definitions/IA-010137/ia_definition.md) | 表現の共通化基準 | 採用 | UI、SPEC |
| <a id="ia-010138"></a>[IA-010138](Definitions/IA-010138/ia_definition.md) | 振る舞い仕様（SPEC） | 採用 | UI、SPEC |
| <a id="ia-010139"></a>[IA-010139](Definitions/IA-010139/ia_definition.md) | 操作の受付基準 | 採用 | UI、SPEC |
| <a id="ia-010140"></a>[IA-010140](Definitions/IA-010140/ia_definition.md) | 状態変化の記述基準 | 採用 | UI、SPEC |
| <a id="ia-010141"></a>[IA-010141](Definitions/IA-010141/ia_definition.md) | 回復仕様の決定基準 | 採用 | UI、SPEC |
| <a id="ia-010142"></a>[IA-010142](Definitions/IA-010142/ia_definition.md) | 設定の適用基準 | 採用 | UI、SPEC |
| <a id="ia-010143"></a>[IA-010143](Definitions/IA-010143/ia_definition.md) | 受入条件の策定基準 | 採用 | UI、SPEC |
| <a id="ia-010144"></a>[IA-010144](Definitions/IA-010144/ia_definition.md) | UIとSPECの対応 | 採用 | UI、SPEC |
| <a id="ia-010145"></a>[IA-010145](Definitions/IA-010145/ia_definition.md) | 並行分析の前提 | 採用 | UI、SPEC |
| <a id="ia-010146"></a>[IA-010146](Definitions/IA-010146/ia_definition.md) | 操作と振る舞いの照合基準 | 採用 | UI、SPEC |
| <a id="ia-010147"></a>[IA-010147](Definitions/IA-010147/ia_definition.md) | 直接操作のない振る舞いの照合基準 | 採用 | UI、SPEC |
| <a id="ia-010148"></a>[IA-010148](Definitions/IA-010148/ia_definition.md) | 操作と振る舞いが合わない場合の対応基準 | 採用 | UI、SPEC |
| <a id="ia-010149"></a>[IA-010149](Definitions/IA-010149/ia_definition.md) | アーキテクチャ | 採用 | UI、SPEC |
| <a id="ia-010150"></a>[IA-010150](Definitions/IA-010150/ia_definition.md) | 構成の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010151"></a>[IA-010151](Definitions/IA-010151/ia_definition.md) | 状態管理と依存の基準 | 採用 | UI、SPEC |
| <a id="ia-010152"></a>[IA-010152](Definitions/IA-010152/ia_definition.md) | 境界間の保証基準 | 採用 | UI、SPEC |
| <a id="ia-010153"></a>[IA-010153](Definitions/IA-010153/ia_definition.md) | 障害時の設計基準 | 採用 | UI、SPEC |
| <a id="ia-010154"></a>[IA-010154](Definitions/IA-010154/ia_definition.md) | 移行時の保証基準 | 採用 | UI、SPEC |
| <a id="ia-010155"></a>[IA-010155](Definitions/IA-010155/ia_definition.md) | 実装規約の策定基準 | 採用 | UI、SPEC |
| <a id="ia-010156"></a>[IA-010156](Definitions/IA-010156/ia_definition.md) | 実装 | 採用 | UI、SPEC |
| <a id="ia-010157"></a>[IA-010157](Definitions/IA-010157/ia_definition.md) | 開発者試験の範囲 | 採用 | UI、SPEC |
| <a id="ia-010158"></a>[IA-010158](Definitions/IA-010158/ia_definition.md) | 実行の再現基準 | 採用 | UI、SPEC |
| <a id="ia-010159"></a>[IA-010159](Definitions/IA-010159/ia_definition.md) | 実装規約の適用基準 | 採用 | UI、SPEC |
| <a id="ia-010160"></a>[IA-010160](Definitions/IA-010160/ia_definition.md) | 移行試験の基準 | 採用 | UI、SPEC |
| <a id="ia-010161"></a>[IA-010161](Definitions/IA-010161/ia_definition.md) | 検証 | 採用 | UI、SPEC |
| <a id="ia-010162"></a>[IA-010162](Definitions/IA-010162/ia_definition.md) | 検証実施の前提 | 採用 | UI、SPEC |
| <a id="ia-010163"></a>[IA-010163](Definitions/IA-010163/ia_definition.md) | 検証結果の判定基準 | 採用 | UI、SPEC |
| <a id="ia-010164"></a>[IA-010164](Definitions/IA-010164/ia_definition.md) | 再検証の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010165"></a>[IA-010165](Definitions/IA-010165/ia_definition.md) | 検証後の提言基準 | 採用 | UI、SPEC |
| <a id="ia-010166"></a>[IA-010166](Definitions/IA-010166/ia_definition.md) | 品質保証の戦略と分析 | 採用 | UI、SPEC |
| <a id="ia-010167"></a>[IA-010167](Definitions/IA-010167/ia_definition.md) | 検証の重点化基準 | 採用 | UI、SPEC |
| <a id="ia-010168"></a>[IA-010168](Definitions/IA-010168/ia_definition.md) | 検証義務の設定基準 | 採用 | UI、SPEC |
| <a id="ia-010169"></a>[IA-010169](Definitions/IA-010169/ia_definition.md) | 検証条件の変更基準 | 採用 | UI、SPEC |
| <a id="ia-010170"></a>[IA-010170](Definitions/IA-010170/ia_definition.md) | 品質保証の検証設計 | 採用 | UI、SPEC |
| <a id="ia-010171"></a>[IA-010171](Definitions/IA-010171/ia_definition.md) | 検証手段の設計基準 | 採用 | UI、SPEC |
| <a id="ia-010172"></a>[IA-010172](Definitions/IA-010172/ia_definition.md) | 検証判定の設計基準 | 採用 | UI、SPEC |
| <a id="ia-010173"></a>[IA-010173](Definitions/IA-010173/ia_definition.md) | 専門再確認の適用基準 | 採用 | UI、SPEC |
| <a id="ia-010174"></a>[IA-010174](Definitions/IA-010174/ia_definition.md) | 検証設計の確定基準 | 採用 | UI、SPEC |
| <a id="ia-010175"></a>[IA-010175](Definitions/IA-010175/ia_definition.md) | 品質保証の結果と現在の品質状態 | 採用 | UI、SPEC |
| <a id="ia-010176"></a>[IA-010176](Definitions/IA-010176/ia_definition.md) | 検証記録の対応基準 | 採用 | UI、SPEC |
| <a id="ia-010177"></a>[IA-010177](Definitions/IA-010177/ia_definition.md) | 品質状態の集計基準 | 採用 | UI、SPEC |
| <a id="ia-010178"></a>[IA-010178](Definitions/IA-010178/ia_definition.md) | 検証根拠の有効性基準 | 採用 | UI、SPEC |
| <a id="ia-010179"></a>[IA-010179](Definitions/IA-010179/ia_definition.md) | ロードマップ管理 | 採用 | UI、SPEC |
| <a id="ia-010180"></a>[IA-010180](Definitions/IA-010180/ia_definition.md) | ロードマップの構成基準 | 採用 | UI、SPEC |
| <a id="ia-010181"></a>[IA-010181](Definitions/IA-010181/ia_definition.md) | 優先順位の設定基準 | 採用 | UI、SPEC |
| <a id="ia-010182"></a>[IA-010182](Definitions/IA-010182/ia_definition.md) | 未完了事項の追跡 | 採用 | UI、SPEC |
| <a id="ia-010183"></a>[IA-010183](Definitions/IA-010183/ia_definition.md) | 未完了事項の登録基準 | 採用 | UI、SPEC |
| <a id="ia-010184"></a>[IA-010184](Definitions/IA-010184/ia_definition.md) | 採否と進行の区別 | 採用 | UI、SPEC |
| <a id="ia-010185"></a>[IA-010185](Definitions/IA-010185/ia_definition.md) | 対応の引き継ぎ基準 | 採用 | UI、SPEC |
| <a id="ia-010186"></a>[IA-010186](Definitions/IA-010186/ia_definition.md) | 未完了事項の終了基準 | 採用 | UI、SPEC |
| <a id="ia-010187"></a>[IA-010187](Definitions/IA-010187/ia_definition.md) | 計画管理 | 採用 | UI、SPEC |
| <a id="ia-010188"></a>[IA-010188](Definitions/IA-010188/ia_definition.md) | 計画範囲の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010189"></a>[IA-010189](Definitions/IA-010189/ia_definition.md) | 節目の設定基準 | 採用 | UI、SPEC |
| <a id="ia-010190"></a>[IA-010190](Definitions/IA-010190/ia_definition.md) | 期限設定の基準 | 採用 | UI、SPEC |
| <a id="ia-010191"></a>[IA-010191](Definitions/IA-010191/ia_definition.md) | 提供を約束したとみなす条件 | 採用 | UI、SPEC |
| <a id="ia-010192"></a>[IA-010192](Definitions/IA-010192/ia_definition.md) | 作業手順の管理 | 採用 | UI、SPEC |
| <a id="ia-010193"></a>[IA-010193](Definitions/IA-010193/ia_definition.md) | 手順化の基準 | 採用 | UI、SPEC |
| <a id="ia-010194"></a>[IA-010194](Definitions/IA-010194/ia_definition.md) | 手順の組み立て基準 | 採用 | UI、SPEC |
| <a id="ia-010195"></a>[IA-010195](Definitions/IA-010195/ia_definition.md) | 手順の結果別の処置 | 採用 | UI、SPEC |
| <a id="ia-010196"></a>[IA-010196](Definitions/IA-010196/ia_definition.md) | 手順を止める条件と再開方法 | 採用 | UI、SPEC |
| <a id="ia-010197"></a>[IA-010197](Definitions/IA-010197/ia_definition.md) | 手順の改廃基準 | 採用 | UI、SPEC |
| <a id="ia-010198"></a>[IA-010198](Definitions/IA-010198/ia_definition.md) | 手順の版の識別基準 | 採用 | UI、SPEC |
| <a id="ia-010199"></a>[IA-010199](Definitions/IA-010199/ia_definition.md) | 進捗とリスクの管理 | 採用 | UI、SPEC |
| <a id="ia-010200"></a>[IA-010200](Definitions/IA-010200/ia_definition.md) | 進捗指標の算出基準 | 採用 | UI、SPEC |
| <a id="ia-010201"></a>[IA-010201](Definitions/IA-010201/ia_definition.md) | 作業の停滞を見分ける基準 | 採用 | UI、SPEC |
| <a id="ia-010202"></a>[IA-010202](Definitions/IA-010202/ia_definition.md) | 日程見通しの評価基準 | 採用 | UI、SPEC |
| <a id="ia-010203"></a>[IA-010203](Definitions/IA-010203/ia_definition.md) | 計画の見直し基準 | 採用 | UI、SPEC |
| <a id="ia-010204"></a>[IA-010204](Definitions/IA-010204/ia_definition.md) | 進捗指標の利用限界 | 採用 | UI、SPEC |
| <a id="ia-010205"></a>[IA-010205](Definitions/IA-010205/ia_definition.md) | 変更管理 | 採用 | UI、SPEC |
| <a id="ia-010206"></a>[IA-010206](Definitions/IA-010206/ia_definition.md) | 変更の追跡基準 | 採用 | UI、SPEC |
| <a id="ia-010207"></a>[IA-010207](Definitions/IA-010207/ia_definition.md) | 変更目的の特定基準 | 採用 | UI、SPEC |
| <a id="ia-010208"></a>[IA-010208](Definitions/IA-010208/ia_definition.md) | 不具合の識別基準 | 採用 | UI、SPEC |
| <a id="ia-010209"></a>[IA-010209](Definitions/IA-010209/ia_definition.md) | 変更単位の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010210"></a>[IA-010210](Definitions/IA-010210/ia_definition.md) | 変更経路の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010211"></a>[IA-010211](Definitions/IA-010211/ia_definition.md) | 変更経緯の追跡基準 | 採用 | UI、SPEC |
| <a id="ia-010212"></a>[IA-010212](Definitions/IA-010212/ia_definition.md) | 変更の各段階を終える基準 | 採用 | UI、SPEC |
| <a id="ia-010213"></a>[IA-010213](Definitions/IA-010213/ia_definition.md) | 変更範囲の再評価基準 | 採用 | UI、SPEC |
| <a id="ia-010214"></a>[IA-010214](Definitions/IA-010214/ia_definition.md) | 変更目的の再検討基準 | 採用 | UI、SPEC |
| <a id="ia-010215"></a>[IA-010215](Definitions/IA-010215/ia_definition.md) | 変更実績の照合基準 | 採用 | UI、SPEC |
| <a id="ia-010216"></a>[IA-010216](Definitions/IA-010216/ia_definition.md) | 反映完了の確認基準 | 採用 | UI、SPEC |
| <a id="ia-010217"></a>[IA-010217](Definitions/IA-010217/ia_definition.md) | 変更終了の判定基準 | 採用 | UI、SPEC |
| <a id="ia-010218"></a>[IA-010218](Definitions/IA-010218/ia_definition.md) | 変更の再開基準 | 採用 | UI、SPEC |
| <a id="ia-010219"></a>[IA-010219](Definitions/IA-010219/ia_definition.md) | リリース管理 | 採用 | UI、SPEC |
| <a id="ia-010220"></a>[IA-010220](Definitions/IA-010220/ia_definition.md) | 提供対象の識別基準 | 採用 | UI、SPEC |
| <a id="ia-010221"></a>[IA-010221](Definitions/IA-010221/ia_definition.md) | 提供準備の判定基準 | 採用 | UI、SPEC |
| <a id="ia-010222"></a>[IA-010222](Definitions/IA-010222/ia_definition.md) | 提供の決定基準 | 採用 | UI、SPEC |
| <a id="ia-010223"></a>[IA-010223](Definitions/IA-010223/ia_definition.md) | 提供後の確認基準 | 採用 | UI、SPEC |
| <a id="ia-010224"></a>[IA-010224](Definitions/IA-010224/ia_definition.md) | 提供停止の判定基準 | 採用 | UI、SPEC |
| <a id="ia-010225"></a>[IA-010225](Definitions/IA-010225/ia_definition.md) | 発信の目的と内容 | 採用 | UI、SPEC |
| <a id="ia-010226"></a>[IA-010226](Definitions/IA-010226/ia_definition.md) | 発信目的の分析基準 | 採用 | UI、SPEC |
| <a id="ia-010227"></a>[IA-010227](Definitions/IA-010227/ia_definition.md) | 市場・採用探索の適用基準 | 採用 | UI、SPEC |
| <a id="ia-010228"></a>[IA-010228](Definitions/IA-010228/ia_definition.md) | 主張の裏付け基準 | 採用 | UI、SPEC |
| <a id="ia-010229"></a>[IA-010229](Definitions/IA-010229/ia_definition.md) | 発信表現の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010230"></a>[IA-010230](Definitions/IA-010230/ia_definition.md) | 公開と訂正 | 採用 | UI、SPEC |
| <a id="ia-010231"></a>[IA-010231](Definitions/IA-010231/ia_definition.md) | 公開範囲の確認基準 | 採用 | UI、SPEC |
| <a id="ia-010232"></a>[IA-010232](Definitions/IA-010232/ia_definition.md) | 発信に応じて提供できる範囲の確認基準 | 採用 | UI、SPEC |
| <a id="ia-010233"></a>[IA-010233](Definitions/IA-010233/ia_definition.md) | 公開の決定基準 | 採用 | UI、SPEC |
| <a id="ia-010234"></a>[IA-010234](Definitions/IA-010234/ia_definition.md) | 公開内容の訂正基準 | 採用 | UI、SPEC |
| <a id="ia-010235"></a>[IA-010235](Definitions/IA-010235/ia_definition.md) | 発信の効果測定と次の検討への活用 | 採用 | UI、SPEC |
| <a id="ia-010236"></a>[IA-010236](Definitions/IA-010236/ia_definition.md) | 測定の設計基準 | 採用 | UI、SPEC |
| <a id="ia-010237"></a>[IA-010237](Definitions/IA-010237/ia_definition.md) | 反応の評価基準 | 採用 | UI、SPEC |
| <a id="ia-010238"></a>[IA-010238](Definitions/IA-010238/ia_definition.md) | 発信で分かったことを次の検討に渡す基準 | 採用 | UI、SPEC |
| <a id="ia-010239"></a>[IA-010239](Definitions/IA-010239/ia_definition.md) | 標準の導入 | 採用 | UI、SPEC |
| <a id="ia-010240"></a>[IA-010240](Definitions/IA-010240/ia_definition.md) | 導入範囲の設定基準 | 採用 | UI、SPEC |
| <a id="ia-010241"></a>[IA-010241](Definitions/IA-010241/ia_definition.md) | 初期構築の評価基準 | 採用 | UI、SPEC |
| <a id="ia-010242"></a>[IA-010242](Definitions/IA-010242/ia_definition.md) | 導入時の役割設定 | 採用 | UI、SPEC |
| <a id="ia-010243"></a>[IA-010243](Definitions/IA-010243/ia_definition.md) | 標準と補足の識別基準 | 採用 | UI、SPEC |
| <a id="ia-010244"></a>[IA-010244](Definitions/IA-010244/ia_definition.md) | 導入開始の判定基準 | 採用 | UI、SPEC |
| <a id="ia-010245"></a>[IA-010245](Definitions/IA-010245/ia_definition.md) | 適用中の標準の管理と切替 | 採用 | UI、SPEC |
| <a id="ia-010246"></a>[IA-010246](Definitions/IA-010246/ia_definition.md) | 適用版の識別基準 | 採用 | UI、SPEC |
| <a id="ia-010247"></a>[IA-010247](Definitions/IA-010247/ia_definition.md) | 移行範囲の選定基準 | 採用 | UI、SPEC |
| <a id="ia-010248"></a>[IA-010248](Definitions/IA-010248/ia_definition.md) | 切替手順の成立基準 | 採用 | UI、SPEC |
| <a id="ia-010249"></a>[IA-010249](Definitions/IA-010249/ia_definition.md) | 移行の独立確認基準 | 採用 | UI、SPEC |
| <a id="ia-010250"></a>[IA-010250](Definitions/IA-010250/ia_definition.md) | 適用版の切替判断 | 採用 | UI、SPEC |
| <a id="ia-010251"></a>[IA-010251](Definitions/IA-010251/ia_definition.md) | 標準化の判断 | 採用 | UI、SPEC |
| <a id="ia-010252"></a>[IA-010252](Definitions/IA-010252/ia_definition.md) | 標準化の適否 | 採用 | UI、SPEC |
| <a id="ia-010253"></a>[IA-010253](Definitions/IA-010253/ia_definition.md) | 標準化候補の審査基準 | 採用 | UI、SPEC |
| <a id="ia-010254"></a>[IA-010254](Definitions/IA-010254/ia_definition.md) | 外部報告の受付基準 | 採用 | UI、SPEC |
| <a id="ia-010255"></a>[IA-010255](Definitions/IA-010255/ia_definition.md) | 標準の改定と発行 | 採用 | UI、SPEC |
| <a id="ia-010256"></a>[IA-010256](Definitions/IA-010256/ia_definition.md) | 標準改定の影響確認基準 | 採用 | UI、SPEC |
| <a id="ia-010257"></a>[IA-010257](Definitions/IA-010257/ia_definition.md) | 標準の改定に必要な承認の選び方 | 採用 | UI、SPEC |
| <a id="ia-010258"></a>[IA-010258](Definitions/IA-010258/ia_definition.md) | 標準発行の判断基準 | 採用 | UI、SPEC |
| <a id="ia-010259"></a>[IA-010259](Definitions/IA-010259/ia_definition.md) | 発行後の訂正基準 | 採用 | UI、SPEC |

### 業務・実行情報モデル

| ID | 名称 | 採否 | 移行先（承認済み） |
|---|---|---|---|
| <a id="ia-020001"></a>[IA-020001](Definitions/IA-020001/ia_definition.md) | 委任範囲 | 採用 | UI、SPEC |
| <a id="ia-020002"></a>[IA-020002](Definitions/IA-020002/ia_definition.md) | 仕事ごとの委任 | 採用 | UI、SPEC |
| <a id="ia-020003"></a>[IA-020003](Definitions/IA-020003/ia_definition.md) | 委任の限界 | 採用 | UI、SPEC |
| <a id="ia-020004"></a>[IA-020004](Definitions/IA-020004/ia_definition.md) | 判断事項 | 採用 | UI、SPEC |
| <a id="ia-020005"></a>[IA-020005](Definitions/IA-020005/ia_definition.md) | 判断の前提 | 採用 | UI、SPEC |
| <a id="ia-020006"></a>[IA-020006](Definitions/IA-020006/ia_definition.md) | 判断の選択肢 | 採用 | UI、SPEC |
| <a id="ia-020007"></a>[IA-020007](Definitions/IA-020007/ia_definition.md) | 回答を待つ範囲 | 採用 | UI、SPEC |
| <a id="ia-020008"></a>[IA-020008](Definitions/IA-020008/ia_definition.md) | 判断（Decision） | 採用 | UI、SPEC |
| <a id="ia-020009"></a>[IA-020009](Definitions/IA-020009/ia_definition.md) | 判断の根拠と適用範囲 | 採用 | UI、SPEC |
| <a id="ia-020010"></a>[IA-020010](Definitions/IA-020010/ia_definition.md) | 選択肢ごとの判断 | 採用 | UI、SPEC |
| <a id="ia-020011"></a>[IA-020011](Definitions/IA-020011/ia_definition.md) | 判断の有効性と反映 | 採用 | UI、SPEC |
| <a id="ia-020012"></a>[IA-020012](Definitions/IA-020012/ia_definition.md) | 判断の反映先 | 採用 | UI、SPEC |
| <a id="ia-020013"></a>[IA-020013](Definitions/IA-020013/ia_definition.md) | 分担 | 採用 | UI、SPEC |
| <a id="ia-020014"></a>[IA-020014](Definitions/IA-020014/ia_definition.md) | 担当の割り当て | 採用 | UI、SPEC |
| <a id="ia-020015"></a>[IA-020015](Definitions/IA-020015/ia_definition.md) | 分担した成果の受け渡し | 採用 | UI、SPEC |
| <a id="ia-020016"></a>[IA-020016](Definitions/IA-020016/ia_definition.md) | 指摘 | 採用 | UI、SPEC |
| <a id="ia-020017"></a>[IA-020017](Definitions/IA-020017/ia_definition.md) | 指摘の根拠 | 採用 | UI、SPEC |
| <a id="ia-020018"></a>[IA-020018](Definitions/IA-020018/ia_definition.md) | 箇所ごとの是正 | 採用 | UI、SPEC |
| <a id="ia-020019"></a>[IA-020019](Definitions/IA-020019/ia_definition.md) | 指摘の影響箇所 | 採用 | UI、SPEC |
| <a id="ia-020020"></a>[IA-020020](Definitions/IA-020020/ia_definition.md) | 本人の同意 | 採用 | UI、SPEC |
| <a id="ia-020021"></a>[IA-020021](Definitions/IA-020021/ia_definition.md) | 同意を求める条件 | 採用 | UI、SPEC |
| <a id="ia-020022"></a>[IA-020022](Definitions/IA-020022/ia_definition.md) | 意思表示 | 採用 | UI、SPEC |
| <a id="ia-020023"></a>[IA-020023](Definitions/IA-020023/ia_definition.md) | 本人からの訂正・削除依頼 | 採用 | UI、SPEC |
| <a id="ia-020024"></a>[IA-020024](Definitions/IA-020024/ia_definition.md) | 訂正・削除を求めた箇所 | 採用 | UI、SPEC |
| <a id="ia-020025"></a>[IA-020025](Definitions/IA-020025/ia_definition.md) | 操作の許可 | 採用 | UI、SPEC |
| <a id="ia-020026"></a>[IA-020026](Definitions/IA-020026/ia_definition.md) | 操作を認める範囲 | 採用 | UI、SPEC |
| <a id="ia-020027"></a>[IA-020027](Definitions/IA-020027/ia_definition.md) | 操作の許可根拠 | 採用 | UI、SPEC |
| <a id="ia-020028"></a>[IA-020028](Definitions/IA-020028/ia_definition.md) | 情報の受け渡し | 採用 | UI、SPEC |
| <a id="ia-020029"></a>[IA-020029](Definitions/IA-020029/ia_definition.md) | 送受信の判断 | 採用 | UI、SPEC |
| <a id="ia-020030"></a>[IA-020030](Definitions/IA-020030/ia_definition.md) | 受け渡した範囲 | 採用 | UI、SPEC |
| <a id="ia-020031"></a>[IA-020031](Definitions/IA-020031/ia_definition.md) | 取得した情報の評価 | 採用 | UI、SPEC |
| <a id="ia-020032"></a>[IA-020032](Definitions/IA-020032/ia_definition.md) | プロジェクト | 採用 | UI、SPEC |
| <a id="ia-020033"></a>[IA-020033](Definitions/IA-020033/ia_definition.md) | 案件の基本情報 | 採用 | UI、SPEC |
| <a id="ia-020034"></a>[IA-020034](Definitions/IA-020034/ia_definition.md) | 案件の参照先 | 採用 | UI、SPEC |
| <a id="ia-020035"></a>[IA-020035](Definitions/IA-020035/ia_definition.md) | 情報源 | 採用 | UI、SPEC |
| <a id="ia-020036"></a>[IA-020036](Definitions/IA-020036/ia_definition.md) | 記録の出所 | 採用 | UI、SPEC |
| <a id="ia-020037"></a>[IA-020037](Definitions/IA-020037/ia_definition.md) | 参照の限界 | 採用 | UI、SPEC |
| <a id="ia-020038"></a>[IA-020038](Definitions/IA-020038/ia_definition.md) | 共有分析 | 採用 | UI、SPEC |
| <a id="ia-020039"></a>[IA-020039](Definitions/IA-020039/ia_definition.md) | 共有する解釈 | 採用 | UI、SPEC |
| <a id="ia-020040"></a>[IA-020040](Definitions/IA-020040/ia_definition.md) | 解釈の訂正と移管 | 採用 | UI、SPEC |
| <a id="ia-020041"></a>[IA-020041](Definitions/IA-020041/ia_definition.md) | 期限 | 採用 | UI、SPEC |
| <a id="ia-020042"></a>[IA-020042](Definitions/IA-020042/ia_definition.md) | 期限の設定履歴 | 採用 | UI、SPEC |
| <a id="ia-020043"></a>[IA-020043](Definitions/IA-020043/ia_definition.md) | 日程の評価 | 採用 | UI、SPEC |
| <a id="ia-020044"></a>[IA-020044](Definitions/IA-020044/ia_definition.md) | 未完了事項 | 採用 | UI、SPEC |
| <a id="ia-020045"></a>[IA-020045](Definitions/IA-020045/ia_definition.md) | 未完了事項の由来 | 採用 | UI、SPEC |
| <a id="ia-020046"></a>[IA-020046](Definitions/IA-020046/ia_definition.md) | 未完了事項への対応 | 採用 | UI、SPEC |
| <a id="ia-020047"></a>[IA-020047](Definitions/IA-020047/ia_definition.md) | リポジトリ | 採用 | UI、SPEC |
| <a id="ia-020048"></a>[IA-020048](Definitions/IA-020048/ia_definition.md) | 履歴の比較 | 採用 | UI、SPEC |
| <a id="ia-020049"></a>[IA-020049](Definitions/IA-020049/ia_definition.md) | 作業領域 | 採用 | UI、SPEC |
| <a id="ia-020050"></a>[IA-020050](Definitions/IA-020050/ia_definition.md) | 作業の基点 | 採用 | UI、SPEC |
| <a id="ia-020051"></a>[IA-020051](Definitions/IA-020051/ia_definition.md) | 切り替え前の仕事と再開に必要な情報 | 採用 | UI、SPEC |
| <a id="ia-020052"></a>[IA-020052](Definitions/IA-020052/ia_definition.md) | 差分 | 採用 | UI、SPEC |
| <a id="ia-020053"></a>[IA-020053](Definitions/IA-020053/ia_definition.md) | 変更部分 | 採用 | UI、SPEC |
| <a id="ia-020054"></a>[IA-020054](Definitions/IA-020054/ia_definition.md) | 変更部分の反映 | 採用 | UI、SPEC |
| <a id="ia-020055"></a>[IA-020055](Definitions/IA-020055/ia_definition.md) | 差分の破棄判断 | 採用 | UI、SPEC |
| <a id="ia-020056"></a>[IA-020056](Definitions/IA-020056/ia_definition.md) | 共有先への送信 | 採用 | UI、SPEC |
| <a id="ia-020057"></a>[IA-020057](Definitions/IA-020057/ia_definition.md) | 送信する履歴 | 採用 | UI、SPEC |
| <a id="ia-020058"></a>[IA-020058](Definitions/IA-020058/ia_definition.md) | 送信結果の照合 | 採用 | UI、SPEC |
| <a id="ia-020059"></a>[IA-020059](Definitions/IA-020059/ia_definition.md) | 会議記録 | 採用 | UI、SPEC |
| <a id="ia-020060"></a>[IA-020060](Definitions/IA-020060/ia_definition.md) | 会議で扱った内容 | 採用 | UI、SPEC |
| <a id="ia-020061"></a>[IA-020061](Definitions/IA-020061/ia_definition.md) | 会議の終了確認 | 採用 | UI、SPEC |
| <a id="ia-020062"></a>[IA-020062](Definitions/IA-020062/ia_definition.md) | 記録の訂正と削除 | 採用 | UI、SPEC |
| <a id="ia-020063"></a>[IA-020063](Definitions/IA-020063/ia_definition.md) | 議題ごとの記録 | 採用 | UI、SPEC |
| <a id="ia-020064"></a>[IA-020064](Definitions/IA-020064/ia_definition.md) | 会議で挙がった検討候補 | 採用 | UI、SPEC |
| <a id="ia-020065"></a>[IA-020065](Definitions/IA-020065/ia_definition.md) | 候補の出所 | 採用 | UI、SPEC |
| <a id="ia-020066"></a>[IA-020066](Definitions/IA-020066/ia_definition.md) | 候補の振り分け | 採用 | UI、SPEC |
| <a id="ia-020067"></a>[IA-020067](Definitions/IA-020067/ia_definition.md) | 論点 | 採用 | UI、SPEC |
| <a id="ia-020068"></a>[IA-020068](Definitions/IA-020068/ia_definition.md) | 論点の経緯 | 採用 | UI、SPEC |
| <a id="ia-020069"></a>[IA-020069](Definitions/IA-020069/ia_definition.md) | 論点の検討状況 | 採用 | UI、SPEC |
| <a id="ia-020070"></a>[IA-020070](Definitions/IA-020070/ia_definition.md) | 宿題 | 採用 | UI、SPEC |
| <a id="ia-020071"></a>[IA-020071](Definitions/IA-020071/ia_definition.md) | 宿題の約束 | 採用 | UI、SPEC |
| <a id="ia-020072"></a>[IA-020072](Definitions/IA-020072/ia_definition.md) | 宿題の進捗 | 採用 | UI、SPEC |
| <a id="ia-020073"></a>[IA-020073](Definitions/IA-020073/ia_definition.md) | 進捗報告に対する依頼者の確認 | 採用 | UI、SPEC |
| <a id="ia-020074"></a>[IA-020074](Definitions/IA-020074/ia_definition.md) | 目標（Objective） | 採用 | UI、SPEC |
| <a id="ia-020075"></a>[IA-020075](Definitions/IA-020075/ia_definition.md) | 達成したいこと | 採用 | UI、SPEC |
| <a id="ia-020076"></a>[IA-020076](Definitions/IA-020076/ia_definition.md) | 目標の達成評価 | 採用 | UI、SPEC |
| <a id="ia-020077"></a>[IA-020077](Definitions/IA-020077/ia_definition.md) | 節目 | 採用 | UI、SPEC |
| <a id="ia-020078"></a>[IA-020078](Definitions/IA-020078/ia_definition.md) | 到達点の条件 | 採用 | UI、SPEC |
| <a id="ia-020079"></a>[IA-020079](Definitions/IA-020079/ia_definition.md) | 節目の受入 | 採用 | UI、SPEC |
| <a id="ia-020080"></a>[IA-020080](Definitions/IA-020080/ia_definition.md) | 作業の依頼（Request） | 採用 | UI、SPEC |
| <a id="ia-020081"></a>[IA-020081](Definitions/IA-020081/ia_definition.md) | 依頼の照会 | 採用 | UI、SPEC |
| <a id="ia-020082"></a>[IA-020082](Definitions/IA-020082/ia_definition.md) | 依頼の内容 | 採用 | UI、SPEC |
| <a id="ia-020083"></a>[IA-020083](Definitions/IA-020083/ia_definition.md) | 依頼の受付 | 採用 | UI、SPEC |
| <a id="ia-020084"></a>[IA-020084](Definitions/IA-020084/ia_definition.md) | 作業（Task） | 採用 | UI、SPEC |
| <a id="ia-020085"></a>[IA-020085](Definitions/IA-020085/ia_definition.md) | 作業の目的と条件 | 採用 | UI、SPEC |
| <a id="ia-020086"></a>[IA-020086](Definitions/IA-020086/ia_definition.md) | 作業の進行 | 採用 | UI、SPEC |
| <a id="ia-020087"></a>[IA-020087](Definitions/IA-020087/ia_definition.md) | 試行（Attempt） | 採用 | UI、SPEC |
| <a id="ia-020088"></a>[IA-020088](Definitions/IA-020088/ia_definition.md) | 試行の実施 | 採用 | UI、SPEC |
| <a id="ia-020089"></a>[IA-020089](Definitions/IA-020089/ia_definition.md) | 試行の経過 | 採用 | UI、SPEC |
| <a id="ia-020090"></a>[IA-020090](Definitions/IA-020090/ia_definition.md) | 取消しの依頼 | 採用 | UI、SPEC |
| <a id="ia-020091"></a>[IA-020091](Definitions/IA-020091/ia_definition.md) | 取り消したい範囲 | 採用 | UI、SPEC |
| <a id="ia-020092"></a>[IA-020092](Definitions/IA-020092/ia_definition.md) | 取消しの結果の確認 | 採用 | UI、SPEC |
| <a id="ia-020093"></a>[IA-020093](Definitions/IA-020093/ia_definition.md) | 仕事全体の実行結果（Result） | 採用 | UI、SPEC |
| <a id="ia-020094"></a>[IA-020094](Definitions/IA-020094/ia_definition.md) | 操作ごとの実行状況と影響 | 採用 | UI、SPEC |
| <a id="ia-020095"></a>[IA-020095](Definitions/IA-020095/ia_definition.md) | 必要な結果がそろったかの確認 | 採用 | UI、SPEC |
| <a id="ia-020096"></a>[IA-020096](Definitions/IA-020096/ia_definition.md) | 受け取る結果の照合条件 | 採用 | UI、SPEC |
| <a id="ia-020097"></a>[IA-020097](Definitions/IA-020097/ia_definition.md) | 依頼者側に届いた作業結果 | 採用 | UI、SPEC |
| <a id="ia-020098"></a>[IA-020098](Definitions/IA-020098/ia_definition.md) | 実行状況の観測記録 | 採用 | UI、SPEC |
| <a id="ia-020099"></a>[IA-020099](Definitions/IA-020099/ia_definition.md) | 観測に基づく改善案 | 採用 | UI、SPEC |
| <a id="ia-020100"></a>[IA-020100](Definitions/IA-020100/ia_definition.md) | 指標ごとの観測 | 採用 | UI、SPEC |
| <a id="ia-020101"></a>[IA-020101](Definitions/IA-020101/ia_definition.md) | 観測の出所 | 採用 | UI、SPEC |
| <a id="ia-020102"></a>[IA-020102](Definitions/IA-020102/ia_definition.md) | 実行記録の保存操作 | 採用 | UI、SPEC |
| <a id="ia-020103"></a>[IA-020103](Definitions/IA-020103/ia_definition.md) | 記録の由来 | 採用 | UI、SPEC |
| <a id="ia-020104"></a>[IA-020104](Definitions/IA-020104/ia_definition.md) | 実行記録の保存結果 | 採用 | UI、SPEC |
| <a id="ia-020105"></a>[IA-020105](Definitions/IA-020105/ia_definition.md) | 作業で生じた残存物 | 採用 | UI、SPEC |
| <a id="ia-020106"></a>[IA-020106](Definitions/IA-020106/ia_definition.md) | 残存物の発生元と管理者 | 採用 | UI、SPEC |
| <a id="ia-020107"></a>[IA-020107](Definitions/IA-020107/ia_definition.md) | 残存物の保管条件 | 採用 | UI、SPEC |
| <a id="ia-020108"></a>[IA-020108](Definitions/IA-020108/ia_definition.md) | 回復 | 採用 | UI、SPEC |
| <a id="ia-020109"></a>[IA-020109](Definitions/IA-020109/ia_definition.md) | 回復対象 | 採用 | UI、SPEC |
| <a id="ia-020110"></a>[IA-020110](Definitions/IA-020110/ia_definition.md) | 回復の経過 | 採用 | UI、SPEC |
| <a id="ia-020111"></a>[IA-020111](Definitions/IA-020111/ia_definition.md) | 実行環境 | 採用 | UI、SPEC |
| <a id="ia-020112"></a>[IA-020112](Definitions/IA-020112/ia_definition.md) | 実行環境の構成 | 採用 | UI、SPEC |
| <a id="ia-020113"></a>[IA-020113](Definitions/IA-020113/ia_definition.md) | 機能の確認 | 採用 | UI、SPEC |
| <a id="ia-020114"></a>[IA-020114](Definitions/IA-020114/ia_definition.md) | AIの選定 | 採用 | UI、SPEC |
| <a id="ia-020115"></a>[IA-020115](Definitions/IA-020115/ia_definition.md) | AIの候補 | 採用 | UI、SPEC |
| <a id="ia-020116"></a>[IA-020116](Definitions/IA-020116/ia_definition.md) | AIの適用判断 | 採用 | UI、SPEC |
| <a id="ia-020117"></a>[IA-020117](Definitions/IA-020117/ia_definition.md) | 設定項目の指定 | 採用 | UI、SPEC |
| <a id="ia-020118"></a>[IA-020118](Definitions/IA-020118/ia_definition.md) | AIの構成 | 採用 | UI、SPEC |
| <a id="ia-020119"></a>[IA-020119](Definitions/IA-020119/ia_definition.md) | 推論設定 | 採用 | UI、SPEC |
| <a id="ia-020120"></a>[IA-020120](Definitions/IA-020120/ia_definition.md) | 障害の影響 | 採用 | UI、SPEC |
| <a id="ia-020121"></a>[IA-020121](Definitions/IA-020121/ia_definition.md) | 障害の発生点 | 採用 | UI、SPEC |
| <a id="ia-020122"></a>[IA-020122](Definitions/IA-020122/ia_definition.md) | 仕事別の障害影響 | 採用 | UI、SPEC |
| <a id="ia-020123"></a>[IA-020123](Definitions/IA-020123/ia_definition.md) | 利用者 | 採用 | UI、SPEC |
| <a id="ia-020124"></a>[IA-020124](Definitions/IA-020124/ia_definition.md) | 本人の登録 | 採用 | UI、SPEC |
| <a id="ia-020125"></a>[IA-020125](Definitions/IA-020125/ia_definition.md) | 共有環境の役割 | 採用 | UI、SPEC |
| <a id="ia-020126"></a>[IA-020126](Definitions/IA-020126/ia_definition.md) | 外部の本人確認先 | 採用 | UI、SPEC |
| <a id="ia-020127"></a>[IA-020127](Definitions/IA-020127/ia_definition.md) | 管理操作の確認 | 採用 | UI、SPEC |
| <a id="ia-020128"></a>[IA-020128](Definitions/IA-020128/ia_definition.md) | 共有対象 | 採用 | UI、SPEC |
| <a id="ia-020129"></a>[IA-020129](Definitions/IA-020129/ia_definition.md) | 共有先への登録 | 採用 | UI、SPEC |
| <a id="ia-020130"></a>[IA-020130](Definitions/IA-020130/ia_definition.md) | 本人ごとの利用範囲 | 採用 | UI、SPEC |
| <a id="ia-020131"></a>[IA-020131](Definitions/IA-020131/ia_definition.md) | 招待 | 採用 | UI、SPEC |
| <a id="ia-020132"></a>[IA-020132](Definitions/IA-020132/ia_definition.md) | 招待の宛先 | 採用 | UI、SPEC |
| <a id="ia-020133"></a>[IA-020133](Definitions/IA-020133/ia_definition.md) | 招待の効力 | 採用 | UI、SPEC |
| <a id="ia-020134"></a>[IA-020134](Definitions/IA-020134/ia_definition.md) | 共有環境の管理状態 | 採用 | UI、SPEC |
| <a id="ia-020135"></a>[IA-020135](Definitions/IA-020135/ia_definition.md) | 初期設定の確認 | 採用 | UI、SPEC |
| <a id="ia-020136"></a>[IA-020136](Definitions/IA-020136/ia_definition.md) | 管理者と本人確認先の再設定 | 採用 | UI、SPEC |
| <a id="ia-020137"></a>[IA-020137](Definitions/IA-020137/ia_definition.md) | 利用資格 | 採用 | UI、SPEC |
| <a id="ia-020138"></a>[IA-020138](Definitions/IA-020138/ia_definition.md) | 接点での本人確認 | 採用 | UI、SPEC |
| <a id="ia-020139"></a>[IA-020139](Definitions/IA-020139/ia_definition.md) | 資格の有効範囲 | 採用 | UI、SPEC |
| <a id="ia-020140"></a>[IA-020140](Definitions/IA-020140/ia_definition.md) | リリース | 採用 | UI、SPEC |
| <a id="ia-020141"></a>[IA-020141](Definitions/IA-020141/ia_definition.md) | 提供する範囲 | 採用 | UI、SPEC |
| <a id="ia-020142"></a>[IA-020142](Definitions/IA-020142/ia_definition.md) | 提供結果 | 採用 | UI、SPEC |
| <a id="ia-020143"></a>[IA-020143](Definitions/IA-020143/ia_definition.md) | 依存先 | 採用 | UI、SPEC |
| <a id="ia-020144"></a>[IA-020144](Definitions/IA-020144/ia_definition.md) | 依存関係 | 採用 | UI、SPEC |
| <a id="ia-020145"></a>[IA-020145](Definitions/IA-020145/ia_definition.md) | 適用版の切替 | 採用 | UI、SPEC |
| <a id="ia-020146"></a>[IA-020146](Definitions/IA-020146/ia_definition.md) | 標準の適用 | 採用 | UI、SPEC |
| <a id="ia-020147"></a>[IA-020147](Definitions/IA-020147/ia_definition.md) | 標準の利用条件 | 採用 | UI、SPEC |
| <a id="ia-020148"></a>[IA-020148](Definitions/IA-020148/ia_definition.md) | 適用先での差異 | 採用 | UI、SPEC |
| <a id="ia-020149"></a>[IA-020149](Definitions/IA-020149/ia_definition.md) | 標準の改定 | 採用 | UI、SPEC |
| <a id="ia-020150"></a>[IA-020150](Definitions/IA-020150/ia_definition.md) | 標準改定の根拠 | 採用 | UI、SPEC |
| <a id="ia-020151"></a>[IA-020151](Definitions/IA-020151/ia_definition.md) | 標準改定の影響 | 採用 | UI、SPEC |
| <a id="ia-020152"></a>[IA-020152](Definitions/IA-020152/ia_definition.md) | 外部の反応 | 採用 | UI、SPEC |
| <a id="ia-020153"></a>[IA-020153](Definitions/IA-020153/ia_definition.md) | 公開後に確認した反応 | 採用 | UI、SPEC |
| <a id="ia-020154"></a>[IA-020154](Definitions/IA-020154/ia_definition.md) | 反応の解釈 | 採用 | UI、SPEC |
| <a id="ia-020155"></a>[IA-020155](Definitions/IA-020155/ia_definition.md) | 外部からの報告 | 採用 | UI、SPEC |
| <a id="ia-020156"></a>[IA-020156](Definitions/IA-020156/ia_definition.md) | 報告の内容 | 採用 | UI、SPEC |
| <a id="ia-020157"></a>[IA-020157](Definitions/IA-020157/ia_definition.md) | 報告への応答 | 採用 | UI、SPEC |
| <a id="ia-020158"></a>[IA-020158](Definitions/IA-020158/ia_definition.md) | 報告を受けて決めた対応 | 採用 | UI、SPEC |
| <a id="ia-020159"></a>[IA-020159](Definitions/IA-020159/ia_definition.md) | 報告に追加した材料 | 採用 | UI、SPEC |
| <a id="ia-020160"></a>[IA-020160](Definitions/IA-020160/ia_definition.md) | 共有サーバーの稼働確認 | 採用 | UI |
| <a id="ia-020161"></a>[IA-020161](Definitions/IA-020161/ia_definition.md) | サービスと仕事の利用可否 | 採用 | UI |
| <a id="ia-020162"></a>[IA-020162](Definitions/IA-020162/ia_definition.md) | 接続できないときの利用案内 | 採用 | UI |
| <a id="ia-020163"></a>[IA-020163](Definitions/IA-020163/ia_definition.md) | 受付済みの実行予定 | 採用 | UI |
| <a id="ia-020164"></a>[IA-020164](Definitions/IA-020164/ia_definition.md) | 共有環境の停止判断と結果 | 採用 | UI |
| <a id="ia-020165"></a>[IA-020165](Definitions/IA-020165/ia_definition.md) | 停止による仕事への影響 | 採用 | UI |
| <a id="ia-020166"></a>[IA-020166](Definitions/IA-020166/ia_definition.md) | 再確立の事前指定 | 採用 | UI |
| <a id="ia-020167"></a>[IA-020167](Definitions/IA-020167/ia_definition.md) | 管理責任の変更 | 採用 | UI |
| <a id="ia-020168"></a>[IA-020168](Definitions/IA-020168/ia_definition.md) | 利用終了 | 採用 | UI |
| <a id="ia-020169"></a>[IA-020169](Definitions/IA-020169/ia_definition.md) | 共有環境の移行 | 採用 | UI |
| <a id="ia-020170"></a>[IA-020170](Definitions/IA-020170/ia_definition.md) | 共有環境の廃止 | 採用 | UI |

### 状態定義

| ID | 名称 | 採否 | 移行先（承認済み） |
|---|---|---|---|
| <a id="lif-000001"></a>[LIF-000001](Definitions/LIF-000001/lif_definition.md) | 探索記録と定義 | 採用 | UI、SPEC |
| <a id="lif-000002"></a>[LIF-000002](Definitions/LIF-000002/lif_definition.md) | 次工程の正式入力 | 採用 | UI、SPEC |
| <a id="lif-020001"></a>[LIF-020001](Definitions/LIF-020001/lif_definition.md) | 判断の有効性と反映 | 採用 | UI、SPEC |
| <a id="lif-020002"></a>[LIF-020002](Definitions/LIF-020002/lif_definition.md) | 本人の同意と操作の許可 | 採用 | UI、SPEC |
| <a id="lif-020003"></a>[LIF-020003](Definitions/LIF-020003/lif_definition.md) | 設定項目の指定と反映 | 採用 | UI、SPEC |
| <a id="lif-020004"></a>[LIF-020004](Definitions/LIF-020004/lif_definition.md) | 記録の保持 | 採用 | UI、SPEC |
| <a id="lif-000003"></a>[LIF-000003](Definitions/LIF-000003/lif_definition.md) | レビュー・監査の指摘 | 採用 | UI、SPEC |
| <a id="lif-000004"></a>[LIF-000004](Definitions/LIF-000004/lif_definition.md) | 現在の品質 | 採用 | UI、SPEC |
| <a id="lif-000005"></a>[LIF-000005](Definitions/LIF-000005/lif_definition.md) | 準拠表明の可否 | 採用 | UI、SPEC |
| <a id="lif-000006"></a>[LIF-000006](Definitions/LIF-000006/lif_definition.md) | 未完了事項 | 採用 | UI、SPEC |
| <a id="lif-020005"></a>[LIF-020005](Definitions/LIF-020005/lif_definition.md) | 期限 | 採用 | UI、SPEC |
| <a id="lif-000007"></a>[LIF-000007](Definitions/LIF-000007/lif_definition.md) | 変更記録 | 採用 | UI、SPEC |
| <a id="lif-020006"></a>[LIF-020006](Definitions/LIF-020006/lif_definition.md) | 中断した操作の結果と回復 | 採用 | UI、SPEC |
| <a id="lif-000008"></a>[LIF-000008](Definitions/LIF-000008/lif_definition.md) | 提供先ごとのリリース | 採用 | UI、SPEC |
| <a id="lif-000009"></a>[LIF-000009](Definitions/LIF-000009/lif_definition.md) | 媒体ごとの公開と、反応に対応する掲載版の特定 | 採用 | UI、SPEC |
| <a id="lif-020007"></a>[LIF-020007](Definitions/LIF-020007/lif_definition.md) | 外部からの報告と回答の到達 | 採用 | UI、SPEC |
| <a id="lif-000010"></a>[LIF-000010](Definitions/LIF-000010/lif_definition.md) | 手順の版 | 採用 | UI、SPEC |
| <a id="lif-020008"></a>[LIF-020008](Definitions/LIF-020008/lif_definition.md) | 利用先ごとの標準・依存先の版 | 採用 | UI、SPEC |
| <a id="lif-020009"></a>[LIF-020009](Definitions/LIF-020009/lif_definition.md) | 会議と宿題 | 採用 | UI、SPEC |
| <a id="lif-020010"></a>[LIF-020010](Definitions/LIF-020010/lif_definition.md) | 依頼の受付と結果の受領 | 採用 | UI、SPEC |
| <a id="lif-020011"></a>[LIF-020011](Definitions/LIF-020011/lif_definition.md) | 作業・試行の進行と取消し | 採用 | UI、SPEC |
| <a id="lif-020012"></a>[LIF-020012](Definitions/LIF-020012/lif_definition.md) | 節目の達成 | 採用 | UI、SPEC |
| <a id="lif-020013"></a>[LIF-020013](Definitions/LIF-020013/lif_definition.md) | 実行記録の保存状況 | 採用 | UI、SPEC |
| <a id="lif-020014"></a>[LIF-020014](Definitions/LIF-020014/lif_definition.md) | 手元の変更と共有先への反映 | 採用 | UI、SPEC |
| <a id="lif-020015"></a>[LIF-020015](Definitions/LIF-020015/lif_definition.md) | 環境ごとの利用可否 | 採用 | UI、SPEC |
| <a id="lif-020016"></a>[LIF-020016](Definitions/LIF-020016/lif_definition.md) | 共有利用の開始と終了 | 採用 | UI、SPEC |
| <a id="lif-020017"></a>[LIF-020017](Definitions/LIF-020017/lif_definition.md) | 共有環境の稼働・利用可否と停止結果 | 採用 | UI |
| <a id="lif-020018"></a>[LIF-020018](Definitions/LIF-020018/lif_definition.md) | 共有環境の管理継続と引き渡し | 採用 | UI |

### 利用時の関連性

| ID | 名称 | 採否 | 移行先（承認済み） |
|---|---|---|---|
| <a id="rel-020001"></a>[REL-020001](Definitions/REL-020001/rel_definition.md) | 前回から残る宿題を議題に戻す | 採用 | UI、SPEC |
| <a id="rel-020002"></a>[REL-020002](Definitions/REL-020002/rel_definition.md) | 会議から今の案件の状況を知る | 採用 | UI、SPEC |
| <a id="rel-020003"></a>[REL-020003](Definitions/REL-020003/rel_definition.md) | 同じ論点を扱った会議を振り返る | 採用 | UI、SPEC |
| <a id="rel-020004"></a>[REL-020004](Definitions/REL-020004/rel_definition.md) | 論点が影響する要求・設計・変更を知る | 採用 | UI、SPEC |
| <a id="rel-020005"></a>[REL-020005](Definitions/REL-020005/rel_definition.md) | 会議当時の約束と今の宿題を照合する | 採用 | UI、SPEC |
| <a id="rel-020006"></a>[REL-020006](Definitions/REL-020006/rel_definition.md) | 宿題を進めている作業の状況を知る | 採用 | UI、SPEC |
| <a id="rel-020007"></a>[REL-020007](Definitions/REL-020007/rel_definition.md) | 宿題の遅れでどの節目が動くか見積もる | 採用 | UI、SPEC |
| <a id="rel-020008"></a>[REL-020008](Definitions/REL-020008/rel_definition.md) | 誤登録を消す前に残す仕事を見分ける | 採用 | UI、SPEC |
| <a id="rel-020009"></a>[REL-020009](Definitions/REL-020009/rel_definition.md) | 以前見送った案をもう一度検討する | 採用 | UI、SPEC |
| <a id="rel-000001"></a>[REL-000001](Definitions/REL-000001/rel_definition.md) | 変更時の判断と現在の前提を比べる | 採用 | UI、SPEC |
| <a id="rel-000002"></a>[REL-000002](Definitions/REL-000002/rel_definition.md) | 確認結果から判断の背景を知る | 採用 | UI、SPEC |
| <a id="rel-000003"></a>[REL-000003](Definitions/REL-000003/rel_definition.md) | 変更から実際に直した箇所を読む | 採用 | UI、SPEC |
| <a id="rel-020010"></a>[REL-020010](Definitions/REL-020010/rel_definition.md) | 回答で進められる範囲を確かめる | 採用 | UI、SPEC |
| <a id="rel-020011"></a>[REL-020011](Definitions/REL-020011/rel_definition.md) | 待ち時間に進められる仕事を探す | 採用 | UI、SPEC |
| <a id="rel-010001"></a>[REL-010001](Definitions/REL-010001/rel_definition.md) | 案内から現在使える規則に戻る | 採用 | UI、SPEC |
| <a id="rel-000004"></a>[REL-000004](Definitions/REL-000004/rel_definition.md) | 採用案から元の困りごとを確かめる | 採用 | UI、SPEC |
| <a id="rel-000005"></a>[REL-000005](Definitions/REL-000005/rel_definition.md) | 実装と比べるべき見本を特定する | 採用 | UI、SPEC |
| <a id="rel-000006"></a>[REL-000006](Definitions/REL-000006/rel_definition.md) | 構想のうち計画に採った部分を見分ける | 採用 | UI、SPEC |
| <a id="rel-000007"></a>[REL-000007](Definitions/REL-000007/rel_definition.md) | 次工程に渡せる版を確かめる | 採用 | UI、SPEC |
| <a id="rel-000008"></a>[REL-000008](Definitions/REL-000008/rel_definition.md) | 変更後も使える検証根拠を選ぶ | 採用 | UI、SPEC |
| <a id="rel-020012"></a>[REL-020012](Definitions/REL-020012/rel_definition.md) | 進捗の要約から停止の根拠に戻る | 採用 | UI、SPEC |
| <a id="rel-020013"></a>[REL-020013](Definitions/REL-020013/rel_definition.md) | 期限の変更前後で遅れを確かめる | 採用 | UI、SPEC |
| <a id="rel-020014"></a>[REL-020014](Definitions/REL-020014/rel_definition.md) | 保留した理由から再開の可否を調べる | 採用 | UI、SPEC |
| <a id="rel-020015"></a>[REL-020015](Definitions/REL-020015/rel_definition.md) | 比較した案件の数字を確かめる | 採用 | UI、SPEC |
| <a id="rel-020016"></a>[REL-020016](Definitions/REL-020016/rel_definition.md) | 節目で確認する作業を見分ける | 採用 | UI、SPEC |
| <a id="rel-020017"></a>[REL-020017](Definitions/REL-020017/rel_definition.md) | 完了報告から次に片付ける仕事を選ぶ | 採用 | UI、SPEC |
| <a id="rel-020018"></a>[REL-020018](Definitions/REL-020018/rel_definition.md) | 共有先で反映された版を確かめる | 採用 | UI、SPEC |
| <a id="rel-020019"></a>[REL-020019](Definitions/REL-020019/rel_definition.md) | 切断前の依頼に戻って受付を調べる | 採用 | UI、SPEC |
| <a id="rel-020020"></a>[REL-020020](Definitions/REL-020020/rel_definition.md) | 受け取った結果を今回の条件と照合する | 採用 | UI、SPEC |
| <a id="rel-020021"></a>[REL-020021](Definitions/REL-020021/rel_definition.md) | 登録の変更前に現在の許可を確かめる | 採用 | UI、SPEC |
| <a id="rel-020022"></a>[REL-020022](Definitions/REL-020022/rel_definition.md) | 以前の管理者として回復したか調べる | 採用 | UI、SPEC |
| <a id="rel-020023"></a>[REL-020023](Definitions/REL-020023/rel_definition.md) | 切替に失敗した環境を元に戻す | 採用 | UI、SPEC |
| <a id="rel-020024"></a>[REL-020024](Definitions/REL-020024/rel_definition.md) | 環境の不調時に使える代替手段を探す | 採用 | UI、SPEC |
| <a id="rel-020025"></a>[REL-020025](Definitions/REL-020025/rel_definition.md) | 清掃後も残る資源を特定する | 採用 | UI、SPEC |
| <a id="rel-020026"></a>[REL-020026](Definitions/REL-020026/rel_definition.md) | 実行事実と保存の成否を照合する | 採用 | UI、SPEC |
| <a id="rel-020027"></a>[REL-020027](Definitions/REL-020027/rel_definition.md) | 改善案の比較条件を確かめる | 採用 | UI、SPEC |
| <a id="rel-020028"></a>[REL-020028](Definitions/REL-020028/rel_definition.md) | 本人が求めた訂正・削除の範囲を確かめる | 採用 | UI、SPEC |
| <a id="rel-020029"></a>[REL-020029](Definitions/REL-020029/rel_definition.md) | 撤回した選択の反映を確かめる | 採用 | UI、SPEC |
| <a id="rel-020030"></a>[REL-020030](Definitions/REL-020030/rel_definition.md) | 外部に渡った情報と送信許可を比べる | 採用 | UI、SPEC |
| <a id="rel-020031"></a>[REL-020031](Definitions/REL-020031/rel_definition.md) | 反応があった当時の主張をたどる | 採用 | UI、SPEC |
| <a id="rel-020032"></a>[REL-020032](Definitions/REL-020032/rel_definition.md) | 外からの声を次の探索に生かす | 採用 | UI、SPEC |
| <a id="rel-020033"></a>[REL-020033](Definitions/REL-020033/rel_definition.md) | 報告への回答を提出時の内容と照合する | 採用 | UI、SPEC |
| <a id="rel-020034"></a>[REL-020034](Definitions/REL-020034/rel_definition.md) | 今回の稼働から利用を案内できる範囲を確かめる | 採用 | UI |
| <a id="rel-020035"></a>[REL-020035](Definitions/REL-020035/rel_definition.md) | 停止前の判断と停止後に残る仕事を照合する | 採用 | UI |
| <a id="rel-020036"></a>[REL-020036](Definitions/REL-020036/rel_definition.md) | 交代後に誰が管理を続けられるか確かめる | 採用 | UI |
| <a id="rel-020037"></a>[REL-020037](Definitions/REL-020037/rel_definition.md) | 切替後も移行元に残る仕事を探す | 採用 | UI |

### 情報マップ

| ID | 名称 | 採否 | 移行先（承認済み） |
|---|---|---|---|
| <a id="map-000001"></a>[MAP-000001](Definitions/MAP-000001/map_definition.md) | CRDD全体の情報体系 | 採用 | UI |
| <a id="map-000002"></a>[MAP-000002](Definitions/MAP-000002/map_definition.md) | 成果物モデル全体 | 採用 | UI |
| <a id="map-000003"></a>[MAP-000003](Definitions/MAP-000003/map_definition.md) | 規則モデル全体 | 採用 | UI |
| <a id="map-000004"></a>[MAP-000004](Definitions/MAP-000004/map_definition.md) | 業務・実行情報モデル全体 | 採用 | UI |

### 利用経路からの分析

[UX改訂版の移行承認](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)に基づき、82 UC・23 UX・8 CHを別々に分析する。要求による指定と製品が選んだ経路を区別する。

| 分析対象 | IA分析 |
|---|---|
| CH-000001 | [規則](Analysis/CH-000001/ia_analysis.md) |
| CH-000002 | [成果物・記録](Analysis/CH-000002/ia_analysis.md) |
| CH-000003 | [AI対話](Analysis/CH-000003/ia_analysis.md) |
| CH-000004 | [専用操作画面](Analysis/CH-000004/ia_analysis.md) |
| CH-000005 | [コマンド操作](Analysis/CH-000005/ia_analysis.md) |
| CH-000006 | [システム連携](Analysis/CH-000006/ia_analysis.md) |
| CH-000007 | [製品フィードバック](Analysis/CH-000007/ia_analysis.md) |
| CH-000008 | [製品情報の公開](Analysis/CH-000008/ia_analysis.md) |

### 成果と利用の流れからの分析

各UCからは成果に必要な情報を、各UXからは段階・接点をまたぐ条件をたどる。[体験マップ](../02_UX/03_Journey_Map.md#利用チャネルの全体像)の逆引きと上の経路別分析を照合する。

宿題ごとの報告と確認（[UX-000111](Analysis/UX-000111/ia_analysis.md#情報設計への反映)）は[IA-020073 進捗報告に対する依頼者の確認](Definitions/IA-020073/ia_definition.md)、本人からの依頼と箇所別の反映（[UX-000120](Analysis/UX-000120/ia_analysis.md#情報設計への反映)）は[IA-020023 本人からの訂正・削除依頼](Definitions/IA-020023/ia_definition.md)・[IA-020024 訂正・削除を求めた箇所](Definitions/IA-020024/ia_definition.md)で区別する。実際の利用で確かめる事項は各UC別分析に残す。

| 分析対象 | IA分析 |
|---|---|
| UC-000001 | [小さな着手で今ある前提と次に調べることを知る](Analysis/UC-000001/ia_analysis.md) |
| UC-000002 | [今有効な正本を一意に見つけて使う](Analysis/UC-000002/ia_analysis.md) |
| UC-000003 | [物語と構造から文書の意味を理解する](Analysis/UC-000003/ia_analysis.md) |
| UC-000004 | [困りごとから本当に解く課題を決める](Analysis/UC-000004/ia_analysis.md) |
| UC-000005 | [作ったことと問題を解いたことを分けて判断する](Analysis/UC-000005/ia_analysis.md) |
| UC-000006 | [長期の構想と採用済みの仕事を区別する](Analysis/UC-000006/ia_analysis.md) |
| UC-000007 | [現状の仕事と比べて選ぶ体験を決める](Analysis/UC-000007/ia_analysis.md) |
| UC-000008 | [判断に必要な情報の意味と関係を整理する](Analysis/UC-000008/ia_analysis.md) |
| UC-000009 | [使う側が頼れる振る舞いを例と反例から決める](Analysis/UC-000009/ia_analysis.md) |
| UC-000010 | [実装前に同じ利用条件で見本を比較して選ぶ](Analysis/UC-000010/ia_analysis.md) |
| UC-000011 | [専門的な選択肢を根拠と不確かさ付きで判断する](Analysis/UC-000011/ia_analysis.md) |
| UC-000012 | [実装した画面と選んだ見本の違いを確かめる](Analysis/UC-000012/ia_analysis.md) |
| UC-000013 | [下流で分かったことを判断の持ち主へ戻す](Analysis/UC-000013/ia_analysis.md) |
| UC-000014 | [工程の今の決定と未解決の点を把握する](Analysis/UC-000014/ia_analysis.md) |
| UC-000015 | [引き渡された根拠で次工程へ進むか判断する](Analysis/UC-000015/ia_analysis.md) |
| UC-000016 | [作り手と異なる視点で結論の妥当性を確かめる](Analysis/UC-000016/ia_analysis.md) |
| UC-000017 | [監査・是正・判断を一つの改訂版で閉じる](Analysis/UC-000017/ia_analysis.md) |
| UC-000018 | [前の工程の意図と根拠を引き継いで仕事を始める](Analysis/UC-000018/ia_analysis.md) |
| UC-000019 | [変更の影響に応じて確認と進め方を選ぶ](Analysis/UC-000019/ia_analysis.md) |
| UC-000020 | [意味レビューへ集中できる事前確認](Analysis/UC-000020/ia_analysis.md) |
| UC-000021 | [試験層と現在の保証範囲を理解して選ぶ](Analysis/UC-000021/ia_analysis.md) |
| UC-000022 | [今の版の品質と未確認の範囲を判断する](Analysis/UC-000022/ia_analysis.md) |
| UC-000023 | [作業・変更・根拠・品質を迷わず辿る](Analysis/UC-000023/ia_analysis.md) |
| UC-000024 | [後回しにした仕事を拾い上げて結果まで追う](Analysis/UC-000024/ia_analysis.md) |
| UC-000025 | [過去の推論情報と現在値を区別する](Analysis/UC-000025/ia_analysis.md) |
| UC-000026 | [リポジトリ単独で日常作業を続ける](Analysis/UC-000026/ia_analysis.md) |
| UC-000027 | [作業の目的を確かめて手元の差分を扱う](Analysis/UC-000027/ia_analysis.md) |
| UC-000028 | [入口を変えても同じ仕事を続ける](Analysis/UC-000028/ia_analysis.md) |
| UC-000029 | [確定した変更を指定した共有先へ送る](Analysis/UC-000029/ia_analysis.md) |
| UC-000030 | [プロジェクトの現在地を根拠と不完全性付きで理解する](Analysis/UC-000030/ia_analysis.md) |
| UC-000031 | [プロジェクト・リポジトリ・基点フォルダを区別して対象を選ぶ](Analysis/UC-000031/ia_analysis.md) |
| UC-000032 | [版や作業の期限を置くか決める](Analysis/UC-000032/ia_analysis.md) |
| UC-000033 | [残作業と期限から日程を見直すか判断する](Analysis/UC-000033/ia_analysis.md) |
| UC-000034 | [会議の決定候補を整理し、採否と行き先を決める](Analysis/UC-000034/ia_analysis.md) |
| UC-000035 | [会議記録と論点を登録し履歴を保って更新する](Analysis/UC-000035/ia_analysis.md) |
| UC-000036 | [会議当時の決定と現在の宿題を照合する](Analysis/UC-000036/ia_analysis.md) |
| UC-000037 | [宿題を引き受けて進み具合を報告する](Analysis/UC-000037/ia_analysis.md) |
| UC-000038 | [誤登録の影響を確認して削除する](Analysis/UC-000038/ia_analysis.md) |
| UC-000039 | [複数プロジェクトを根拠付きで比較する](Analysis/UC-000039/ia_analysis.md) |
| UC-000040 | [委任範囲と権限を理解して任せる](Analysis/UC-000040/ia_analysis.md) |
| UC-000041 | [人が決めた範囲でAIに探索・実行を任せる](Analysis/UC-000041/ia_analysis.md) |
| UC-000042 | [本当に人が決める事項をまとめて判断する](Analysis/UC-000042/ia_analysis.md) |
| UC-000043 | [目的と受入条件で節目を委ねる](Analysis/UC-000043/ia_analysis.md) |
| UC-000044 | [必要な情報を渡し結果を同じ仕事へ戻す](Analysis/UC-000044/ia_analysis.md) |
| UC-000045 | [複数のAIに分担を任せ一つの作業として完了を判断する](Analysis/UC-000045/ia_analysis.md) |
| UC-000046 | [委任中の状態と判断要否を理解する](Analysis/UC-000046/ia_analysis.md) |
| UC-000047 | [AIの「完了」の報告をそのまま判断に使う](Analysis/UC-000047/ia_analysis.md) |
| UC-000048 | [失敗後の再試行・回復を選ぶ](Analysis/UC-000048/ia_analysis.md) |
| UC-000049 | [切断後も同じ依頼へ戻る](Analysis/UC-000049/ia_analysis.md) |
| UC-000050 | [許可されたリポジトリだけを共有Serverで利用する](Analysis/UC-000050/ia_analysis.md) |
| UC-000051 | [共有環境に最初の管理者を設定する](Analysis/UC-000051/ia_analysis.md) |
| UC-000052 | [共有環境の利用者や役割、登録先を管理する](Analysis/UC-000052/ia_analysis.md) |
| UC-000053 | [既存の管理者が共有環境の管理を再開する](Analysis/UC-000053/ia_analysis.md) |
| UC-000054 | [招待された本人が共有環境の利用を始める](Analysis/UC-000054/ia_analysis.md) |
| UC-000055 | [仕事に必要な標準ツールを迷わず選ぶ](Analysis/UC-000055/ia_analysis.md) |
| UC-000056 | [候補の版を評価し、有効にするか決める](Analysis/UC-000056/ia_analysis.md) |
| UC-000057 | [AIモデル構成を安全に更新・選択する](Analysis/UC-000057/ia_analysis.md) |
| UC-000058 | [更新に失敗した環境を以前の版に戻す](Analysis/UC-000058/ia_analysis.md) |
| UC-000059 | [故障した境界と影響範囲を理解する](Analysis/UC-000059/ia_analysis.md) |
| UC-000060 | [残存資源を安全に回復・清掃する](Analysis/UC-000060/ia_analysis.md) |
| UC-000061 | [実行時データを安全に保持・清掃する](Analysis/UC-000061/ia_analysis.md) |
| UC-000062 | [実行事実を安全に記録して結果を確かめる](Analysis/UC-000062/ia_analysis.md) |
| UC-000063 | [実行事実を根拠付きで振り返る](Analysis/UC-000063/ia_analysis.md) |
| UC-000064 | [今のデータの使われ方とAIの動きを確認する](Analysis/UC-000064/ia_analysis.md) |
| UC-000065 | [自分の情報の訂正や削除を依頼する](Analysis/UC-000065/ia_analysis.md) |
| UC-000066 | [データやAIの利用許可を変更・撤回する](Analysis/UC-000066/ia_analysis.md) |
| UC-000067 | [外部に送る情報を許可した範囲にとどめる](Analysis/UC-000067/ia_analysis.md) |
| UC-000068 | [外部から得た情報を確かめ、採否を決める](Analysis/UC-000068/ia_analysis.md) |
| UC-000069 | [発信する主張を根拠と照らして原稿にまとめる](Analysis/UC-000069/ia_analysis.md) |
| UC-000070 | [公開の可否を判断し、実際の掲載内容を確認する](Analysis/UC-000070/ia_analysis.md) |
| UC-000071 | [外部の反応を結果と推測に分けて調べ直す](Analysis/UC-000071/ia_analysis.md) |
| UC-000072 | [問題や提案を報告し、元の報告への回答を確かめる](Analysis/UC-000072/ia_analysis.md) |
| UC-000073 | [外からの報告を受け取り、対応と理由を返す](Analysis/UC-000073/ia_analysis.md) |
| UC-000074 | [設定済みの共有環境を起動し、利用開始を判断する](Analysis/UC-000074/ia_analysis.md) |
| UC-000075 | [共有環境で今使えるサービスと仕事を確かめる](Analysis/UC-000075/ia_analysis.md) |
| UC-000076 | [仕事への影響を判断し、共有環境を安全に停止する](Analysis/UC-000076/ia_analysis.md) |
| UC-000077 | [管理を継続できる人に引き継ぐ](Analysis/UC-000077/ia_analysis.md) |
| UC-000078 | [緊急失効の反映を確かめる](Analysis/UC-000078/ia_analysis.md) |
| UC-000079 | [管理不能後に別人への管理責任を再確立する](Analysis/UC-000079/ia_analysis.md) |
| UC-000080 | [一人の利用を終え、残務を引き継ぐ](Analysis/UC-000080/ia_analysis.md) |
| UC-000081 | [移行先で利用を再開できる範囲を決める](Analysis/UC-000081/ia_analysis.md) |
| UC-000082 | [共有環境を廃止し、残る責任の引き渡しを確かめる](Analysis/UC-000082/ia_analysis.md) |
| UX-000101 | [必要な規則や根拠を読んで使う](Analysis/UX-000101/ia_analysis.md) |
| UX-000102 | [課題を理解し解き方を決める](Analysis/UX-000102/ia_analysis.md) |
| UX-000103 | [長期の構想と採用済みの範囲を見直す](Analysis/UX-000103/ia_analysis.md) |
| UX-000104 | [確認して次の工程へ渡す](Analysis/UX-000104/ia_analysis.md) |
| UX-000105 | [標準を変更・検証・公開する](Analysis/UX-000105/ia_analysis.md) |
| UX-000106 | [過去の判断と変更の根拠をたどる](Analysis/UX-000106/ia_analysis.md) |
| UX-000107 | [リポジトリで日常作業を進める](Analysis/UX-000107/ia_analysis.md) |
| UX-000108 | [プロジェクトの現在地を判断する](Analysis/UX-000108/ia_analysis.md) |
| UX-000109 | [期限を決めて日程の危うさを判断する](Analysis/UX-000109/ia_analysis.md) |
| UX-000110 | [後回しにした仕事を拾い結果まで追う](Analysis/UX-000110/ia_analysis.md) |
| UX-000111 | [会議を閉じ論点と宿題を引き継ぐ](Analysis/UX-000111/ia_analysis.md) |
| UX-000112 | [複数プロジェクトを比較する](Analysis/UX-000112/ia_analysis.md) |
| UX-000113 | [人が必要な判断を行う](Analysis/UX-000113/ia_analysis.md) |
| UX-000114 | [対話と構築を往復する](Analysis/UX-000114/ia_analysis.md) |
| UX-000115 | [リモートで情報と結果へ戻る](Analysis/UX-000115/ia_analysis.md) |
| UX-000116 | [共有環境を利用できる状態に保つ](Analysis/UX-000116/ia_analysis.md) |
| UX-000117 | [実行基盤を導入・更新・回復する](Analysis/UX-000117/ia_analysis.md) |
| UX-000118 | [実行の事実を記録して結果を確かめる](Analysis/UX-000118/ia_analysis.md) |
| UX-000119 | [実行結果を比べて運用を見直す](Analysis/UX-000119/ia_analysis.md) |
| UX-000120 | [データとAIの使われ方を確かめて許可を見直す](Analysis/UX-000120/ia_analysis.md) |
| UX-000121 | [外部情報を送受信する](Analysis/UX-000121/ia_analysis.md) |
| UX-000122 | [外に伝えて反応を次の検討に戻す](Analysis/UX-000122/ia_analysis.md) |
| UX-000123 | [外から報告し対応の結果を受け取る](Analysis/UX-000123/ia_analysis.md) |

## 情報利用索引

<details>
<summary>CH-000001 規則（1場面）</summary>

**CH-000001 ／ UC-000002 ／ 組A ／ UX-000101/K001 ／ AI ／ 指定なし**　現行の規則を特定する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ。参照元の版と箇所を組にして解決する |
| [IA-000011 ↗](#ia-000011) 案内と参照先 | 型 | 直接利用 | 参照 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-000124 ↗](#ia-000124) 作業手順 | 型 | 直接利用 | 参照 | LIF-000010/K001 | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-010001 ↗](#ia-010001) 基本理念 | 型 | 適用 | 参照 | — | 基本理念を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010016 ↗](#ia-010016) 規則の運用原則 | 型 | 適用 | 参照 | — | 規則の運用原則を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010017 ↗](#ia-010017) 規範の効力 | 型 | 適用 | 参照 | — | 規範の効力を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010019 ↗](#ia-010019) 適用の判定基準 | 型 | 適用 | 参照 | — | 適用の判定基準を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010020 ↗](#ia-010020) 規則の併用と競合 | 型 | 適用 | 参照 | — | 規則の併用と競合を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010243 ↗](#ia-010243) 標準と補足の識別基準 | 型 | 適用 | 参照 | — | 標準と補足の識別基準を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010246 ↗](#ia-010246) 適用版の識別基準 | 型 | 適用 | 参照 | — | 適用版の識別基準を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010255 ↗](#ia-010255) 標準の改定と発行 | 型 | 適用 | 参照 | — | 標準の改定と発行を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 内部利用 | 参照 | LIF-020008/K001 | 適用範囲の判定。全文表示の指示ではない。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 適用 | 参照 | — | 適用範囲の判定。全文表示の指示ではない。 |

</details>

<details>
<summary>CH-000002 成果物・記録（71場面）</summary>

**CH-000002 ／ UC-000001 ／ 組B ／ UX-000101/K003 ／ 人・AI ／ 指定なし**　規則を開くかAIに手掛かりを尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000011 ↗](#ia-000011) 案内と参照先 | 型 | 直接利用 | 参照 | — | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |
| [IA-000016 ↗](#ia-000016) 探索記録 | 型 | 直接利用 | 参照 | LIF-000001/K001 | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |
| [IA-000124 ↗](#ia-000124) 作業手順 | 型 | 直接利用 | 参照 | LIF-000010/K001 | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |
| [IA-010016 ↗](#ia-010016) 規則の運用原則 | 型 | 直接利用 | 参照 | — | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |
| [IA-010239 ↗](#ia-010239) 標準の導入 | 型 | 適用 | 参照 | — | 標準の導入を「規則を開くかAIに手掛かりを尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010240 ↗](#ia-010240) 導入範囲の設定基準 | 型 | 適用 | 参照 | — | 導入範囲の設定基準を「規則を開くかAIに手掛かりを尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010244 ↗](#ia-010244) 導入開始の判定基準 | 型 | 適用 | 参照 | — | 導入開始の判定基準を「規則を開くかAIに手掛かりを尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 案内を読んだだけで導入・利用可能とはしない |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照 | LIF-020008/K001 | 案内を読んだだけで導入・利用可能とはしない |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |

**CH-000002 ／ UC-000002 ／ 組A ／ UX-000101/K002 ／ 人・AI ／ 指定なし**　現行の規則を特定する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ。参照元の版と箇所を組にして解決する |
| [IA-000011 ↗](#ia-000011) 案内と参照先 | 型 | 直接利用 | 参照 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-000124 ↗](#ia-000124) 作業手順 | 型 | 直接利用 | 参照 | LIF-000010/K001 | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-010016 ↗](#ia-010016) 規則の運用原則 | 型 | 直接利用 | 参照 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-010017 ↗](#ia-010017) 規範の効力 | 型 | 適用 | 参照 | — | 規範の効力を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010019 ↗](#ia-010019) 適用の判定基準 | 型 | 適用 | 参照 | — | 適用の判定基準を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010243 ↗](#ia-010243) 標準と補足の識別基準 | 型 | 適用 | 参照 | — | 標準と補足の識別基準を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010246 ↗](#ia-010246) 適用版の識別基準 | 型 | 適用 | 参照 | — | 適用版の識別基準を「現行の規則を特定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010255 ↗](#ia-010255) 標準の改定と発行 | 型 | 直接利用 | 参照 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 内部利用 | 参照 | LIF-020008/K001 | 過去の有効範囲は残す。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照・更新 | — | 現行の版と適用先を照合。発行条件は標準改定を扱う場合だけ 過去の有効範囲は残す。 |

関連性：[REL-010001 ↗](#rel-010001) 初めて使う人が対象を確認できる場合のみ。仕事の適用先と導入版を、参照の指定と照らす。引用当時の固定版は別に読む。

**CH-000002 ／ UC-000003 ／ 組A ／ UX-000101/K002 ／ 人・AI ／ 指定なし**　見出しと具体例を読む

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000001 ↗](#ia-000001) 成果物 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。。参照元の版と箇所を組にして解決する |
| [IA-000010 ↗](#ia-000010) 用語 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |
| [IA-000011 ↗](#ia-000011) 案内と参照先 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |
| [IA-000124 ↗](#ia-000124) 作業手順 | 型 | 直接利用 | 参照 | LIF-000010/K001 | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |
| [IA-000125 ↗](#ia-000125) 手順の一段階 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |
| [IA-010021 ↗](#ia-010021) 成果物の構成と記述 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |
| [IA-010022 ↗](#ia-010022) 用語と出所の記載基準 | 型 | 適用 | 参照 | — | 用語と出所の記載基準を「見出しと具体例を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010024 ↗](#ia-010024) 成果物の構成基準 | 型 | 適用 | 参照 | — | 成果物の構成基準を「見出しと具体例を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010025 ↗](#ia-010025) 記述の評価基準 | 型 | 適用 | 参照 | — | 記述の評価基準を「見出しと具体例を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010192 ↗](#ia-010192) 作業手順の管理 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 引用された判断の効力を読み直す場合 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |

関連性：[REL-010001 ↗](#rel-010001) 初めて使う人が対象を確認できる場合のみ。仕事の適用先と導入版を、参照の指定と照らす。引用当時の固定版は別に読む。

**CH-000002 ／ UC-000005 ／ 組A ／ UX-000102/K003 ／ 成果を確かめる人 ／ 指定なし**　当初の問題と実績を読み比べ、未解消の点を残す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000016 ↗](#ia-000016) 探索記録 | 型 | 直接利用 | 参照 | LIF-000001/K001 | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000017 ↗](#ia-000017) 問題認識の確認 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000028 ↗](#ia-000028) 要求 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000029 ↗](#ia-000029) 要求条件 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000030 ↗](#ia-000030) 探索台帳 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000031 ↗](#ia-000031) 要求台帳 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000103 ↗](#ia-000103) 検証項目の観測 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 品質の成立と課題の解消は別 |
| [IA-000110 ↗](#ia-000110) 検証義務ごとの進み具合 | 型 | 直接利用 | 参照 | LIF-000004/K002 | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-010117 ↗](#ia-010117) 要求範囲の決定基準 | 型 | 適用 | 参照 | — | 要求範囲の決定基準を「当初の問題と実績を読み比べ、未解消の点を残す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010178 ↗](#ia-010178) 検証根拠の有効性基準 | 型 | 適用 | 参照 | — | 検証根拠の有効性基準を「当初の問題と実績を読み比べ、未解消の点を残す」の判断に用いる。適用条件を満たす場合に限る |

関連性：[REL-000004 ↗](#rel-000004) 探索担当が対象を確認できる場合のみ。要求の探索元と当事者の観察を照合する。案が実現できても問題が解けた証拠にはしない。

**CH-000002 ／ UC-000005 ／ 組A ／ UX-000102/K008 ／ 成果を確かめる人 ／ 指定なし**　当初の問題と実績を読み比べ、未解消の点を残す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000029 ↗](#ia-000029) 要求条件 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000082 ↗](#ia-000082) 見本の比較 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000088 ↗](#ia-000088) 検証した実装と設定 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000101 ↗](#ia-000101) 検証手順 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000103 ↗](#ia-000103) 検証項目の観測 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000105 ↗](#ia-000105) 検証項目の判定 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 品質の成立と課題の解消は別 |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-010117 ↗](#ia-010117) 要求範囲の決定基準 | 型 | 適用 | 参照 | — | 要求範囲の決定基準を「当初の問題と実績を読み比べ、未解消の点を残す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010178 ↗](#ia-010178) 検証根拠の有効性基準 | 型 | 適用 | 参照 | — | 検証根拠の有効性基準を「当初の問題と実績を読み比べ、未解消の点を残す」の判断に用いる。適用条件を満たす場合に限る |

関連性：[REL-000005 ↗](#rel-000005) 検証者が対象を確認できる場合のみ。実施回と手順から場面・状態・媒体・基準版を取り出し、検証した実装版と並べる。

**CH-000002 ／ UC-000005 ／ 組A ／ UX-000102/K009 ／ 成果を確かめる人 ／ 指定なし**　当初の問題と実績を読み比べ、未解消の点を残す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000016 ↗](#ia-000016) 探索記録 | 型 | 直接利用 | 作成 | LIF-000001/K001 | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000028 ↗](#ia-000028) 要求 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000029 ↗](#ia-000029) 要求条件 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000103 ↗](#ia-000103) 検証項目の観測 | 型 | 直接利用 | 参照 | — | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 品質の成立と課題の解消は別 |
| [IA-000110 ↗](#ia-000110) 検証義務ごとの進み具合 | 型 | 直接利用 | 参照 | LIF-000004/K002 | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |
| [IA-010117 ↗](#ia-010117) 要求範囲の決定基準 | 型 | 適用 | 参照 | — | 要求範囲の決定基準を「当初の問題と実績を読み比べ、未解消の点を残す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010178 ↗](#ia-010178) 検証根拠の有効性基準 | 型 | 適用 | 参照 | — | 検証根拠の有効性基準を「当初の問題と実績を読み比べ、未解消の点を残す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 完成を示す版と、課題が解消したと判断した事実・時点を別に記す。 |

**CH-000002 ／ UC-000006 ／ 組A ／ UX-000102/K004 ／ 計画担当者 ／ 指定なし**　構想と採用済みの範囲を記録で照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000028 ↗](#ia-000028) 要求 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000032 ↗](#ia-000032) 将来検討する候補 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000113 ↗](#ia-000113) ロードマップ | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000114 ↗](#ia-000114) ロードマップ上の目標 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000115 ↗](#ia-000115) 計画 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-010179 ↗](#ia-010179) ロードマップ管理 | 型 | 適用 | 参照 | — | ロードマップ管理を「構想と採用済みの範囲を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010180 ↗](#ia-010180) ロードマップの構成基準 | 型 | 適用 | 参照 | — | ロードマップの構成基準を「構想と採用済みの範囲を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010181 ↗](#ia-010181) 優先順位の設定基準 | 型 | 適用 | 参照 | — | 優先順位の設定基準を「構想と採用済みの範囲を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 候補の掲載・採用・節目の受入は別 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 候補の掲載・採用・節目の受入は別 |

**CH-000002 ／ UC-000006 ／ 組A ／ UX-000103/K002 ／ 計画担当者 ／ 指定なし**　構想と採用済みの範囲を記録で照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000032 ↗](#ia-000032) 将来検討する候補 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000113 ↗](#ia-000113) ロードマップ | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000114 ↗](#ia-000114) ロードマップ上の目標 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000115 ↗](#ia-000115) 計画 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-010179 ↗](#ia-010179) ロードマップ管理 | 型 | 適用 | 参照 | — | ロードマップ管理を「構想と採用済みの範囲を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010180 ↗](#ia-010180) ロードマップの構成基準 | 型 | 適用 | 参照 | — | ロードマップの構成基準を「構想と採用済みの範囲を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010181 ↗](#ia-010181) 優先順位の設定基準 | 型 | 適用 | 参照 | — | 優先順位の設定基準を「構想と採用済みの範囲を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 候補の掲載・採用・節目の受入は別 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 候補の掲載・採用・節目の受入は別 |

関連性：[REL-000006 ↗](#rel-000006) 企画担当が対象を確認できる場合のみ。同じ製品の節目と候補の採否から、採用した期間と範囲だけを計画に照合する。

**CH-000002 ／ UC-000006 ／ 組A ／ UX-000103/K003 ／ 計画担当者 ／ 指定なし**　構想と採用済みの範囲を記録で照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000032 ↗](#ia-000032) 将来検討する候補 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000113 ↗](#ia-000113) ロードマップ | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000114 ↗](#ia-000114) ロードマップ上の目標 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000115 ↗](#ia-000115) 計画 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-010179 ↗](#ia-010179) ロードマップ管理 | 型 | 適用 | 参照 | — | ロードマップ管理を「構想と採用済みの範囲を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010180 ↗](#ia-010180) ロードマップの構成基準 | 型 | 適用 | 参照 | — | ロードマップの構成基準を「構想と採用済みの範囲を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010181 ↗](#ia-010181) 優先順位の設定基準 | 型 | 適用 | 参照 | — | 優先順位の設定基準を「構想と採用済みの範囲を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 候補の掲載・採用・節目の受入は別 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 候補の掲載・採用・節目の受入は別 |

**CH-000002 ／ UC-000007 ／ 組B ／ UX-000102/K007 ／ 体験設計者 ／ 指定なし**　比較条件と選んだ体験の理由を引き渡す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000015 ↗](#ia-000015) 他工程への引き渡し条件 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。。渡す成果物の種類と承認された版に限る |
| [IA-000033 ↗](#ia-000033) 目指す利用体験 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000034 ↗](#ia-000034) 利用者像 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000035 ↗](#ia-000035) 利用場面 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000036 ↗](#ia-000036) 利用チャネル | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000037 ↗](#ia-000037) 利用手段の必要性 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000041 ↗](#ia-000041) UX分析 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000042 ↗](#ia-000042) 体験候補 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000043 ↗](#ia-000043) 要求条件と利用者が得る成果の対応 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000044 ↗](#ia-000044) 場面ごとの分析 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000045 ↗](#ia-000045) 要求で後の工程に委ねた問いの検討 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000046 ↗](#ia-000046) 未解決事項 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。。記載元の定義・分析と対象の段階を保持 |
| [IA-000047 ↗](#ia-000047) UC定義 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000048 ↗](#ia-000048) 体験の分岐 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000049 ↗](#ia-000049) 失敗からの回復 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000050 ↗](#ia-000050) UC・UX・CHの台帳 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000051 ↗](#ia-000051) 体験マップ | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000052 ↗](#ia-000052) 利用の流れ | 型 | 直接利用 | 参照 | LIF-000001/K002 | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000053 ↗](#ia-000053) 利用場面と開始段階の対応 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000054 ↗](#ia-000054) 利用の流れを構成する一段階 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000055 ↗](#ia-000055) 段階からの分岐と接続 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000056 ↗](#ia-000056) 体験品質 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。。記載元の定義・分析と対象の段階を保持 |
| [IA-000057 ↗](#ia-000057) 品質の優先判断 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000058 ↗](#ia-000058) 提供する支援 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-010104 ↗](#ia-010104) 分析と選択の記録基準 | 型 | 適用 | 参照 | — | 分析と選択の記録基準を「比較条件と選んだ体験の理由を引き渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010119 ↗](#ia-010119) 利用体験（UX） | 型 | 適用 | 参照 | — | 利用体験（UX）を「比較条件と選んだ体験の理由を引き渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010122 ↗](#ia-010122) 利用の流れの確認範囲 | 型 | 適用 | 参照 | — | 利用の流れの確認範囲を「比較条件と選んだ体験の理由を引き渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010125 ↗](#ia-010125) 体験条件の引き渡し基準 | 型 | 適用 | 参照 | — | 体験条件の引き渡し基準を「比較条件と選んだ体験の理由を引き渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |

**CH-000002 ／ UC-000008 ／ 組A ／ UX-000102/K005 ／ 情報設計者 ／ 指定なし**　定義と関係図で情報の意味を突き合わせる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000059 ↗](#ia-000059) UC別IA分析 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000060 ↗](#ia-000060) 成果に必要な情報 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000061 ↗](#ia-000061) 分析から設計への反映 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。。記載元の定義・分析と対象の段階を保持 |
| [IA-000062 ↗](#ia-000062) 情報項目の指定 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。。記載元の定義・分析と対象の段階を保持 |
| [IA-000063 ↗](#ia-000063) UX別IA分析 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000064 ↗](#ia-000064) 各段階で使う情報 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000065 ↗](#ia-000065) 利用場面ごとに開始時に確かめる情報 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000066 ↗](#ia-000066) 段階間の引き継ぎ | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000067 ↗](#ia-000067) 分岐・復帰時の情報 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000068 ↗](#ia-000068) 情報型の定義 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000069 ↗](#ia-000069) 情報型の構成項目 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000070 ↗](#ia-000070) 状態の指定 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。。記載元の定義・分析と対象の段階を保持 |
| [IA-000071 ↗](#ia-000071) 情報型の制約 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000072 ↗](#ia-000072) 情報同士の関係 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000073 ↗](#ia-000073) 利用時に必要な情報の関連性 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000074 ↗](#ia-000074) 情報マップ | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000075 ↗](#ia-000075) 状態定義 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000076 ↗](#ia-000076) 状態の意味 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000077 ↗](#ia-000077) 状態の遷移 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000078 ↗](#ia-000078) IA台帳 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000079 ↗](#ia-000079) 個別定義の台帳項目 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000145 ↗](#ia-000145) CH別IA分析 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000146 ↗](#ia-000146) 利用経路ごとに比較する仕事 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000147 ↗](#ia-000147) 経路で共通にする情報と相違点 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-000148 ↗](#ia-000148) 経路の切替時に照合する情報 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |
| [IA-010028 ↗](#ia-010028) 識別体系の基準 | 型 | 適用 | 参照 | — | 識別体系の基準を「定義と関係図で情報の意味を突き合わせる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010126 ↗](#ia-010126) 情報設計（IA） | 型 | 適用 | 参照 | — | 情報設計（IA）を「定義と関係図で情報の意味を突き合わせる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010127 ↗](#ia-010127) 情報の構造化基準 | 型 | 適用 | 参照 | — | 情報の構造化基準を「定義と関係図で情報の意味を突き合わせる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010128 ↗](#ia-010128) 情報の可視性の判断基準 | 型 | 適用 | 参照 | — | 情報の可視性の判断基準を「定義と関係図で情報の意味を突き合わせる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010130 ↗](#ia-010130) 情報の探索基準 | 型 | 適用 | 参照 | — | 情報の探索基準を「定義と関係図で情報の意味を突き合わせる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010131 ↗](#ia-010131) 情報設計の引き渡し基準 | 型 | 適用 | 参照 | — | 情報設計の引き渡し基準を「定義と関係図で情報の意味を突き合わせる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 根拠更新後は決定の効力を再確認 |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 項目の定義とその値の例を区別し、同じ項目を指す識別子を保つ。 |

**CH-000002 ／ UC-000009 ／ 組A ／ UX-000102/K005 ／ 仕様を決める人 ／ 指定なし**　成功・失敗・取消の例を仕様と照らす

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000080 ↗](#ia-000080) 操作と表現の定義 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 振る舞いの保証範囲と対象外を同じ版の仕様から確かめる。 |
| [IA-000084 ↗](#ia-000084) 操作と振る舞いの対応 | 型 | 直接利用 | 参照 | — | 振る舞いの保証範囲と対象外を同じ版の仕様から確かめる。 |
| [IA-000085 ↗](#ia-000085) 振る舞いの定義 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 振る舞いの保証範囲と対象外を同じ版の仕様から確かめる。 |
| [IA-000086 ↗](#ia-000086) 個別の振る舞い | 型 | 直接利用 | 参照 | — | 振る舞いの保証範囲と対象外を同じ版の仕様から確かめる。 |
| [IA-000087 ↗](#ia-000087) 基本設計 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 振る舞いの保証範囲と対象外を同じ版の仕様から確かめる。 |
| [IA-010138 ↗](#ia-010138) 振る舞い仕様（SPEC） | 型 | 適用 | 参照 | — | 振る舞い仕様（SPEC）を「成功・失敗・取消の例を仕様と照らす」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010139 ↗](#ia-010139) 操作の受付基準 | 型 | 適用 | 参照 | — | 操作の受付基準を「成功・失敗・取消の例を仕様と照らす」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010140 ↗](#ia-010140) 状態変化の記述基準 | 型 | 適用 | 参照 | — | 状態変化の記述基準を「成功・失敗・取消の例を仕様と照らす」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010141 ↗](#ia-010141) 回復仕様の決定基準 | 型 | 適用 | 参照 | — | 回復仕様の決定基準を「成功・失敗・取消の例を仕様と照らす」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010143 ↗](#ia-010143) 受入条件の策定基準 | 型 | 適用 | 参照 | — | 受入条件の策定基準を「成功・失敗・取消の例を仕様と照らす」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010144 ↗](#ia-010144) UIとSPECの対応 | 型 | 適用 | 参照 | — | UIとSPECの対応を「成功・失敗・取消の例を仕様と照らす」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010146 ↗](#ia-010146) 操作と振る舞いの照合基準 | 型 | 適用 | 参照 | — | 操作と振る舞いの照合基準を「成功・失敗・取消の例を仕様と照らす」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 振る舞いの保証範囲と対象外を同じ版の仕様から確かめる。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 振る舞いの保証範囲と対象外を同じ版の仕様から確かめる。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 振る舞いの保証範囲と対象外を同じ版の仕様から確かめる。 |

**CH-000002 ／ UC-000010 ／ 組A ／ UX-000102/K006 ／ 見本を選ぶ人 ／ 指定なし**　見本と比較条件を読み、設計意図との差を記す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000080 ↗](#ia-000080) 操作と表現の定義 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |
| [IA-000081 ↗](#ia-000081) 接点別の表現 | 型 | 直接利用 | 参照 | — | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |
| [IA-000082 ↗](#ia-000082) 見本の比較 | 型 | 直接利用 | 参照 | — | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |
| [IA-010132 ↗](#ia-010132) 操作と表現（UI） | 型 | 適用 | 参照 | — | 操作と表現（UI）を「見本と比較条件を読み、設計意図との差を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010133 ↗](#ia-010133) 表示の判別基準 | 型 | 適用 | 参照 | — | 表示の判別基準を「見本と比較条件を読み、設計意図との差を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010135 ↗](#ia-010135) 見本との比較基準 | 型 | 適用 | 参照 | — | 見本との比較基準を「見本と比較条件を読み、設計意図との差を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 前提が変わった見本の選択を再確認 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 作成 | LIF-000003/K001 | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |

**CH-000002 ／ UC-000010 ／ 組A ／ UX-000122/K002 ／ 見本を選ぶ人 ／ 指定なし**　見本と比較条件を読み、設計意図との差を記す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000080 ↗](#ia-000080) 操作と表現の定義 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |
| [IA-000081 ↗](#ia-000081) 接点別の表現 | 型 | 直接利用 | 参照 | — | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |
| [IA-000082 ↗](#ia-000082) 見本の比較 | 型 | 直接利用 | 参照 | — | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |
| [IA-000138 ↗](#ia-000138) 発信内容 | 型 | 直接利用 | 参照 | — | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |
| [IA-010132 ↗](#ia-010132) 操作と表現（UI） | 型 | 適用 | 参照 | — | 操作と表現（UI）を「見本と比較条件を読み、設計意図との差を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010133 ↗](#ia-010133) 表示の判別基準 | 型 | 適用 | 参照 | — | 表示の判別基準を「見本と比較条件を読み、設計意図との差を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010135 ↗](#ia-010135) 見本との比較基準 | 型 | 適用 | 参照 | — | 見本との比較基準を「見本と比較条件を読み、設計意図との差を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 見本の候補版と試した条件を記録し、異なる条件の結果を合算しない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 前提が変わった見本の選択を再確認 |

**CH-000002 ／ UC-000011 ／ 組B ／ UX-000102/K007 ／ 専門判断者 ／ 指定なし**　選んだ案と出典・残る疑問を記録する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000015 ↗](#ia-000015) 他工程への引き渡し条件 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。。渡す成果物の種類と承認された版に限る |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-000126 ↗](#ia-000126) 再利用する手法 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-010012 ↗](#ia-010012) 提案前の調査範囲 | 型 | 適用 | 参照 | — | 提案前の調査範囲を「選んだ案と出典・残る疑問を記録する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010013 ↗](#ia-010013) 代替案の比較基準 | 型 | 適用 | 参照 | — | 代替案の比較基準を「選んだ案と出典・残る疑問を記録する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010014 ↗](#ia-010014) 提案の再検討基準 | 型 | 適用 | 参照 | — | 提案の再検討基準を「選んだ案と出典・残る疑問を記録する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010032 ↗](#ia-010032) 判断の継承 | 型 | 適用 | 参照 | — | 判断の継承を「選んだ案と出典・残る疑問を記録する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「選んだ案と出典・残る疑問を記録する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010064 ↗](#ia-010064) スキル（Skill）の再利用 | 型 | 適用 | 参照 | — | スキル（Skill）の再利用を「選んだ案と出典・残る疑問を記録する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010066 ↗](#ia-010066) 手法の適用範囲 | 型 | 適用 | 参照 | — | 手法の適用範囲を「選んだ案と出典・残る疑問を記録する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 作成 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照・作成 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 新事実に基づく採否の再評価 |

**CH-000002 ／ UC-000012 ／ 組A ／ UX-000102/K008 ／ 検証担当者 ／ 指定なし**　見本と実装の版を照合し、差を担当者に返す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000082 ↗](#ia-000082) 見本の比較 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000088 ↗](#ia-000088) 検証した実装と設定 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000101 ↗](#ia-000101) 検証手順 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000103 ↗](#ia-000103) 検証項目の観測 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000105 ↗](#ia-000105) 検証項目の判定 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000110 ↗](#ia-000110) 検証義務ごとの進み具合 | 型 | 直接利用 | 参照 | LIF-000004/K002 | 照合の実施と証拠の有効性は別 |
| [IA-010135 ↗](#ia-010135) 見本との比較基準 | 型 | 適用 | 参照 | — | 見本との比較基準を「見本と実装の版を照合し、差を担当者に返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「見本と実装の版を照合し、差を担当者に返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 作成 | LIF-000003/K001 | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |

関連性：[REL-000005 ↗](#rel-000005) 検証者が対象を確認できる場合のみ。実施回と手順から場面・状態・媒体・基準版を取り出し、検証した実装版と並べる。

**CH-000002 ／ UC-000012 ／ 組A ／ UX-000102/K009 ／ 検証担当者 ／ 指定なし**　見本と実装の版を照合し、差を担当者に返す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000082 ↗](#ia-000082) 見本の比較 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000088 ↗](#ia-000088) 検証した実装と設定 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000101 ↗](#ia-000101) 検証手順 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000103 ↗](#ia-000103) 検証項目の観測 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000105 ↗](#ia-000105) 検証項目の判定 | 型 | 直接利用 | 参照 | — | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |
| [IA-000110 ↗](#ia-000110) 検証義務ごとの進み具合 | 型 | 直接利用 | 参照 | LIF-000004/K002 | 照合の実施と証拠の有効性は別 |
| [IA-010135 ↗](#ia-010135) 見本との比較基準 | 型 | 適用 | 参照 | — | 見本との比較基準を「見本と実装の版を照合し、差を担当者に返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「見本と実装の版を照合し、差を担当者に返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 作成 | LIF-000003/K001 | 基準にした見本と実装した版を対で保持し、差の未確認を一致にしない。 |

**CH-000002 ／ UC-000013 ／ 組A ／ UX-000104/K011 ／ 人・AI ／ 指定なし**　根拠を上流へ差し戻す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000008 ↗](#ia-000008) 参照する成果物と箇所 | 型 | 直接利用 | 参照 | — | 下流で見つけた差に当時の上流版と戻す条件を添え、修正済みとは扱わない。 |
| [IA-000009 ↗](#ia-000009) どの改訂版を参照するか | 型 | 直接利用 | 参照 | — | 下流で見つけた差に当時の上流版と戻す条件を添え、修正済みとは扱わない。 |
| [IA-010031 ↗](#ia-010031) 改定中の参照基準 | 型 | 適用 | 参照 | — | 改定中の参照基準を「根拠を上流へ差し戻す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010032 ↗](#ia-010032) 判断の継承 | 型 | 適用 | 参照 | — | 判断の継承を「根拠を上流へ差し戻す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010036 ↗](#ia-010036) 判断の参照先 | 型 | 適用 | 参照 | — | 判断の参照先を「根拠を上流へ差し戻す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010148 ↗](#ia-010148) 操作と振る舞いが合わない場合の対応基準 | 型 | 適用 | 参照 | — | 操作と振る舞いが合わない場合の対応基準を「根拠を上流へ差し戻す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 下流で見つけた差に当時の上流版と戻す条件を添え、修正済みとは扱わない。 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 下流で見つけた差に当時の上流版と戻す条件を添え、修正済みとは扱わない。 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 下流で見つけた差に当時の上流版と戻す条件を添え、修正済みとは扱わない。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 下流で見つけた差に当時の上流版と戻す条件を添え、修正済みとは扱わない。 |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 参照 | — | 下流で見つけた差に当時の上流版と戻す条件を添え、修正済みとは扱わない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 下流で見つけた差に当時の上流版と戻す条件を添え、修正済みとは扱わない。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 下流で見つけた差に当時の上流版と戻す条件を添え、修正済みとは扱わない。 |

関連性：[REL-000001 ↗](#rel-000001) 判断を見直す人が対象を確認できる場合のみ。同じ問いの回答順と適用先を固定し、決定当時に使えた根拠と後から得た事実を分ける。

**CH-000002 ／ UC-000013 ／ 組A ／ UX-000106/K004 ／ 人・AI ／ 指定なし**　根拠を上流へ差し戻す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 再判断は元の決定権限者に返す |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 同じ問いで以前見送った案と前提の変化を判断者に返す。判断の上書きや採用ではない |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 同じ問いで以前見送った案と前提の変化を判断者に返す。判断の上書きや採用ではない |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 同じ問いで以前見送った案と前提の変化を判断者に返す。判断の上書きや採用ではない |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 同じ問いで以前見送った案と前提の変化を判断者に返す。判断の上書きや採用ではない |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 参照 | — | 同じ問いで以前見送った案と前提の変化を判断者に返す。判断の上書きや採用ではない |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 同じ問いで以前見送った案と前提の変化を判断者に返す。判断の上書きや採用ではない |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 同じ問いで以前見送った案と前提の変化を判断者に返す。判断の上書きや採用ではない |

関連性：[REL-020009 ↗](#rel-020009) 見送り時の根拠と変わった前提を同じ問いの判断者へ返す場合のみ。差し戻しで再採用とはしない。

**CH-000002 ／ UC-000014 ／ 組B ／ UX-000104/K001 ／ 人・AI ／ 指定なし**　工程の現在地を読む・尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000004 ↗](#ia-000004) 安定コンテキストID | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000005 ↗](#ia-000005) 工程固有の識別子 | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000006 ↗](#ia-000006) ローカルキー（ローカルID） | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000012 ↗](#ia-000012) 工程の成果物一覧 | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000013 ↗](#ia-000013) 成果物の案内 | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000079 ↗](#ia-000079) 個別定義の台帳項目 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 成果物の採否と工程完了は別 |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-010102 ↗](#ia-010102) 工程共通の開始条件と成果の定義 | 型 | 適用 | 参照 | — | 工程共通の開始条件と成果の定義を「工程の現在地を読む・尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010103 ↗](#ia-010103) 工程の入力基準 | 型 | 適用 | 参照 | — | 工程の入力基準を「工程の現在地を読む・尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010105 ↗](#ia-010105) 工程別の成果物要件 | 型 | 適用 | 参照 | — | 工程別の成果物要件を「工程の現在地を読む・尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |

**CH-000002 ／ UC-000015 ／ 組B ／ UX-000104/K004 ／ 人・AI ／ 指定なし**　移行の根拠を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000014 ↗](#ia-000014) 次の工程への引き渡し記録 | 型 | 直接利用 | 参照 | LIF-000002/K001 | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000015 ↗](#ia-000015) 他工程への引き渡し条件 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。。渡す成果物の種類と承認された版に限る |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000092 ↗](#ia-000092) 確認の前提 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-010030 ↗](#ia-010030) 採否の管理基準 | 型 | 適用 | 参照 | — | 採否の管理基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010072 ↗](#ia-010072) レビューや監査の選び方 | 型 | 適用 | 参照 | — | レビューや監査の選び方を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010076 ↗](#ia-010076) 対象と版の固定基準 | 型 | 適用 | 参照 | — | 対象と版の固定基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010106 ↗](#ia-010106) 工程別の評価基準 | 型 | 適用 | 参照 | — | 工程別の評価基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010107 ↗](#ia-010107) 工程成果の採否 | 型 | 適用 | 参照 | — | 工程成果の採否を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010108 ↗](#ia-010108) 工程共通の移行判断 | 型 | 適用 | 参照 | — | 工程共通の移行判断を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010110 ↗](#ia-010110) 通常の移行基準 | 型 | 適用 | 参照 | — | 通常の移行基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010111 ↗](#ia-010111) 移行の決定基準 | 型 | 適用 | 参照 | — | 移行の決定基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |

**CH-000002 ／ UC-000015 ／ 組B ／ UX-000104/K007 ／ 人・AI ／ 指定なし**　移行の根拠を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000014 ↗](#ia-000014) 次の工程への引き渡し記録 | 型 | 直接利用 | 参照 | LIF-000002/K001 | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000015 ↗](#ia-000015) 他工程への引き渡し条件 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。。渡す成果物の種類と承認された版に限る |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000092 ↗](#ia-000092) 確認の前提 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-010030 ↗](#ia-010030) 採否の管理基準 | 型 | 適用 | 参照 | — | 採否の管理基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010072 ↗](#ia-010072) レビューや監査の選び方 | 型 | 適用 | 参照 | — | レビューや監査の選び方を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010076 ↗](#ia-010076) 対象と版の固定基準 | 型 | 適用 | 参照 | — | 対象と版の固定基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010106 ↗](#ia-010106) 工程別の評価基準 | 型 | 適用 | 参照 | — | 工程別の評価基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010107 ↗](#ia-010107) 工程成果の採否 | 型 | 適用 | 参照 | — | 工程成果の採否を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010108 ↗](#ia-010108) 工程共通の移行判断 | 型 | 適用 | 参照 | — | 工程共通の移行判断を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010110 ↗](#ia-010110) 通常の移行基準 | 型 | 適用 | 参照 | — | 通常の移行基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010111 ↗](#ia-010111) 移行の決定基準 | 型 | 適用 | 参照 | — | 移行の決定基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |

関連性：[REL-000002 ↗](#rel-000002) 確認結果を受け取った人が対象を確認できる場合のみ。確認結果を使った変更から、その変更を採った論点を逆引きする。対象版と確認範囲が重なるものだけを示す。 ／ [REL-000007 ↗](#rel-000007) 受け手が対象を確認できる場合のみ。成果物・改訂版・受け手・範囲を合わせ、内容の採否と移行判断を別に確かめる。

**CH-000002 ／ UC-000016 ／ 組A ／ UX-000104/K005 ／ 独立確認者 ／ 指定なし**　作成者とは独立に対象版を読み、指摘を返す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-000092 ↗](#ia-000092) 確認の前提 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-000093 ↗](#ia-000093) 確認結果の判定 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-000094 ↗](#ia-000094) 指摘と再確認 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-010071 ↗](#ia-010071) レビュー・監査の共通原則 | 型 | 適用 | 参照 | — | レビュー・監査の共通原則を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010074 ↗](#ia-010074) 確認者の適格性 | 型 | 適用 | 参照 | — | 確認者の適格性を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010075 ↗](#ia-010075) 作業中の独立確認 | 型 | 適用 | 参照 | — | 作業中の独立確認を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010078 ↗](#ia-010078) 工程レビュー | 型 | 適用 | 参照 | — | 工程レビューを「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010079 ↗](#ia-010079) 工程レビューの対象 | 型 | 適用 | 参照 | — | 工程レビューの対象を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010080 ↗](#ia-010080) 工程ごとの目的を満たしたかの確認 | 型 | 適用 | 参照 | — | 工程ごとの目的を満たしたかの確認を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010081 ↗](#ia-010081) 網羅性の評価 | 型 | 適用 | 参照 | — | 網羅性の評価を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010087 ↗](#ia-010087) 責務の監査基準 | 型 | 適用 | 参照 | — | 責務の監査基準を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010093 ↗](#ia-010093) 不足・影響監査 | 型 | 適用 | 参照 | — | 不足・影響監査を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010094 ↗](#ia-010094) 不足の探索基準 | 型 | 適用 | 参照 | — | 不足の探索基準を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 作成 | LIF-000003/K001 | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-020017 ↗](#ia-020017) 指摘の根拠 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |

**CH-000002 ／ UC-000016 ／ 組A ／ UX-000104/K010 ／ 独立確認者 ／ 指定なし**　作成者とは独立に対象版を読み、指摘を返す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-000092 ↗](#ia-000092) 確認の前提 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-000093 ↗](#ia-000093) 確認結果の判定 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-000094 ↗](#ia-000094) 指摘と再確認 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-010071 ↗](#ia-010071) レビュー・監査の共通原則 | 型 | 適用 | 参照 | — | レビュー・監査の共通原則を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010074 ↗](#ia-010074) 確認者の適格性 | 型 | 適用 | 参照 | — | 確認者の適格性を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010075 ↗](#ia-010075) 作業中の独立確認 | 型 | 適用 | 参照 | — | 作業中の独立確認を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010078 ↗](#ia-010078) 工程レビュー | 型 | 適用 | 参照 | — | 工程レビューを「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010079 ↗](#ia-010079) 工程レビューの対象 | 型 | 適用 | 参照 | — | 工程レビューの対象を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010080 ↗](#ia-010080) 工程ごとの目的を満たしたかの確認 | 型 | 適用 | 参照 | — | 工程ごとの目的を満たしたかの確認を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010081 ↗](#ia-010081) 網羅性の評価 | 型 | 適用 | 参照 | — | 網羅性の評価を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010087 ↗](#ia-010087) 責務の監査基準 | 型 | 適用 | 参照 | — | 責務の監査基準を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010093 ↗](#ia-010093) 不足・影響監査 | 型 | 適用 | 参照 | — | 不足・影響監査を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010094 ↗](#ia-010094) 不足の探索基準 | 型 | 適用 | 参照 | — | 不足の探索基準を「作成者とは独立に対象版を読み、指摘を返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 作成 | LIF-000003/K001 | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |
| [IA-020017 ↗](#ia-020017) 指摘の根拠 | 型 | 直接利用 | 参照 | — | 独立確認者が読んだ版と作成者の自己点検を混ぜない。 |

**CH-000002 ／ UC-000017 ／ 組A ／ UX-000104/K006 ／ 監査担当者 ／ 指定なし**　同じ版の全結果と是正後の確認を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000090 ↗](#ia-000090) 是正方針の調整 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000094 ↗](#ia-000094) 指摘と再確認 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-010077 ↗](#ia-010077) 監査の例外と停止 | 型 | 適用 | 参照 | — | 監査の例外と停止を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010097 ↗](#ia-010097) 影響先ごとの対応の確認 | 型 | 適用 | 参照 | — | 影響先ごとの対応の確認を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010098 ↗](#ia-010098) 指摘管理 | 型 | 適用 | 参照 | — | 指摘管理を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010099 ↗](#ia-010099) 指摘の分析基準 | 型 | 適用 | 参照 | — | 指摘の分析基準を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010100 ↗](#ia-010100) 是正方針の統合 | 型 | 適用 | 参照 | — | 是正方針の統合を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010101 ↗](#ia-010101) 是正後の再確認 | 型 | 適用 | 参照 | — | 是正後の再確認を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |

**CH-000002 ／ UC-000017 ／ 組A ／ UX-000104/K010 ／ 監査担当者 ／ 指定なし**　同じ版の全結果と是正後の確認を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000090 ↗](#ia-000090) 是正方針の調整 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000094 ↗](#ia-000094) 指摘と再確認 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-010077 ↗](#ia-010077) 監査の例外と停止 | 型 | 適用 | 参照 | — | 監査の例外と停止を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010097 ↗](#ia-010097) 影響先ごとの対応の確認 | 型 | 適用 | 参照 | — | 影響先ごとの対応の確認を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010098 ↗](#ia-010098) 指摘管理 | 型 | 適用 | 参照 | — | 指摘管理を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010099 ↗](#ia-010099) 指摘の分析基準 | 型 | 適用 | 参照 | — | 指摘の分析基準を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010100 ↗](#ia-010100) 是正方針の統合 | 型 | 適用 | 参照 | — | 是正方針の統合を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010101 ↗](#ia-010101) 是正後の再確認 | 型 | 適用 | 参照 | — | 是正後の再確認を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |

**CH-000002 ／ UC-000017 ／ 組A ／ UX-000105/K005 ／ 監査担当者 ／ 指定なし**　同じ版の全結果と是正後の確認を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000090 ↗](#ia-000090) 是正方針の調整 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000094 ↗](#ia-000094) 指摘と再確認 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000103 ↗](#ia-000103) 検証項目の観測 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-010077 ↗](#ia-010077) 監査の例外と停止 | 型 | 適用 | 参照 | — | 監査の例外と停止を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010097 ↗](#ia-010097) 影響先ごとの対応の確認 | 型 | 適用 | 参照 | — | 影響先ごとの対応の確認を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010098 ↗](#ia-010098) 指摘管理 | 型 | 適用 | 参照 | — | 指摘管理を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010099 ↗](#ia-010099) 指摘の分析基準 | 型 | 適用 | 参照 | — | 指摘の分析基準を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010100 ↗](#ia-010100) 是正方針の統合 | 型 | 適用 | 参照 | — | 是正方針の統合を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010101 ↗](#ia-010101) 是正後の再確認 | 型 | 適用 | 参照 | — | 是正後の再確認を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |

**CH-000002 ／ UC-000017 ／ 組A ／ UX-000105/K007 ／ 監査担当者 ／ 指定なし**　同じ版の全結果と是正後の確認を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000090 ↗](#ia-000090) 是正方針の調整 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000094 ↗](#ia-000094) 指摘と再確認 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-000103 ↗](#ia-000103) 検証項目の観測 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-010077 ↗](#ia-010077) 監査の例外と停止 | 型 | 適用 | 参照 | — | 監査の例外と停止を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010097 ↗](#ia-010097) 影響先ごとの対応の確認 | 型 | 適用 | 参照 | — | 影響先ごとの対応の確認を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010098 ↗](#ia-010098) 指摘管理 | 型 | 適用 | 参照 | — | 指摘管理を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010099 ↗](#ia-010099) 指摘の分析基準 | 型 | 適用 | 参照 | — | 指摘の分析基準を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010100 ↗](#ia-010100) 是正方針の統合 | 型 | 適用 | 参照 | — | 是正方針の統合を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010101 ↗](#ia-010101) 是正後の再確認 | 型 | 適用 | 参照 | — | 是正後の再確認を「同じ版の全結果と是正後の確認を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 監査で見た版、指摘、是正後の版、再確認者を対応付ける。 |

**CH-000002 ／ UC-000018 ／ 組A ／ UX-000104/K008 ／ 後続工程の担当者 ／ 指定なし**　正式な成果物から引き渡し範囲を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。。参照元の版と箇所を組にして解決する |
| [IA-000012 ↗](#ia-000012) 工程の成果物一覧 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-000014 ↗](#ia-000014) 次の工程への引き渡し記録 | 型 | 直接利用 | 参照 | LIF-000002/K001 | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-000015 ↗](#ia-000015) 他工程への引き渡し条件 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。。渡す成果物の種類と承認された版に限る |
| [IA-000087 ↗](#ia-000087) 基本設計 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-010011 ↗](#ia-010011) 引き継ぎの基準 | 型 | 適用 | 参照 | — | 引き継ぎの基準を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010082 ↗](#ia-010082) 引き渡しの照合 | 型 | 適用 | 参照 | — | 引き渡しの照合を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010108 ↗](#ia-010108) 工程共通の移行判断 | 型 | 適用 | 参照 | — | 工程共通の移行判断を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010109 ↗](#ia-010109) 工程間の引き継ぎ基準 | 型 | 適用 | 参照 | — | 工程間の引き継ぎ基準を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010112 ↗](#ia-010112) 部分移行の基準 | 型 | 適用 | 参照 | — | 部分移行の基準を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010149 ↗](#ia-010149) アーキテクチャ | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-010156 ↗](#ia-010156) 実装 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 回答があっても移行範囲は変えない |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |

**CH-000002 ／ UC-000018 ／ 組A ／ UX-000104/K009 ／ 後続工程の担当者 ／ 指定なし**　正式な成果物から引き渡し範囲を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。。参照元の版と箇所を組にして解決する |
| [IA-000012 ↗](#ia-000012) 工程の成果物一覧 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-000014 ↗](#ia-000014) 次の工程への引き渡し記録 | 型 | 直接利用 | 参照 | LIF-000002/K001 | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-000015 ↗](#ia-000015) 他工程への引き渡し条件 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。。渡す成果物の種類と承認された版に限る |
| [IA-000087 ↗](#ia-000087) 基本設計 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-010011 ↗](#ia-010011) 引き継ぎの基準 | 型 | 適用 | 参照 | — | 引き継ぎの基準を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010082 ↗](#ia-010082) 引き渡しの照合 | 型 | 適用 | 参照 | — | 引き渡しの照合を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010108 ↗](#ia-010108) 工程共通の移行判断 | 型 | 適用 | 参照 | — | 工程共通の移行判断を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010109 ↗](#ia-010109) 工程間の引き継ぎ基準 | 型 | 適用 | 参照 | — | 工程間の引き継ぎ基準を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010112 ↗](#ia-010112) 部分移行の基準 | 型 | 適用 | 参照 | — | 部分移行の基準を「正式な成果物から引き渡し範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010149 ↗](#ia-010149) アーキテクチャ | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-010156 ↗](#ia-010156) 実装 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 回答があっても移行範囲は変えない |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |

**CH-000002 ／ UC-000019 ／ 組A ／ UX-000105/K002 ／ 人・AI ／ 指定なし**　規則を改定対象として見直す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 変更対象に選んだ規則の改定案。適用中の版は維持 |
| [IA-000132 ↗](#ia-000132) 変更経路の選択と実績 | 型 | 直接利用 | 参照 | — | 変更対象に選んだ規則の改定案。適用中の版は維持 |
| [IA-000135 ↗](#ia-000135) 影響分析 | 型 | 直接利用 | 参照 | — | 変更対象に選んだ規則の改定案。適用中の版は維持 |
| [IA-000137 ↗](#ia-000137) 変更対象ごとの調査 | 型 | 直接利用 | 参照 | — | 変更対象に選んだ規則の改定案。適用中の版は維持 |
| [IA-010001 ↗](#ia-010001) 基本理念 | 型 | 直接利用 | 参照・更新 | — | 変更対象に選んだ規則の改定案。適用中の版は維持 |
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 直接利用 | 参照・更新 | — | 変更対象に選んだ規則の改定案。適用中の版は維持 |
| [IA-010026 ↗](#ia-010026) ひな型の整合基準 | 型 | 適用 | 参照 | — | ひな型の整合基準を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010029 ↗](#ia-010029) 識別体系の変更基準 | 型 | 適用 | 参照 | — | 識別体系の変更基準を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010095 ↗](#ia-010095) 影響の調査基準 | 型 | 適用 | 参照 | — | 影響の調査基準を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010096 ↗](#ia-010096) 変更が利用先に伝わったかの確認基準 | 型 | 適用 | 参照 | — | 変更が利用先に伝わったかの確認基準を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010209 ↗](#ia-010209) 変更単位の選定基準 | 型 | 適用 | 参照 | — | 変更単位の選定基準を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010210 ↗](#ia-010210) 変更経路の選定基準 | 型 | 適用 | 参照 | — | 変更経路の選定基準を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010213 ↗](#ia-010213) 変更範囲の再評価基準 | 型 | 適用 | 参照 | — | 変更範囲の再評価基準を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010251 ↗](#ia-010251) 標準化の判断 | 型 | 適用 | 参照 | — | 標準化の判断を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010255 ↗](#ia-010255) 標準の改定と発行 | 型 | 直接利用 | 参照・更新 | — | 変更対象に選んだ規則の改定案。適用中の版は維持 |
| [IA-010256 ↗](#ia-010256) 標準改定の影響確認基準 | 型 | 適用 | 参照 | — | 標準改定の影響確認基準を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010257 ↗](#ia-010257) 標準の改定に必要な承認の選び方 | 型 | 適用 | 参照 | — | 標準の改定に必要な承認の選び方を「規則を改定対象として見直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020149 ↗](#ia-020149) 標準の改定 | 型 | 直接利用 | 参照 | — | 変更対象に選んだ規則の改定案。適用中の版は維持 |
| [IA-020150 ↗](#ia-020150) 標準改定の根拠 | 型 | 直接利用 | 参照 | — | 変更対象に選んだ規則の改定案。適用中の版は維持 |
| [IA-020151 ↗](#ia-020151) 標準改定の影響 | 型 | 直接利用 | 参照 | — | 変更対象に選んだ規則の改定案。適用中の版は維持 |

**CH-000002 ／ UC-000020 ／ 組B ／ UX-000105/K003 ／ 作成者・独立確認者（人または許可されたAI） ／ 指定なし**　検査結果と確認できなかった範囲を読む

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-000092 ↗](#ia-000092) 確認の前提 | 型 | 直接利用 | 参照 | — | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-000095 ↗](#ia-000095) 準拠表明 | 型 | 直接利用 | 参照 | LIF-000005/K001 | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-010073 ↗](#ia-010073) 自己点検の基準 | 型 | 適用 | 参照 | — | 自己点検の基準を「検査結果と確認できなかった範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010083 ↗](#ia-010083) 文書監査 | 型 | 適用 | 参照 | — | 文書監査を「検査結果と確認できなかった範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010084 ↗](#ia-010084) 構造の監査基準 | 型 | 適用 | 参照 | — | 構造の監査基準を「検査結果と確認できなかった範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010085 ↗](#ia-010085) 用語の監査基準 | 型 | 適用 | 参照 | — | 用語の監査基準を「検査結果と確認できなかった範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010086 ↗](#ia-010086) 参照先と変更の反映を調べる基準 | 型 | 適用 | 参照 | — | 参照先と変更の反映を調べる基準を「検査結果と確認できなかった範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010088 ↗](#ia-010088) 確認できなかった範囲の扱い | 型 | 適用 | 参照 | — | 確認できなかった範囲の扱いを「検査結果と確認できなかった範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010089 ↗](#ia-010089) 準拠監査 | 型 | 適用 | 参照 | — | 準拠監査を「検査結果と確認できなかった範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010090 ↗](#ia-010090) 準拠の必須条件 | 型 | 適用 | 参照 | — | 準拠の必須条件を「検査結果と確認できなかった範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010091 ↗](#ia-010091) 準拠の評価基準 | 型 | 適用 | 参照 | — | 準拠の評価基準を「検査結果と確認できなかった範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-020019 ↗](#ia-020019) 指摘の影響箇所 | 型 | 直接利用 | 参照 | — | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |

**CH-000002 ／ UC-000021 ／ 組A ／ UX-000105/K004 ／ 試験を選ぶ人 ／ 指定なし**　試験の根拠を読み、追加で確かめる範囲を選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000096 ↗](#ia-000096) 品質保証の定義 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000097 ↗](#ia-000097) 検証義務 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000098 ↗](#ia-000098) 検証の設計 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000099 ↗](#ia-000099) 検証項目 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000103 ↗](#ia-000103) 検証項目の観測 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 一部の検証成功で保証を広げない |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000110 ↗](#ia-000110) 検証義務ごとの進み具合 | 型 | 直接利用 | 参照 | LIF-000004/K002 | 一部の検証成功で保証を広げない |
| [IA-000112 ↗](#ia-000112) 検証で確認した範囲 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-010157 ↗](#ia-010157) 開発者試験の範囲 | 型 | 適用 | 参照 | — | 開発者試験の範囲を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010161 ↗](#ia-010161) 検証 | 型 | 適用 | 参照 | — | 検証を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010162 ↗](#ia-010162) 検証実施の前提 | 型 | 適用 | 参照 | — | 検証実施の前提を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010164 ↗](#ia-010164) 再検証の選定基準 | 型 | 適用 | 参照 | — | 再検証の選定基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010166 ↗](#ia-010166) 品質保証の戦略と分析 | 型 | 適用 | 参照 | — | 品質保証の戦略と分析を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010167 ↗](#ia-010167) 検証の重点化基準 | 型 | 適用 | 参照 | — | 検証の重点化基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010168 ↗](#ia-010168) 検証義務の設定基準 | 型 | 適用 | 参照 | — | 検証義務の設定基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010170 ↗](#ia-010170) 品質保証の検証設計 | 型 | 適用 | 参照 | — | 品質保証の検証設計を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010171 ↗](#ia-010171) 検証手段の設計基準 | 型 | 適用 | 参照 | — | 検証手段の設計基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010172 ↗](#ia-010172) 検証判定の設計基準 | 型 | 適用 | 参照 | — | 検証判定の設計基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 試験層ごとに証拠の対象版と保証の限界を記録する。 |

**CH-000002 ／ UC-000021 ／ 組A ／ UX-000105/K005 ／ 試験を選ぶ人 ／ 指定なし**　試験の根拠を読み、追加で確かめる範囲を選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000096 ↗](#ia-000096) 品質保証の定義 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000097 ↗](#ia-000097) 検証義務 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000098 ↗](#ia-000098) 検証の設計 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000099 ↗](#ia-000099) 検証項目 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000103 ↗](#ia-000103) 検証項目の観測 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 一部の検証成功で保証を広げない |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-000110 ↗](#ia-000110) 検証義務ごとの進み具合 | 型 | 直接利用 | 参照 | LIF-000004/K002 | 一部の検証成功で保証を広げない |
| [IA-000112 ↗](#ia-000112) 検証で確認した範囲 | 型 | 直接利用 | 参照 | — | 試験層ごとに証拠の対象版と保証の限界を記録する。 |
| [IA-010157 ↗](#ia-010157) 開発者試験の範囲 | 型 | 適用 | 参照 | — | 開発者試験の範囲を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010161 ↗](#ia-010161) 検証 | 型 | 適用 | 参照 | — | 検証を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010162 ↗](#ia-010162) 検証実施の前提 | 型 | 適用 | 参照 | — | 検証実施の前提を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010164 ↗](#ia-010164) 再検証の選定基準 | 型 | 適用 | 参照 | — | 再検証の選定基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010166 ↗](#ia-010166) 品質保証の戦略と分析 | 型 | 適用 | 参照 | — | 品質保証の戦略と分析を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010167 ↗](#ia-010167) 検証の重点化基準 | 型 | 適用 | 参照 | — | 検証の重点化基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010168 ↗](#ia-010168) 検証義務の設定基準 | 型 | 適用 | 参照 | — | 検証義務の設定基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010170 ↗](#ia-010170) 品質保証の検証設計 | 型 | 適用 | 参照 | — | 品質保証の検証設計を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010171 ↗](#ia-010171) 検証手段の設計基準 | 型 | 適用 | 参照 | — | 検証手段の設計基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010172 ↗](#ia-010172) 検証判定の設計基準 | 型 | 適用 | 参照 | — | 検証判定の設計基準を「試験の根拠を読み、追加で確かめる範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 試験層ごとに証拠の対象版と保証の限界を記録する。 |

**CH-000002 ／ UC-000022 ／ 組A ／ UX-000105/K006 ／ 人・AI ／ 指定なし**　検証結果を読み直す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000097 ↗](#ia-000097) 検証義務 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000100 ↗](#ia-000100) 義務別の評価計画 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000104 ↗](#ia-000104) 検証の評価 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000106 ↗](#ia-000106) 検証義務の評価 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000107 ↗](#ia-000107) 現在の品質状態 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000111 ↗](#ia-000111) 品質指標の算出根拠 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000135 ↗](#ia-000135) 影響分析 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-010163 ↗](#ia-010163) 検証結果の判定基準 | 型 | 適用 | 参照 | — | 検証結果の判定基準を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010175 ↗](#ia-010175) 品質保証の結果と現在の品質状態 | 型 | 適用 | 参照 | — | 品質保証の結果と現在の品質状態を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010176 ↗](#ia-010176) 検証記録の対応基準 | 型 | 適用 | 参照 | — | 検証記録の対応基準を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010177 ↗](#ia-010177) 品質状態の集計基準 | 型 | 適用 | 参照 | — | 品質状態の集計基準を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010178 ↗](#ia-010178) 検証根拠の有効性基準 | 型 | 適用 | 参照 | — | 検証根拠の有効性基準を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020142 ↗](#ia-020142) 提供結果 | 型 | 直接利用 | 参照 | LIF-000008/K001 | 提供した版と検証した版を照合 |

関連性：[REL-000008 ↗](#rel-000008) 品質評価者が対象を確認できる場合のみ。変更先の版、義務の出所、検証対象版をそろえる。適用範囲外の結果は当時の証拠として残す。

**CH-000002 ／ UC-000022 ／ 組A ／ UX-000105/K008 ／ 人・AI ／ 指定なし**　検証結果を読み直す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000097 ↗](#ia-000097) 検証義務 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000100 ↗](#ia-000100) 義務別の評価計画 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000104 ↗](#ia-000104) 検証の評価 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000106 ↗](#ia-000106) 検証義務の評価 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000107 ↗](#ia-000107) 現在の品質状態 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-000111 ↗](#ia-000111) 品質指標の算出根拠 | 型 | 直接利用 | 参照 | — | 以前の検証結果を残したまま、現行版で再確認が要る根拠を区別する。 |
| [IA-010163 ↗](#ia-010163) 検証結果の判定基準 | 型 | 適用 | 参照 | — | 検証結果の判定基準を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010175 ↗](#ia-010175) 品質保証の結果と現在の品質状態 | 型 | 適用 | 参照 | — | 品質保証の結果と現在の品質状態を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010176 ↗](#ia-010176) 検証記録の対応基準 | 型 | 適用 | 参照 | — | 検証記録の対応基準を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010177 ↗](#ia-010177) 品質状態の集計基準 | 型 | 適用 | 参照 | — | 品質状態の集計基準を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010178 ↗](#ia-010178) 検証根拠の有効性基準 | 型 | 適用 | 参照 | — | 検証根拠の有効性基準を「検証結果を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020142 ↗](#ia-020142) 提供結果 | 型 | 直接利用 | 参照 | LIF-000008/K001 | 提供した版と検証した版を照合 |

**CH-000002 ／ UC-000023 ／ 組A ／ UX-000106/K001 ／ 人・AI ／ 指定なし**　作業記録から変更理由をたどる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。。参照元の版と箇所を組にして解決する |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000133 ↗](#ia-000133) 変更対象 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000134 ↗](#ia-000134) 変更の反映先 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000135 ↗](#ia-000135) 影響分析 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-010027 ↗](#ia-010027) 成果物の識別と履歴 | 型 | 適用 | 参照 | — | 成果物の識別と履歴を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010205 ↗](#ia-010205) 変更管理 | 型 | 適用 | 参照 | — | 変更管理を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010206 ↗](#ia-010206) 変更の追跡基準 | 型 | 適用 | 参照 | — | 変更の追跡基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010207 ↗](#ia-010207) 変更目的の特定基準 | 型 | 適用 | 参照 | — | 変更目的の特定基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010211 ↗](#ia-010211) 変更経緯の追跡基準 | 型 | 適用 | 参照 | — | 変更経緯の追跡基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010215 ↗](#ia-010215) 変更実績の照合基準 | 型 | 適用 | 参照 | — | 変更実績の照合基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010216 ↗](#ia-010216) 反映完了の確認基準 | 型 | 適用 | 参照 | — | 反映完了の確認基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010219 ↗](#ia-010219) リリース管理 | 型 | 適用 | 参照 | — | リリース管理を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010220 ↗](#ia-010220) 提供対象の識別基準 | 型 | 適用 | 参照 | — | 提供対象の識別基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020140 ↗](#ia-020140) リリース | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020141 ↗](#ia-020141) 提供する範囲 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020142 ↗](#ia-020142) 提供結果 | 型 | 直接利用 | 参照 | LIF-000008/K001 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |

関連性：[REL-000003 ↗](#rel-000003) 引き継いだ開発者が対象を確認できる場合のみ。変更対象の基準版と記録された差分の比較元・比較先を照合する。別の作業領域での変更は混ぜない。

**CH-000002 ／ UC-000023 ／ 組A ／ UX-000106/K003 ／ 人・AI ／ 指定なし**　作業記録から変更理由をたどる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。。参照元の版と箇所を組にして解決する |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000133 ↗](#ia-000133) 変更対象 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000134 ↗](#ia-000134) 変更の反映先 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-000135 ↗](#ia-000135) 影響分析 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-010027 ↗](#ia-010027) 成果物の識別と履歴 | 型 | 適用 | 参照 | — | 成果物の識別と履歴を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010205 ↗](#ia-010205) 変更管理 | 型 | 適用 | 参照 | — | 変更管理を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010206 ↗](#ia-010206) 変更の追跡基準 | 型 | 適用 | 参照 | — | 変更の追跡基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010207 ↗](#ia-010207) 変更目的の特定基準 | 型 | 適用 | 参照 | — | 変更目的の特定基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010211 ↗](#ia-010211) 変更経緯の追跡基準 | 型 | 適用 | 参照 | — | 変更経緯の追跡基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010215 ↗](#ia-010215) 変更実績の照合基準 | 型 | 適用 | 参照 | — | 変更実績の照合基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010216 ↗](#ia-010216) 反映完了の確認基準 | 型 | 適用 | 参照 | — | 反映完了の確認基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010219 ↗](#ia-010219) リリース管理 | 型 | 適用 | 参照 | — | リリース管理を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010220 ↗](#ia-010220) 提供対象の識別基準 | 型 | 適用 | 参照 | — | 提供対象の識別基準を「作業記録から変更理由をたどる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020140 ↗](#ia-020140) リリース | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020141 ↗](#ia-020141) 提供する範囲 | 型 | 直接利用 | 参照 | — | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |
| [IA-020142 ↗](#ia-020142) 提供結果 | 型 | 直接利用 | 参照 | LIF-000008/K001 | 変更の識別子と検証対象を保ち、提供した版から逆に引けるようにする。 |

関連性：[REL-000002 ↗](#rel-000002) 確認結果を受け取った人が対象を確認できる場合のみ。確認結果を使った変更から、その変更を採った論点を逆引きする。対象版と確認範囲が重なるものだけを示す。 ／ [REL-000008 ↗](#rel-000008) 品質評価者が対象を確認できる場合のみ。変更先の版、義務の出所、検証対象版をそろえる。適用範囲外の結果は当時の証拠として残す。 ／ [REL-020004 ↗](#rel-020004) 変更を検討する人が対象を確認できる場合のみ。議論の対象にした成果物の版と箇所を参照する。変更を採った後は変更対象の版と差を併せて読む。

**CH-000002 ／ UC-000024 ／ 組A ／ UX-000105/K009 ／ 計画担当者 ／ 指定なし**　保留理由を記し、元の記録に結果を反映する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。。参照元の版と箇所を組にして解決する |
| [IA-010182 ↗](#ia-010182) 未完了事項の追跡 | 型 | 適用 | 参照 | — | 未完了事項の追跡を「保留理由を記し、元の記録に結果を反映する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010183 ↗](#ia-010183) 未完了事項の登録基準 | 型 | 適用 | 参照 | — | 未完了事項の登録基準を「保留理由を記し、元の記録に結果を反映する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010184 ↗](#ia-010184) 採否と進行の区別 | 型 | 適用 | 参照 | — | 採否と進行の区別を「保留理由を記し、元の記録に結果を反映する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照・更新 | LIF-000006/K001 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照・作成 | LIF-000006/K002、LIF-000006/K003 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |

**CH-000002 ／ UC-000024 ／ 組A ／ UX-000110/K002 ／ 計画担当者 ／ 指定なし**　保留理由を記し、元の記録に結果を反映する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。。参照元の版と箇所を組にして解決する |
| [IA-010182 ↗](#ia-010182) 未完了事項の追跡 | 型 | 適用 | 参照 | — | 未完了事項の追跡を「保留理由を記し、元の記録に結果を反映する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010183 ↗](#ia-010183) 未完了事項の登録基準 | 型 | 適用 | 参照 | — | 未完了事項の登録基準を「保留理由を記し、元の記録に結果を反映する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010184 ↗](#ia-010184) 採否と進行の区別 | 型 | 適用 | 参照 | — | 採否と進行の区別を「保留理由を記し、元の記録に結果を反映する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照・更新 | LIF-000006/K001 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照・作成 | LIF-000006/K002、LIF-000006/K003 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |

**CH-000002 ／ UC-000024 ／ 組A ／ UX-000110/K004 ／ 計画担当者 ／ 指定なし**　保留理由を記し、元の記録に結果を反映する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。。参照元の版と箇所を組にして解決する |
| [IA-010182 ↗](#ia-010182) 未完了事項の追跡 | 型 | 適用 | 参照 | — | 未完了事項の追跡を「保留理由を記し、元の記録に結果を反映する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010185 ↗](#ia-010185) 対応の引き継ぎ基準 | 型 | 適用 | 参照 | — | 対応の引き継ぎ基準を「保留理由を記し、元の記録に結果を反映する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010186 ↗](#ia-010186) 未完了事項の終了基準 | 型 | 適用 | 参照 | — | 未完了事項の終了基準を「保留理由を記し、元の記録に結果を反映する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照・更新 | LIF-000006/K001 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照・作成 | LIF-000006/K002、LIF-000006/K003 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |

**CH-000002 ／ UC-000025 ／ 組A ／ UX-000106/K002 ／ 人・AI ／ 指定なし**　以前の推論を次の仕事へ渡す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010032 ↗](#ia-010032) 判断の継承 | 型 | 適用 | 参照 | — | 判断の継承を「以前の推論を次の仕事へ渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010033 ↗](#ia-010033) 規則と個別判断の区別 | 型 | 適用 | 参照 | — | 規則と個別判断の区別を「以前の推論を次の仕事へ渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010035 ↗](#ia-010035) 判断の再利用条件 | 型 | 適用 | 参照 | — | 判断の再利用条件を「以前の推論を次の仕事へ渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020037 ↗](#ia-020037) 参照の限界 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |

関連性：[REL-000001 ↗](#rel-000001) 判断を見直す人が対象を確認できる場合のみ。同じ問いの回答順と適用先を固定し、決定当時に使えた根拠と後から得た事実を分ける。

**CH-000002 ／ UC-000025 ／ 組A ／ UX-000106/K003 ／ 人・AI ／ 指定なし**　以前の推論を次の仕事へ渡す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。。参照元の版と箇所を組にして解決する |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-000102 ↗](#ia-000102) 検証結果 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-000108 ↗](#ia-000108) 品質の評価 | 型 | 直接利用 | 参照 | LIF-000004/K001 | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-000109 ↗](#ia-000109) 根拠の有効性 | 型 | 直接利用 | 参照 | LIF-000004/K003 | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-000133 ↗](#ia-000133) 変更対象 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-000135 ↗](#ia-000135) 影響分析 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-010032 ↗](#ia-010032) 判断の継承 | 型 | 適用 | 参照 | — | 判断の継承を「以前の推論を次の仕事へ渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010033 ↗](#ia-010033) 規則と個別判断の区別 | 型 | 適用 | 参照 | — | 規則と個別判断の区別を「以前の推論を次の仕事へ渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010035 ↗](#ia-010035) 判断の再利用条件 | 型 | 適用 | 参照 | — | 判断の再利用条件を「以前の推論を次の仕事へ渡す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020037 ↗](#ia-020037) 参照の限界 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 当時の推論の根拠と現在有効な判断を版で区別する。 |

関連性：[REL-000008 ↗](#rel-000008) 品質評価者が対象を確認できる場合のみ。変更先の版、義務の出所、検証対象版をそろえる。適用範囲外の結果は当時の証拠として残す。

**CH-000002 ／ UC-000026 ／ 組A ／ UX-000107/K001 ／ 人・AI ／ 指定なし**　共有環境なしで対象を開く

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000083 ↗](#ia-000083) 操作と結果の伝達 | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「共有環境なしで対象を開く」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「共有環境なしで対象を開く」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 手元で使える条件のみ。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 内部利用 | 参照 | — | 手元で使える条件のみ。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 手元で使える条件のみ。 |
| [IA-020128 ↗](#ia-020128) 共有対象 | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 |

**CH-000002 ／ UC-000026 ／ 組A ／ UX-000107/K005 ／ 人・AI ／ 指定なし**　共有環境なしで対象を開く

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000083 ↗](#ia-000083) 操作と結果の伝達 | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「共有環境なしで対象を開く」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「共有環境なしで対象を開く」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 未保存と結果未確認を区別。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 未保存と結果未確認を区別。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 未保存と結果未確認を区別。 |
| [IA-020104 ↗](#ia-020104) 実行記録の保存結果 | 型 | 内部利用 | 参照 | LIF-020013/K001 | 未保存と結果未確認を区別。 |
| [IA-020128 ↗](#ia-020128) 共有対象 | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 専用画面なしでもリポジトリだけで正本と必要な履歴にたどれるようにする。 |

**CH-000002 ／ UC-000030 ／ 組A・B ／ UX-000108/K001 ／ 人・AI ／ 指定なし**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-000121 ↗](#ia-000121) 次の判断材料 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-010199 ↗](#ia-010199) 進捗とリスクの管理 | 型 | 適用 | 参照 | — | 進捗とリスクの管理を「案件の現況を把握する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010200 ↗](#ia-010200) 進捗指標の算出基準 | 型 | 適用 | 参照 | — | 進捗指標の算出基準を「案件の現況を把握する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「案件の現況を把握する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020033 ↗](#ia-020033) 案件の基本情報 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020034 ↗](#ia-020034) 案件の参照先 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020038 ↗](#ia-020038) 共有分析 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020039 ↗](#ia-020039) 共有する解釈 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020040 ↗](#ia-020040) 解釈の訂正と移管 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020042 ↗](#ia-020042) 期限の設定履歴 | 型 | 直接利用 | 参照 | LIF-020005/K001 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |
| [IA-020043 ↗](#ia-020043) 日程の評価 | 型 | 直接利用 | 参照 | LIF-020005/K002 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照 | LIF-000006/K002、LIF-000006/K003 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |

**CH-000002 ／ UC-000030 ／ 組A・B ／ UX-000108/K002 ／ 人・AI ／ 指定なし**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |

**CH-000002 ／ UC-000030 ／ 組A・B ／ UX-000108/K003 ／ 人・AI ／ 指定なし**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-000121 ↗](#ia-000121) 次の判断材料 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020038 ↗](#ia-020038) 共有分析 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |

関連性：[REL-020012 ↗](#rel-020012) 運営担当が同じ案件と時点の残件から停止理由と判断待ちを確かめる。記録不足と停止は別。

**CH-000002 ／ UC-000030 ／ 組A・B ／ UX-000108/K005 ／ 人・AI ／ 指定なし**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |

関連性：[REL-020002 ↗](#rel-020002) 会議が属する案件に限り、当時の決定と現在の情報を時点・版で照合。現況の方が古ければ保留。

**CH-000002 ／ UC-000032 ／ 組B ／ UX-000109/K002 ／ 計画担当者 ／ 指定なし**　期限を置くかどうかの決定と根拠を記す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000115 ↗](#ia-000115) 計画 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-000116 ↗](#ia-000116) 計画の構成 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-000118 ↗](#ia-000118) 計画上の作業項目 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-010187 ↗](#ia-010187) 計画管理 | 型 | 適用 | 参照 | — | 計画管理を「期限を置くかどうかの決定と根拠を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010188 ↗](#ia-010188) 計画範囲の選定基準 | 型 | 適用 | 参照 | — | 計画範囲の選定基準を「期限を置くかどうかの決定と根拠を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010190 ↗](#ia-010190) 期限設定の基準 | 型 | 適用 | 参照 | — | 期限設定の基準を「期限を置くかどうかの決定と根拠を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010191 ↗](#ia-010191) 提供を約束したとみなす条件 | 型 | 適用 | 参照 | — | 提供を約束したとみなす条件を「期限を置くかどうかの決定と根拠を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020042 ↗](#ia-020042) 期限の設定履歴 | 型 | 直接利用 | 作成 | LIF-020005/K001 | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020043 ↗](#ia-020043) 日程の評価 | 型 | 直接利用 | 参照 | LIF-020005/K002 | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |

関連性：[REL-020007 ↗](#rel-020007) 日程を調整する人が対象を確認できる場合のみ。約束の期限と作業の期限を分け、作業を確認対象にした節目を逆引きし計画に戻る。 ／ [REL-020013 ↗](#rel-020013) 計画担当が対象を確認できる場合のみ。作業と評価時点で有効な期限を選ぶ。現在の期日で過去の完了実績を再解釈しない。

**CH-000002 ／ UC-000034 ／ 組A ／ UX-000111/K001 ／ 会議の参加者 ／ 指定なし**　会議当時の根拠と決定の反映先を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010023 ↗](#ia-010023) 判断の管理場所 | 型 | 適用 | 参照 | — | 判断の管理場所を「会議当時の根拠と決定の反映先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「会議当時の根拠と決定の反映先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 会議で出た案と合意された判断を元の議題からたどる。 |

**CH-000002 ／ UC-000034 ／ 組A ／ UX-000111/K004 ／ 会議の参加者 ／ 指定なし**　会議当時の根拠と決定の反映先を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010023 ↗](#ia-010023) 判断の管理場所 | 型 | 適用 | 参照 | — | 判断の管理場所を「会議当時の根拠と決定の反映先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「会議当時の根拠と決定の反映先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020064 ↗](#ia-020064) 会議で挙がった検討候補 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議で出た案と合意された判断を元の議題からたどる。 |

関連性：[REL-020003 ↗](#rel-020003) 議論を引き継ぐ人が対象を確認できる場合のみ。論点の管理元と識別子で会議を絞る。IA-020063 議題ごとの記録/K005 の決定が、その論点のIA-020068 論点の経緯/K003 またはIA-020069 論点の検討状況/K004 と同じ判断を指す場合だけ、開催順に議題と結論を読む。一致しなければ対応を保留し、候補を決定とみなさない。

**CH-000002 ／ UC-000034 ／ 組A ／ UX-000111/K006 ／ 会議の参加者 ／ 指定なし**　会議当時の根拠と決定の反映先を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。。参照元の版と箇所を組にして解決する |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-000133 ↗](#ia-000133) 変更対象 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-010023 ↗](#ia-010023) 判断の管理場所 | 型 | 適用 | 参照 | — | 判断の管理場所を「会議当時の根拠と決定の反映先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「会議当時の根拠と決定の反映先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議で出た案と合意された判断を元の議題からたどる。 |

関連性：[REL-020004 ↗](#rel-020004) 変更を検討する人が対象を確認できる場合のみ。議論の対象にした成果物の版と箇所を参照する。変更を採った後は変更対象の版と差を併せて読む。

**CH-000002 ／ UC-000037 ／ 組A ／ UX-000111/K008 ／ 宿題の担当者 ／ 指定なし**　元の約束に結び付けて進捗を記す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010201 ↗](#ia-010201) 作業の停滞を見分ける基準 | 型 | 適用 | 参照 | — | 作業の停滞を見分ける基準を「元の約束に結び付けて進捗を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。追記しても依頼者の確認を引き継がない |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。追記しても依頼者の確認を引き継がない |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 宿題と報告番号を組にする。追記しても依頼者の確認を引き継がない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 宿題と報告番号を組にする。追記しても依頼者の確認を引き継がない |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。追記しても依頼者の確認を引き継がない |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | K001・K002・K003・K004・K006・K007 | 直接利用 | 作成 | — | 宿題と報告番号を組にして進捗を追記。確認状態は引き継がない |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | K005・K008 | 直接利用 | 参照 | LIF-020009/K005 | 直前の報告に対する依頼者の確認だけを読む。新しい報告には移さない |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | K008 | 内部利用 | 作成 | LIF-020009/K005 | 新しい報告番号ごとに依頼者の確認状態を判定。過去の確認を移さず、履歴不明を確認なしとみなさない |
| [IA-020073 ↗](#ia-020073) 進捗報告に対する依頼者の確認 | K002 | 直接利用 | 参照 | — | IA-020072/K007の報告番号に対応する確認時点のみ。閲覧を依頼者による確認の記録としない |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。追記しても依頼者の確認を引き継がない |

関連性：[REL-020005 ↗](#rel-020005) 引き継ぐ人が対象を確認できる場合のみ。会議の終了記録から宿題を絞り、管理元・宿題の識別子・報告番号で確認を結ぶ。

**CH-000002 ／ UC-000039 ／ 組C ／ UX-000112/K004 ／ 複数案件の管理者 ／ 指定なし**　元の根拠を確認し、比較時点と結果を資料に残す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000122 ↗](#ia-000122) 案件間の比較 | 型 | 直接利用 | 参照・作成 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000123 ↗](#ia-000123) 比較対象の案件 | 型 | 直接利用 | 参照・作成 | — | 閲覧可能な案件と比較時点、情報源の版または観測点、実際の観測範囲と不足を資料に残す。後日の値で上書きせず非開示件数は伏せる |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「元の根拠を確認し、比較時点と結果を資料に残す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010200 ↗](#ia-010200) 進捗指標の算出基準 | 型 | 適用 | 参照 | — | 進捗指標の算出基準を「元の根拠を確認し、比較時点と結果を資料に残す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「元の根拠を確認し、比較時点と結果を資料に残す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020033 ↗](#ia-020033) 案件の基本情報 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020037 ↗](#ia-020037) 参照の限界 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020038 ↗](#ia-020038) 共有分析 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 遅れ・未処置と記録の未取得を区別。非開示案件は除く |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |

**CH-000002 ／ UC-000047 ／ 組A ／ UX-000114/K007 ／ 完了を判断する人 ／ 指定なし**　完了報告と検証根拠を読み返す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000128 ↗](#ia-000128) 依頼した範囲と実際の結果の照合 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000129 ↗](#ia-000129) 完了時に残った課題 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000136 ↗](#ia-000136) 依存先と利用側への影響 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-010004 ↗](#ia-010004) 信頼と検証 | 型 | 適用 | 参照 | — | 信頼と検証を「完了報告と検証根拠を読み返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010009 ↗](#ia-010009) 自己点検と報告の基準 | 型 | 適用 | 参照 | — | 自己点検と報告の基準を「完了報告と検証根拠を読み返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照 | LIF-000006/K002、LIF-000006/K003 | 別途追跡する残件の処置と完了報告は別 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020093 ↗](#ia-020093) 仕事全体の実行結果（Result） | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |

関連性：[REL-020017 ↗](#rel-020017) 成果を受け取る人が対象を確認できる場合のみ。報告に残る影響から未完了事項の担当と次の判断を探す。今回の受入を妨げるものを先に読む。 ／ [REL-020020 ↗](#rel-020020) 依頼者が対象を確認できる場合のみ。元の依頼・作業・試行を固定し、必要な範囲や版を実際に受け取ったものと比較する。

**CH-000002 ／ UC-000055 ／ 組A ／ UX-000117/K001 ／ 基盤の導入担当者 ／ 指定なし**　固定版の案内で使えるツールと起動方法を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000003 ↗](#ia-000003) 実装と設定を再現するための情報 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-010239 ↗](#ia-010239) 標準の導入 | 型 | 適用 | 参照 | — | 標準の導入を「固定版の案内で使えるツールと起動方法を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010241 ↗](#ia-010241) 初期構築の評価基準 | 型 | 適用 | 参照 | — | 初期構築の評価基準を「固定版の案内で使えるツールと起動方法を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020112 ↗](#ia-020112) 実行環境の構成 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020147 ↗](#ia-020147) 標準の利用条件 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |

**CH-000002 ／ UC-000055 ／ 組A ／ UX-000117/K002 ／ 基盤の導入担当者 ／ 指定なし**　固定版の案内で使えるツールと起動方法を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000003 ↗](#ia-000003) 実装と設定を再現するための情報 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-010239 ↗](#ia-010239) 標準の導入 | 型 | 適用 | 参照 | — | 標準の導入を「固定版の案内で使えるツールと起動方法を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010241 ↗](#ia-010241) 初期構築の評価基準 | 型 | 適用 | 参照 | — | 初期構築の評価基準を「固定版の案内で使えるツールと起動方法を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020112 ↗](#ia-020112) 実行環境の構成 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020147 ↗](#ia-020147) 標準の利用条件 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |

**CH-000002 ／ UC-000056 ／ 組A ／ UX-000117/K001 ／ 更新担当者 ／ 指定なし**　候補の変更点と利用条件を読み、有効化の判断を記す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000095 ↗](#ia-000095) 準拠表明 | 型 | 直接利用 | 参照 | LIF-000005/K001 | 適用版を替えた場合に旧版の判定を引き継がない |
| [IA-010037 ↗](#ia-010037) 依存関係の管理 | 型 | 適用 | 参照 | — | 依存関係の管理を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010038 ↗](#ia-010038) 個別に管理する依存関係の選び方 | 型 | 適用 | 参照 | — | 個別に管理する依存関係の選び方を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010039 ↗](#ia-010039) 依存先の版の選択 | 型 | 適用 | 参照 | — | 依存先の版の選択を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010040 ↗](#ia-010040) 依存先の更新基準 | 型 | 適用 | 参照 | — | 依存先の更新基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010041 ↗](#ia-010041) 適用状況の追跡基準 | 型 | 適用 | 参照 | — | 適用状況の追跡基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010245 ↗](#ia-010245) 適用中の標準の管理と切替 | 型 | 適用 | 参照 | — | 適用中の標準の管理と切替を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010246 ↗](#ia-010246) 適用版の識別基準 | 型 | 適用 | 参照 | — | 適用版の識別基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010247 ↗](#ia-010247) 移行範囲の選定基準 | 型 | 適用 | 参照 | — | 移行範囲の選定基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010250 ↗](#ia-010250) 適用版の切替判断 | 型 | 適用 | 参照 | — | 適用版の切替判断を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照・作成 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020143 ↗](#ia-020143) 依存先 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020144 ↗](#ia-020144) 依存関係 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照 | LIF-020008/K001 | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020148 ↗](#ia-020148) 適用先での差異 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |

**CH-000002 ／ UC-000056 ／ 組A ／ UX-000117/K003 ／ 更新担当者 ／ 指定なし**　候補の変更点と利用条件を読み、有効化の判断を記す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000095 ↗](#ia-000095) 準拠表明 | 型 | 直接利用 | 参照 | LIF-000005/K001 | 適用版を替えた場合に旧版の判定を引き継がない |
| [IA-010037 ↗](#ia-010037) 依存関係の管理 | 型 | 適用 | 参照 | — | 依存関係の管理を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010038 ↗](#ia-010038) 個別に管理する依存関係の選び方 | 型 | 適用 | 参照 | — | 個別に管理する依存関係の選び方を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010039 ↗](#ia-010039) 依存先の版の選択 | 型 | 適用 | 参照 | — | 依存先の版の選択を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010040 ↗](#ia-010040) 依存先の更新基準 | 型 | 適用 | 参照 | — | 依存先の更新基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010041 ↗](#ia-010041) 適用状況の追跡基準 | 型 | 適用 | 参照 | — | 適用状況の追跡基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010245 ↗](#ia-010245) 適用中の標準の管理と切替 | 型 | 適用 | 参照 | — | 適用中の標準の管理と切替を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010246 ↗](#ia-010246) 適用版の識別基準 | 型 | 適用 | 参照 | — | 適用版の識別基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010247 ↗](#ia-010247) 移行範囲の選定基準 | 型 | 適用 | 参照 | — | 移行範囲の選定基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010250 ↗](#ia-010250) 適用版の切替判断 | 型 | 適用 | 参照 | — | 適用版の切替判断を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照・作成 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020143 ↗](#ia-020143) 依存先 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020144 ↗](#ia-020144) 依存関係 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照 | LIF-020008/K001 | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 復旧未確認を正常更新後の状態にしない。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 復旧未確認を正常更新後の状態にしない。 |
| [IA-020147 ↗](#ia-020147) 標準の利用条件 | 型 | 内部利用 | 参照 | — | 復旧未確認を正常更新後の状態にしない。 |
| [IA-020148 ↗](#ia-020148) 適用先での差異 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |

**CH-000002 ／ UC-000056 ／ 組A ／ UX-000117/K004 ／ 更新担当者 ／ 指定なし**　候補の変更点と利用条件を読み、有効化の判断を記す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000095 ↗](#ia-000095) 準拠表明 | 型 | 直接利用 | 参照 | LIF-000005/K001 | 適用版を替えた場合に旧版の判定を引き継がない |
| [IA-010037 ↗](#ia-010037) 依存関係の管理 | 型 | 適用 | 参照 | — | 依存関係の管理を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010038 ↗](#ia-010038) 個別に管理する依存関係の選び方 | 型 | 適用 | 参照 | — | 個別に管理する依存関係の選び方を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010039 ↗](#ia-010039) 依存先の版の選択 | 型 | 適用 | 参照 | — | 依存先の版の選択を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010040 ↗](#ia-010040) 依存先の更新基準 | 型 | 適用 | 参照 | — | 依存先の更新基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010041 ↗](#ia-010041) 適用状況の追跡基準 | 型 | 適用 | 参照 | — | 適用状況の追跡基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010245 ↗](#ia-010245) 適用中の標準の管理と切替 | 型 | 適用 | 参照 | — | 適用中の標準の管理と切替を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010246 ↗](#ia-010246) 適用版の識別基準 | 型 | 適用 | 参照 | — | 適用版の識別基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010247 ↗](#ia-010247) 移行範囲の選定基準 | 型 | 適用 | 参照 | — | 移行範囲の選定基準を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010250 ↗](#ia-010250) 適用版の切替判断 | 型 | 適用 | 参照 | — | 適用版の切替判断を「候補の変更点と利用条件を読み、有効化の判断を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照・作成 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020143 ↗](#ia-020143) 依存先 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020144 ↗](#ia-020144) 依存関係 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照 | LIF-020008/K001 | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020148 ↗](#ia-020148) 適用先での差異 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |

**CH-000002 ／ UC-000058 ／ 組A ／ UX-000117/K005 ／ 更新担当者 ／ 指定なし**　更新前の版と復旧条件を読み返す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010245 ↗](#ia-010245) 適用中の標準の管理と切替 | 型 | 適用 | 参照 | — | 適用中の標準の管理と切替を「更新前の版と復旧条件を読み返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010248 ↗](#ia-010248) 切替手順の成立基準 | 型 | 適用 | 参照 | — | 切替手順の成立基準を「更新前の版と復旧条件を読み返す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020120 ↗](#ia-020120) 障害の影響 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照 | LIF-020008/K001 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |

関連性：[REL-020023 ↗](#rel-020023) 環境の運用者が対象を確認できる場合のみ。利用先・切替前の有効版・変更範囲を固定し、復旧後の機能確認と比べる。

**CH-000002 ／ UC-000060 ／ 組A ／ UX-000117/K011 ／ 復旧担当者 ／ 指定なし**　残った資源と回復結果を記録で照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「残った資源と回復結果を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020105 ↗](#ia-020105) 作業で生じた残存物 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020106 ↗](#ia-020106) 残存物の発生元と管理者 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020107 ↗](#ia-020107) 残存物の保管条件 | 型 | 直接利用 | 参照 | LIF-020004/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020109 ↗](#ia-020109) 回復対象 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |

**CH-000002 ／ UC-000060 ／ 組A ／ UX-000117/K014 ／ 復旧担当者 ／ 指定なし**　残った資源と回復結果を記録で照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「残った資源と回復結果を記録で照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020105 ↗](#ia-020105) 作業で生じた残存物 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020106 ↗](#ia-020106) 残存物の発生元と管理者 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020107 ↗](#ia-020107) 残存物の保管条件 | 型 | 直接利用 | 参照 | LIF-020004/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020109 ↗](#ia-020109) 回復対象 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |

関連性：[REL-020025 ↗](#rel-020025) 運用担当が対象を確認できる場合のみ。所有者・生成した試行・資源の識別を保ち、保持条件と実際の処置を照合する。

**CH-000002 ／ UC-000061 ／ 組A ／ UX-000117/K012 ／ 実行環境の管理者 ／ 指定なし**　保持の根拠と清掃対象を読み分ける

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「保持の根拠と清掃対象を読み分ける」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「保持の根拠と清掃対象を読み分ける」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020105 ↗](#ia-020105) 作業で生じた残存物 | 型 | 直接利用 | 参照 | — | 対象の利用状況と保持条件を実行直前に再確認し、記録上の削除だけで完了としない。 |
| [IA-020106 ↗](#ia-020106) 残存物の発生元と管理者 | 型 | 直接利用 | 参照 | — | 対象の利用状況と保持条件を実行直前に再確認し、記録上の削除だけで完了としない。 |
| [IA-020107 ↗](#ia-020107) 残存物の保管条件 | 型 | 直接利用 | 参照 | LIF-020004/K001 | 対象の利用状況と保持条件を実行直前に再確認し、記録上の削除だけで完了としない。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 対象の利用状況と保持条件を実行直前に再確認し、記録上の削除だけで完了としない。 |

**CH-000002 ／ UC-000064 ／ 組B ／ UX-000120/K002 ／ 本人 ／ 指定なし**　利用条件の原文と説明時の範囲を読み直す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010045 ↗](#ia-010045) 同意の要否 | 型 | 適用 | 参照 | — | 同意の要否を「利用条件の原文と説明時の範囲を読み直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020020 ↗](#ia-020020) 本人の同意 | 型 | 直接利用 | 参照 | LIF-020002/K001 | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020021 ↗](#ia-020021) 同意を求める条件 | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020022 ↗](#ia-020022) 意思表示 | 型 | 直接利用 | 参照 | LIF-020002/K003 | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020036 ↗](#ia-020036) 記録の出所 | 型 | 直接利用 | 参照 | — | 開示を許された情報源の版と取得時点 |

**CH-000002 ／ UC-000065 ／ 組B ／ UX-000120/K003 ／ 本人 ／ 指定なし**　本人に開示できる依頼の控えと受付範囲を読む

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010046 ↗](#ia-010046) 本人の選択の保障 | 型 | 適用 | 参照 | — | 本人の選択の保障を「本人に開示できる依頼の控えと受付範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「本人に開示できる依頼の控えと受付範囲を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020021 ↗](#ia-020021) 同意を求める条件 | 型 | 直接利用 | 参照 | — | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020023 ↗](#ia-020023) 本人からの訂正・削除依頼 | 型 | 直接利用 | 参照 | — | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020024 ↗](#ia-020024) 訂正・削除を求めた箇所 | 型 | 直接利用 | 参照 | LIF-020010/K003 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020036 ↗](#ia-020036) 記録の出所 | 型 | 直接利用 | 参照 | — | 本人の依頼箇所を受け付けた時点の出所 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。。訂正・削除依頼の番号で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。。訂正・削除依頼の番号で照合 |
| [IA-020093 ↗](#ia-020093) 仕事全体の実行結果（Result） | 型 | 直接利用 | 参照 | — | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |

関連性：[REL-020028 ↗](#rel-020028) 依頼した本人が対象を確認できる場合のみ。本人と依頼識別子で受付を特定し、訂正か削除か、管理元・箇所・版（なければ取得時点）と実際の操作を照合する。

**CH-000002 ／ UC-000068 ／ 組A ／ UX-000121/K005 ／ 情報の採否を決める人 ／ 指定なし**　出所と利用条件を読み、採否の理由を記す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010042 ↗](#ia-010042) 情報の取得と利用 | 型 | 適用 | 参照 | — | 情報の取得と利用を「出所と利用条件を読み、採否の理由を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010043 ↗](#ia-010043) 取得範囲の選定基準 | 型 | 適用 | 参照 | — | 取得範囲の選定基準を「出所と利用条件を読み、採否の理由を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010044 ↗](#ia-010044) 情報源の評価基準 | 型 | 適用 | 参照 | — | 情報源の評価基準を「出所と利用条件を読み、採否の理由を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照・作成 | — | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |
| [IA-020031 ↗](#ia-020031) 取得した情報の評価 | 型 | 直接利用 | 参照 | — | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |

**CH-000002 ／ UC-000068 ／ 組A ／ UX-000121/K006 ／ 情報の採否を決める人 ／ 指定なし**　出所と利用条件を読み、採否の理由を記す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010042 ↗](#ia-010042) 情報の取得と利用 | 型 | 適用 | 参照 | — | 情報の取得と利用を「出所と利用条件を読み、採否の理由を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010043 ↗](#ia-010043) 取得範囲の選定基準 | 型 | 適用 | 参照 | — | 取得範囲の選定基準を「出所と利用条件を読み、採否の理由を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010044 ↗](#ia-010044) 情報源の評価基準 | 型 | 適用 | 参照 | — | 情報源の評価基準を「出所と利用条件を読み、採否の理由を記す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照・作成 | — | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |
| [IA-020031 ↗](#ia-020031) 取得した情報の評価 | 型 | 直接利用 | 参照 | — | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |

**CH-000002 ／ UC-000075 ／ 組E ／ UX-000117/K016 ／ 共有環境の利用者 ／ 指定なし**　画面を開けないときに利用案内で次の確認先を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020162 ↗](#ia-020162) 接続できないときの利用案内 | 型 | 直接利用 | 参照 | — | 接続前から手元で読める範囲に限る。稼働の証明ではない |

**CH-000002 ／ UC-000082 ／ 組B ／ UX-000116/K016 ／ 組織の引受担当者 ／ 指定なし**　廃止後に引き渡された結果を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020164 ↗](#ia-020164) 共有環境の停止判断と結果 | 型 | 内部利用 | 参照 | LIF-020017/K004、LIF-020010/K001 | 受領範囲だけで確認結果を追記。元の権限を復活させない。 |
| [IA-020165 ↗](#ia-020165) 停止による仕事への影響 | 型 | 内部利用 | 参照 | — | 受領範囲だけで確認結果を追記。元の権限を復活させない。 |
| [IA-020170 ↗](#ia-020170) 共有環境の廃止 | 型 | 直接利用 | 参照・更新 | LIF-020018/K004 | 受領範囲だけで確認結果を追記。元の権限を復活させない。 |

</details>

<details>
<summary>CH-000003 AI対話（48場面）</summary>

**CH-000003 ／ UC-000001 ／ 組B ／ UX-000101/K003 ／ 人 ／ 指定なし**　規則を開くかAIに手掛かりを尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000011 ↗](#ia-000011) 案内と参照先 | 型 | 直接利用 | 参照 | — | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |
| [IA-000016 ↗](#ia-000016) 探索記録 | 型 | 直接利用 | 参照 | LIF-000001/K001 | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |
| [IA-000124 ↗](#ia-000124) 作業手順 | 型 | 直接利用 | 参照 | LIF-000010/K001 | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |
| [IA-010016 ↗](#ia-010016) 規則の運用原則 | 型 | 適用 | 参照 | — | 規則の運用原則を「規則を開くかAIに手掛かりを尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010239 ↗](#ia-010239) 標準の導入 | 型 | 適用 | 参照 | — | 標準の導入を「規則を開くかAIに手掛かりを尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010240 ↗](#ia-010240) 導入範囲の設定基準 | 型 | 適用 | 参照 | — | 導入範囲の設定基準を「規則を開くかAIに手掛かりを尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010244 ↗](#ia-010244) 導入開始の判定基準 | 型 | 適用 | 参照 | — | 導入開始の判定基準を「規則を開くかAIに手掛かりを尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 案内を読んだだけで導入・利用可能とはしない |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照 | LIF-020008/K001 | 案内を読んだだけで導入・利用可能とはしない |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 会話の提案と手元で確認できた導入条件を分け、次の確認先を残す。 |

**CH-000003 ／ UC-000004 ／ 組A ／ UX-000102/K002 ／ 課題の当事者 ／ 指定なし**　AIの理解を本人が訂正し、再提示を受ける

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000016 ↗](#ia-000016) 探索記録 | 型 | 直接利用 | 参照 | LIF-000001/K001 | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000017 ↗](#ia-000017) 問題認識の確認 | 型 | 直接利用 | 参照・更新 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000018 ↗](#ia-000018) 解決方針の候補 | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000019 ↗](#ia-000019) ドメイン理解 | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000020 ↗](#ia-000020) 現在の活動 | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000021 ↗](#ia-000021) 業務理解の根拠 | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000022 ↗](#ia-000022) 立場と業務ロールの対応 | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000023 ↗](#ia-000023) 業務上の受け渡し | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000024 ↗](#ia-000024) 立場・職種 | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000025 ↗](#ia-000025) 業務ロール | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000026 ↗](#ia-000026) 業務概念 | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000027 ↗](#ia-000027) 業務概念の結び付き | 型 | 直接利用 | 参照 | — | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-000028 ↗](#ia-000028) 要求 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 面談か記録かは問わない。AIが言い直した内容と本人の訂正・確認を対にして残す。 |
| [IA-010002 ↗](#ia-010002) 人間とAIの関係 | 型 | 適用 | 参照 | — | 人間とAIの関係を「AIの理解を本人が訂正し、再提示を受ける」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010114 ↗](#ia-010114) 課題探索・要求形成（Discovery） | 型 | 適用 | 参照 | — | 課題探索・要求形成（Discovery）を「AIの理解を本人が訂正し、再提示を受ける」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010115 ↗](#ia-010115) 課題の絞り込み | 型 | 適用 | 参照 | — | 課題の絞り込みを「AIの理解を本人が訂正し、再提示を受ける」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010116 ↗](#ia-010116) 調査の適用限界 | 型 | 適用 | 参照 | — | 調査の適用限界を「AIの理解を本人が訂正し、再提示を受ける」の判断に用いる。適用条件を満たす場合に限る |

**CH-000003 ／ UC-000007 ／ 組A ／ UX-000102/K005 ／ 体験設計者 ／ 指定なし**　現状と候補で誰の手間が変わるか相談する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000033 ↗](#ia-000033) 目指す利用体験 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000034 ↗](#ia-000034) 利用者像 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000035 ↗](#ia-000035) 利用場面 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000036 ↗](#ia-000036) 利用チャネル | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000037 ↗](#ia-000037) 利用手段の必要性 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000042 ↗](#ia-000042) 体験候補 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000047 ↗](#ia-000047) UC定義 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000049 ↗](#ia-000049) 失敗からの回復 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-000058 ↗](#ia-000058) 提供する支援 | 型 | 直接利用 | 参照 | — | 対話で選択肢を絞っても、比較した日常の条件と見送った根拠を原文に残す。 |
| [IA-010119 ↗](#ia-010119) 利用体験（UX） | 型 | 適用 | 参照 | — | 利用体験（UX）を「現状と候補で誰の手間が変わるか相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010120 ↗](#ia-010120) 利用者像と場面の抽出基準 | 型 | 適用 | 参照 | — | 利用者像と場面の抽出基準を「現状と候補で誰の手間が変わるか相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010121 ↗](#ia-010121) 体験の選択基準 | 型 | 適用 | 参照 | — | 体験の選択基準を「現状と候補で誰の手間が変わるか相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010123 ↗](#ia-010123) 利用者とサービスの分担基準 | 型 | 適用 | 参照 | — | 利用者とサービスの分担基準を「現状と候補で誰の手間が変わるか相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010124 ↗](#ia-010124) 体験品質の判断基準 | 型 | 適用 | 参照 | — | 体験品質の判断基準を「現状と候補で誰の手間が変わるか相談する」の判断に用いる。適用条件を満たす場合に限る |

**CH-000003 ／ UC-000011 ／ 組A ／ UX-000102/K007 ／ 専門判断者 ／ 指定なし**　対案の得失と不確かさを問い直す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-000126 ↗](#ia-000126) 再利用する手法 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-010012 ↗](#ia-010012) 提案前の調査範囲 | 型 | 適用 | 参照 | — | 提案前の調査範囲を「対案の得失と不確かさを問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010013 ↗](#ia-010013) 代替案の比較基準 | 型 | 適用 | 参照 | — | 代替案の比較基準を「対案の得失と不確かさを問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010014 ↗](#ia-010014) 提案の再検討基準 | 型 | 適用 | 参照 | — | 提案の再検討基準を「対案の得失と不確かさを問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010032 ↗](#ia-010032) 判断の継承 | 型 | 適用 | 参照 | — | 判断の継承を「対案の得失と不確かさを問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「対案の得失と不確かさを問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010064 ↗](#ia-010064) スキル（Skill）の再利用 | 型 | 適用 | 参照 | — | スキル（Skill）の再利用を「対案の得失と不確かさを問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010066 ↗](#ia-010066) 手法の適用範囲 | 型 | 適用 | 参照 | — | 手法の適用範囲を「対案の得失と不確かさを問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 対話中の推奨と、採否を左右した根拠・不確かさを分けて保存する。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 新事実に基づく採否の再評価 |

**CH-000003 ／ UC-000014 ／ 組B ／ UX-000104/K001 ／ 人 ／ 指定なし**　工程の現在地を読む・尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000004 ↗](#ia-000004) 安定コンテキストID | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000005 ↗](#ia-000005) 工程固有の識別子 | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000006 ↗](#ia-000006) ローカルキー（ローカルID） | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000012 ↗](#ia-000012) 工程の成果物一覧 | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000013 ↗](#ia-000013) 成果物の案内 | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-000079 ↗](#ia-000079) 個別定義の台帳項目 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 成果物の採否と工程完了は別 |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |
| [IA-010102 ↗](#ia-010102) 工程共通の開始条件と成果の定義 | 型 | 適用 | 参照 | — | 工程共通の開始条件と成果の定義を「工程の現在地を読む・尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010103 ↗](#ia-010103) 工程の入力基準 | 型 | 適用 | 参照 | — | 工程の入力基準を「工程の現在地を読む・尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010105 ↗](#ia-010105) 工程別の成果物要件 | 型 | 適用 | 参照 | — | 工程別の成果物要件を「工程の現在地を読む・尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 会話で決まったように見えても、決定記録と未解決範囲を照合する。 |

**CH-000003 ／ UC-000015 ／ 組B ／ UX-000104/K004 ／ 人 ／ 指定なし**　移行の根拠を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000014 ↗](#ia-000014) 次の工程への引き渡し記録 | 型 | 直接利用 | 参照 | LIF-000002/K001 | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000015 ↗](#ia-000015) 他工程への引き渡し条件 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。。渡す成果物の種類と承認された版に限る |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000092 ↗](#ia-000092) 確認の前提 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-010030 ↗](#ia-010030) 採否の管理基準 | 型 | 適用 | 参照 | — | 採否の管理基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010072 ↗](#ia-010072) レビューや監査の選び方 | 型 | 適用 | 参照 | — | レビューや監査の選び方を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010076 ↗](#ia-010076) 対象と版の固定基準 | 型 | 適用 | 参照 | — | 対象と版の固定基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010106 ↗](#ia-010106) 工程別の評価基準 | 型 | 適用 | 参照 | — | 工程別の評価基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010107 ↗](#ia-010107) 工程成果の採否 | 型 | 適用 | 参照 | — | 工程成果の採否を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010108 ↗](#ia-010108) 工程共通の移行判断 | 型 | 適用 | 参照 | — | 工程共通の移行判断を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010110 ↗](#ia-010110) 通常の移行基準 | 型 | 適用 | 参照 | — | 通常の移行基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010111 ↗](#ia-010111) 移行の決定基準 | 型 | 適用 | 参照 | — | 移行の決定基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |

**CH-000003 ／ UC-000015 ／ 組B ／ UX-000104/K007 ／ 人 ／ 指定なし**　移行の根拠を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000014 ↗](#ia-000014) 次の工程への引き渡し記録 | 型 | 直接利用 | 参照 | LIF-000002/K001 | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000015 ↗](#ia-000015) 他工程への引き渡し条件 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。。渡す成果物の種類と承認された版に限る |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000092 ↗](#ia-000092) 確認の前提 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-010030 ↗](#ia-010030) 採否の管理基準 | 型 | 適用 | 参照 | — | 採否の管理基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010072 ↗](#ia-010072) レビューや監査の選び方 | 型 | 適用 | 参照 | — | レビューや監査の選び方を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010076 ↗](#ia-010076) 対象と版の固定基準 | 型 | 適用 | 参照 | — | 対象と版の固定基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010106 ↗](#ia-010106) 工程別の評価基準 | 型 | 適用 | 参照 | — | 工程別の評価基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010107 ↗](#ia-010107) 工程成果の採否 | 型 | 適用 | 参照 | — | 工程成果の採否を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010108 ↗](#ia-010108) 工程共通の移行判断 | 型 | 適用 | 参照 | — | 工程共通の移行判断を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010110 ↗](#ia-010110) 通常の移行基準 | 型 | 適用 | 参照 | — | 通常の移行基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010111 ↗](#ia-010111) 移行の決定基準 | 型 | 適用 | 参照 | — | 移行の決定基準を「移行の根拠を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 対話に渡す要約と正式に渡した版・範囲の差を残す。 |

関連性：[REL-000002 ↗](#rel-000002) 確認結果を受け取った人が対象を確認できる場合のみ。確認結果を使った変更から、その変更を採った論点を逆引きする。対象版と確認範囲が重なるものだけを示す。 ／ [REL-000007 ↗](#rel-000007) 受け手が対象を確認できる場合のみ。成果物・改訂版・受け手・範囲を合わせ、内容の採否と移行判断を別に確かめる。

**CH-000003 ／ UC-000018 ／ 組B ／ UX-000104/K008 ／ 後続工程の担当者 ／ 指定なし**　承認範囲と自分に残る判断を根拠付きで尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。。参照元の版と箇所を組にして解決する |
| [IA-000012 ↗](#ia-000012) 工程の成果物一覧 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-000014 ↗](#ia-000014) 次の工程への引き渡し記録 | 型 | 直接利用 | 参照 | LIF-000002/K001 | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-000015 ↗](#ia-000015) 他工程への引き渡し条件 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。。渡す成果物の種類と承認された版に限る |
| [IA-000087 ↗](#ia-000087) 基本設計 | 型 | 直接利用 | 参照 | LIF-000001/K002 | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-010011 ↗](#ia-010011) 引き継ぎの基準 | 型 | 適用 | 参照 | — | 引き継ぎの基準を「承認範囲と自分に残る判断を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010082 ↗](#ia-010082) 引き渡しの照合 | 型 | 適用 | 参照 | — | 引き渡しの照合を「承認範囲と自分に残る判断を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010108 ↗](#ia-010108) 工程共通の移行判断 | 型 | 適用 | 参照 | — | 工程共通の移行判断を「承認範囲と自分に残る判断を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010109 ↗](#ia-010109) 工程間の引き継ぎ基準 | 型 | 適用 | 参照 | — | 工程間の引き継ぎ基準を「承認範囲と自分に残る判断を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010112 ↗](#ia-010112) 部分移行の基準 | 型 | 適用 | 参照 | — | 部分移行の基準を「承認範囲と自分に残る判断を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010149 ↗](#ia-010149) アーキテクチャ | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-010156 ↗](#ia-010156) 実装 | 型 | 直接利用 | 参照 | — | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 回答があっても移行範囲は変えない |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 引き継ぎ時の説明は承認済み範囲に限定し、照会結果だけで移行を決めない。 |

**CH-000003 ／ UC-000027 ／ 組C ／ UX-000107/K002 ／ 人 ／ 指定なし**　専用画面なしで同じ文書・記録と公開済み機能を使う

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020051 ↗](#ia-020051) 切り替え前の仕事と再開に必要な情報 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000003 ／ UC-000027 ／ 組C ／ UX-000107/K003 ／ 人 ／ 指定なし**　専用画面なしで同じ文書・記録と公開済み機能を使う

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000003 ／ UC-000027 ／ 組C ／ UX-000107/K004 ／ 人 ／ 指定なし**　専用画面なしで同じ文書・記録と公開済み機能を使う

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020055 ↗](#ia-020055) 差分の破棄判断 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000003 ／ UC-000029 ／ 組C ／ UX-000107/K006 ／ 人 ／ 指定なし**　専用画面なしで同じ文書・記録と公開済み機能を使う

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010054 ↗](#ia-010054) 送信許可の判定 | 型 | 適用 | 参照 | — | 送信許可の判定を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020056 ↗](#ia-020056) 共有先への送信 | 型 | 直接利用 | 作成 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020057 ↗](#ia-020057) 送信する履歴 | 型 | 直接利用 | 参照 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020058 ↗](#ia-020058) 送信結果の照合 | 型 | 直接利用 | 参照 | LIF-020014/K001 | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |

関連性：[REL-020018 ↗](#rel-020018) 開発者が対象を確認できる場合のみ。送信ごとに宛先・履歴・相手側で確認した版を合わせ、手元だけの変更は分ける。

**CH-000003 ／ UC-000030 ／ 組A・B ／ UX-000108/K001 ／ 人 ／ 指定なし**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-000121 ↗](#ia-000121) 次の判断材料 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-010199 ↗](#ia-010199) 進捗とリスクの管理 | 型 | 適用 | 参照 | — | 進捗とリスクの管理を「案件の現況を把握する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010200 ↗](#ia-010200) 進捗指標の算出基準 | 型 | 適用 | 参照 | — | 進捗指標の算出基準を「案件の現況を把握する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「案件の現況を把握する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020033 ↗](#ia-020033) 案件の基本情報 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020034 ↗](#ia-020034) 案件の参照先 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020038 ↗](#ia-020038) 共有分析 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020039 ↗](#ia-020039) 共有する解釈 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020040 ↗](#ia-020040) 解釈の訂正と移管 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020042 ↗](#ia-020042) 期限の設定履歴 | 型 | 直接利用 | 参照 | LIF-020005/K001 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |
| [IA-020043 ↗](#ia-020043) 日程の評価 | 型 | 直接利用 | 参照 | LIF-020005/K002 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照 | LIF-000006/K002、LIF-000006/K003 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |

**CH-000003 ／ UC-000030 ／ 組A・B ／ UX-000108/K002 ／ 人 ／ 指定なし**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |

**CH-000003 ／ UC-000030 ／ 組A・B ／ UX-000108/K003 ／ 人 ／ 指定なし**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-000121 ↗](#ia-000121) 次の判断材料 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020038 ↗](#ia-020038) 共有分析 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |

関連性：[REL-020012 ↗](#rel-020012) 運営担当が同じ案件と時点の残件から停止理由と判断待ちを確かめる。記録不足と停止は別。

**CH-000003 ／ UC-000030 ／ 組A・B ／ UX-000108/K005 ／ 人 ／ 指定なし**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |

関連性：[REL-020002 ↗](#rel-020002) 会議が属する案件に限り、当時の決定と現在の情報を時点・版で照合。現況の方が古ければ保留。

**CH-000003 ／ UC-000031 ／ 組B ／ UX-000114/K002 ／ 作業を依頼する人 ／ 指定なし**　会話で依頼先と結果の戻り先を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会話で依頼先と結果の戻り先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「会話で依頼先と結果の戻り先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020050 ↗](#ia-020050) 作業の基点 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |

**CH-000003 ／ UC-000031 ／ 組B ／ UX-000114/K007 ／ 作業を依頼する人 ／ 指定なし**　会話で依頼先と結果の戻り先を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 内部利用 | 参照 | — | 試行・返した版と条件別の結果から、戻す対象と返せる結果を照合。宛先の一致を受入判断にしない |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会話で依頼先と結果の戻り先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「会話で依頼先と結果の戻り先を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020050 ↗](#ia-020050) 作業の基点 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 内部利用 | 参照 | — | 試行・返した版と条件別の結果から、戻す対象と返せる結果を照合。宛先の一致を受入判断にしない |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照 | LIF-020006/K001 | 試行・返した版と条件別の結果から、戻す対象と返せる結果を照合。宛先の一致を受入判断にしない |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |

関連性：[REL-020020 ↗](#rel-020020) 会話で戻り先と受領版を照らす範囲だけ。基点の一致は完了条件の成立ではなく、受入評価はUC-000047。

**CH-000003 ／ UC-000033 ／ 組B ／ UX-000109/K003 ／ 日程の判断者 ／ 指定なし**　日程が遅れる理由と対案を尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000116 ↗](#ia-000116) 計画の構成 | 型 | 直接利用 | 参照 | — | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |
| [IA-000117 ↗](#ia-000117) 目標達成の見通し | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-000118 ↗](#ia-000118) 計画上の作業項目 | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-010187 ↗](#ia-010187) 計画管理 | 型 | 適用 | 参照 | — | 計画管理を「日程が遅れる理由と対案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010202 ↗](#ia-010202) 日程見通しの評価基準 | 型 | 適用 | 参照 | — | 日程見通しの評価基準を「日程が遅れる理由と対案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010203 ↗](#ia-010203) 計画の見直し基準 | 型 | 適用 | 参照 | — | 計画の見直し基準を「日程が遅れる理由と対案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020042 ↗](#ia-020042) 期限の設定履歴 | 型 | 直接利用 | 参照 | LIF-020005/K001 | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020043 ↗](#ia-020043) 日程の評価 | 型 | 直接利用 | 参照 | LIF-020005/K002 | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |

関連性：[REL-020007 ↗](#rel-020007) 日程の判断者が宿題と作業の関係を確かめ、計画版と対象の節目から影響を試算する。未設定・情報不足は未評価。期限の変更は別判断。

**CH-000003 ／ UC-000039 ／ 組B ／ UX-000112/K002 ／ 複数案件の管理者 ／ 指定なし**　案件間の違いや遅れの理由を根拠付きで尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000122 ↗](#ia-000122) 案件間の比較 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000123 ↗](#ia-000123) 比較対象の案件 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「案件間の違いや遅れの理由を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010200 ↗](#ia-010200) 進捗指標の算出基準 | 型 | 適用 | 参照 | — | 進捗指標の算出基準を「案件間の違いや遅れの理由を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「案件間の違いや遅れの理由を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020033 ↗](#ia-020033) 案件の基本情報 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020037 ↗](#ia-020037) 参照の限界 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020038 ↗](#ia-020038) 共有分析 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 遅れ・未処置と記録の未取得を区別。非開示案件は除く |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |

関連性：[REL-020015 ↗](#rel-020015) 複数案件の運営者が対象を確認できる場合のみ。同じ集計期間と観点で案件を区別し、要約から各案件で実際に取得した根拠を探す。

**CH-000003 ／ UC-000039 ／ 組B ／ UX-000112/K003 ／ 複数案件の管理者 ／ 指定なし**　案件間の違いや遅れの理由を根拠付きで尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000122 ↗](#ia-000122) 案件間の比較 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000123 ↗](#ia-000123) 比較対象の案件 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「案件間の違いや遅れの理由を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010200 ↗](#ia-010200) 進捗指標の算出基準 | 型 | 適用 | 参照 | — | 進捗指標の算出基準を「案件間の違いや遅れの理由を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「案件間の違いや遅れの理由を根拠付きで尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020033 ↗](#ia-020033) 案件の基本情報 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020037 ↗](#ia-020037) 参照の限界 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 遅れ・未処置と記録の未取得を区別。非開示案件は除く |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |

**CH-000003 ／ UC-000040 ／ 組A ／ UX-000113/K001 ／ 人 ／ 指定なし**　AIに直接依頼する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010001 ↗](#ia-010001) 基本理念 | 型 | 適用 | 参照 | — | 基本理念を「AIに直接依頼する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010005 ↗](#ia-010005) 行動原則 | 型 | 適用 | 参照 | — | 行動原則を「AIに直接依頼する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010006 ↗](#ia-010006) 委任の基準 | 型 | 適用 | 参照 | — | 委任の基準を「AIに直接依頼する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020001 ↗](#ia-020001) 委任範囲 | 型 | 直接利用 | 作成 | — | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |
| [IA-020002 ↗](#ia-020002) 仕事ごとの委任 | 型 | 直接利用 | 作成 | — | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |
| [IA-020003 ↗](#ia-020003) 委任の限界 | 型 | 直接利用 | 参照 | — | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |
| [IA-020074 ↗](#ia-020074) 目標（Objective） | 型 | 直接利用 | 参照 | — | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |
| [IA-020093 ↗](#ia-020093) 仕事全体の実行結果（Result） | 型 | 直接利用 | 参照 | — | 対話の依頼と実際に許された操作の範囲・期限・禁止事項を区別する。 |

**CH-000003 ／ UC-000041 ／ 組A ／ UX-000113/K001 ／ 委任者 ／ 指定なし**　任せる範囲と人に戻す条件を相談する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「任せる範囲と人に戻す条件を相談する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010006 ↗](#ia-010006) 委任の基準 | 型 | 適用 | 参照 | — | 委任の基準を「任せる範囲と人に戻す条件を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010015 ↗](#ia-010015) 自律性の変更基準 | 型 | 適用 | 参照 | — | 自律性の変更基準を「任せる範囲と人に戻す条件を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020001 ↗](#ia-020001) 委任範囲 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020002 ↗](#ia-020002) 仕事ごとの委任 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020003 ↗](#ia-020003) 委任の限界 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |

**CH-000003 ／ UC-000041 ／ 組A ／ UX-000113/K003 ／ 委任者 ／ 指定なし**　任せる範囲と人に戻す条件を相談する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「任せる範囲と人に戻す条件を相談する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010006 ↗](#ia-010006) 委任の基準 | 型 | 適用 | 参照 | — | 委任の基準を「任せる範囲と人に戻す条件を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010015 ↗](#ia-010015) 自律性の変更基準 | 型 | 適用 | 参照 | — | 自律性の変更基準を「任せる範囲と人に戻す条件を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020001 ↗](#ia-020001) 委任範囲 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020003 ↗](#ia-020003) 委任の限界 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |

関連性：[REL-020009 ↗](#rel-020009) 判断を見直す人が対象を確認できる場合のみ。同じ問いへの回答順を固定し、案ごとの見送り理由と今の前提を比較する。保留と未提示は除く。

**CH-000003 ／ UC-000042 ／ 組B ／ UX-000113/K002 ／ 決定権限者 ／ 指定なし**　人に残る判断の理由と代替案を尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010001 ↗](#ia-010001) 基本理念 | 型 | 適用 | 参照 | — | 基本理念を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010033 ↗](#ia-010033) 規則と個別判断の区別 | 型 | 適用 | 参照 | — | 規則と個別判断の区別を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020003 ↗](#ia-020003) 委任の限界 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 選択肢の説明は本人の決定ではない |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 選択肢の説明は本人の決定ではない |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020085 ↗](#ia-020085) 作業の目的と条件 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 選択肢の説明は本人の決定ではない |

**CH-000003 ／ UC-000042 ／ 組B ／ UX-000113/K003 ／ 決定権限者 ／ 指定なし**　人に残る判断の理由と代替案を尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010001 ↗](#ia-010001) 基本理念 | 型 | 適用 | 参照 | — | 基本理念を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010033 ↗](#ia-010033) 規則と個別判断の区別 | 型 | 適用 | 参照 | — | 規則と個別判断の区別を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 選択肢の説明は本人の決定ではない |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 選択肢の説明は本人の決定ではない |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 選択肢の説明は本人の決定ではない |

関連性：[REL-020009 ↗](#rel-020009) 判断を見直す人が対象を確認できる場合のみ。同じ問いへの回答順を固定し、案ごとの見送り理由と今の前提を比較する。保留と未提示は除く。

**CH-000003 ／ UC-000042 ／ 組B ／ UX-000114/K008 ／ 決定権限者 ／ 指定なし**　人に残る判断の理由と代替案を尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-000129 ↗](#ia-000129) 完了時に残った課題 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-010001 ↗](#ia-010001) 基本理念 | 型 | 適用 | 参照 | — | 基本理念を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010033 ↗](#ia-010033) 規則と個別判断の区別 | 型 | 適用 | 参照 | — | 規則と個別判断の区別を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「人に残る判断の理由と代替案を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 選択肢の説明は本人の決定ではない |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 選択肢の説明は本人の決定ではない |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 選択肢の説明は本人の決定ではない |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 選択肢の説明は本人の決定ではない |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 選択肢の説明は本人の決定ではない |

関連性：[REL-020017 ↗](#rel-020017) 成果を受け取る人が対象を確認できる場合のみ。報告に残る影響から未完了事項の担当と次の判断を探す。今回の受入を妨げるものを先に読む。

**CH-000003 ／ UC-000043 ／ 組A ／ UX-000114/K001 ／ 依頼者 ／ 指定なし**　目標と節目の受入条件を相談して委ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010189 ↗](#ia-010189) 節目の設定基準 | 型 | 適用 | 参照 | — | 節目の設定基準を「目標と節目の受入条件を相談して委ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020074 ↗](#ia-020074) 目標（Objective） | 型 | 直接利用 | 作成 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020075 ↗](#ia-020075) 達成したいこと | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020076 ↗](#ia-020076) 目標の達成評価 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 作成 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020078 ↗](#ia-020078) 到達点の条件 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020082 ↗](#ia-020082) 依頼の内容 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |

関連性：[REL-020016 ↗](#rel-020016) 依頼者が対象を確認できる場合のみ。目標だけでなく節目を指定し、その判定時に対象だった作業と実績を照合する。

**CH-000003 ／ UC-000044 ／ 組A ／ UX-000114/K002 ／ 人 ／ 指定なし**　会話から作業を開始・照会・取消する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010008 ↗](#ia-010008) 作業継続の基準 | 型 | 適用 | 参照 | — | 作業継続の基準を「会話から作業を開始・照会・取消する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020050 ↗](#ia-020050) 作業の基点 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照・作成 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。。処置を依頼したときの識別子で照合 |
| [IA-020082 ↗](#ia-020082) 依頼の内容 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。。処置を依頼したときの識別子で照合 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |

**CH-000003 ／ UC-000044 ／ 組A ／ UX-000114/K005 ／ 人 ／ 指定なし**　会話から作業を開始・照会・取消する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010008 ↗](#ia-010008) 作業継続の基準 | 型 | 適用 | 参照 | — | 作業継続の基準を「会話から作業を開始・照会・取消する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。。処置を依頼したときの識別子で照合 |
| [IA-020082 ↗](#ia-020082) 依頼の内容 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。。処置を依頼したときの識別子で照合 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 受領と成功・採用は別 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |

関連性：[REL-020019 ↗](#rel-020019) 再接続した本人が対象を確認できる場合のみ。照会時の本人と権限を確かめ、受付番号がなくても同じ依頼の手掛かりだけで照合する。

**CH-000003 ／ UC-000044 ／ 組A ／ UX-000114/K007 ／ 人 ／ 指定なし**　会話から作業を開始・照会・取消する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 内部利用 | 参照 | — | 試行・返した版と条件別の結果から、戻す対象と返せる結果を照合。宛先の一致を受入判断にしない |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 同じ会話で依頼・期待版と実際の受領範囲を照合。今回の結果と確認できなければ反映しない |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 同じ会話で依頼・期待版と実際の受領範囲を照合。今回の結果と確認できなければ反映しない |
| [IA-020082 ↗](#ia-020082) 依頼の内容 | 型 | 直接利用 | 参照 | — | 同じ会話で依頼・期待版と実際の受領範囲を照合。今回の結果と確認できなければ反映しない |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 内部利用 | 参照 | — | 実際の処置・試行と受領した版を対応させ、遅着した前回分を除く |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照 | LIF-020006/K001 | 実際の処置・試行と受領した版を対応させ、遅着した前回分を除く |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 同じ会話で依頼・期待版と実際の受領範囲を照合。今回の結果と確認できなければ反映しない |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 同じ会話で依頼・期待版と実際の受領範囲を照合。今回の結果と確認できなければ反映しない |

関連性：[REL-020020 ↗](#rel-020020) 元の会話で依頼・試行と届いた版を照会する場合。結果を受け取っても自動では採用しない。

**CH-000003 ／ UC-000044 ／ 組A ／ UX-000114/K010 ／ 人 ／ 指定なし**　会話から作業を開始・照会・取消する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010008 ↗](#ia-010008) 作業継続の基準 | 型 | 適用 | 参照 | — | 作業継続の基準を「会話から作業を開始・照会・取消する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。。処置を依頼したときの識別子で照合 |
| [IA-020082 ↗](#ia-020082) 依頼の内容 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020090 ↗](#ia-020090) 取消しの依頼 | 型 | 直接利用 | 作成 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020091 ↗](#ia-020091) 取り消したい範囲 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020092 ↗](#ia-020092) 取消しの結果の確認 | 型 | 直接利用 | 参照 | LIF-020011/K003 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 受領と成功・採用は別 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |

**CH-000003 ／ UC-000044 ／ 組A ／ UX-000115/K004 ／ 人 ／ 指定なし**　会話から作業を開始・照会・取消する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010008 ↗](#ia-010008) 作業継続の基準 | 型 | 適用 | 参照 | — | 作業継続の基準を「会話から作業を開始・照会・取消する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020050 ↗](#ia-020050) 作業の基点 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照・作成 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。。処置を依頼したときの識別子で照合 |
| [IA-020082 ↗](#ia-020082) 依頼の内容 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。。処置を依頼したときの識別子で照合 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 受領と成功・採用は別 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | AIへの送付内容と届いた結果を依頼・版・受領先で照合する。 |

**CH-000003 ／ UC-000045 ／ 組A ／ UX-000114/K003 ／ 分担を任せる人 ／ 指定なし**　分担の条件を伝え、代替できる役を相談する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-010007 ↗](#ia-010007) 再委任の基準 | 型 | 適用 | 参照 | — | 再委任の基準を「分担の条件を伝え、代替できる役を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010056 ↗](#ia-010056) エージェント（Agent）による分担 | 型 | 適用 | 参照 | — | エージェント（Agent）による分担を「分担の条件を伝え、代替できる役を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010057 ↗](#ia-010057) 分担に必要な能力 | 型 | 適用 | 参照 | — | 分担に必要な能力を「分担の条件を伝え、代替できる役を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010058 ↗](#ia-010058) 担当の選定基準 | 型 | 適用 | 参照 | — | 担当の選定基準を「分担の条件を伝え、代替できる役を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010059 ↗](#ia-010059) 分担の設計基準 | 型 | 適用 | 参照 | — | 分担の設計基準を「分担の条件を伝え、代替できる役を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020013 ↗](#ia-020013) 分担 | 型 | 直接利用 | 参照・作成 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020014 ↗](#ia-020014) 担当の割り当て | 型 | 直接利用 | 参照・作成 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020015 ↗](#ia-020015) 分担した成果の受け渡し | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020085 ↗](#ia-020085) 作業の目的と条件 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |

関連性：[REL-020011 ↗](#rel-020011) 分担する担当者が対象を確認できる場合のみ。先行作業と競合範囲をたどり、回答待ちによる停止範囲を除く。別作業の権限を借りない。

**CH-000003 ／ UC-000045 ／ 組A ／ UX-000114/K009 ／ 分担を任せる人 ／ 指定なし**　分担の条件を伝え、代替できる役を相談する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-010056 ↗](#ia-010056) エージェント（Agent）による分担 | 型 | 適用 | 参照 | — | エージェント（Agent）による分担を「分担の条件を伝え、代替できる役を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010060 ↗](#ia-010060) 並行作業の調整基準 | 型 | 適用 | 参照 | — | 並行作業の調整基準を「分担の条件を伝え、代替できる役を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010061 ↗](#ia-010061) 成果の統合基準 | 型 | 適用 | 参照 | — | 成果の統合基準を「分担の条件を伝え、代替できる役を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020013 ↗](#ia-020013) 分担 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020014 ↗](#ia-020014) 担当の割り当て | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020015 ↗](#ia-020015) 分担した成果の受け渡し | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020085 ↗](#ia-020085) 作業の目的と条件 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020121 ↗](#ia-020121) 障害の発生点 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |

**CH-000003 ／ UC-000046 ／ 組B ／ UX-000114/K005 ／ 進行を追う人 ／ 指定なし**　元の会話で進行状況と取消後の状態を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010201 ↗](#ia-010201) 作業の停滞を見分ける基準 | 型 | 適用 | 参照 | — | 作業の停滞を見分ける基準を「元の会話で進行状況と取消後の状態を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020089 ↗](#ia-020089) 試行の経過 | 型 | 直接利用 | 参照 | LIF-020011/K004 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |

関連性：[REL-020019 ↗](#rel-020019) 再接続した本人が対象を確認できる場合のみ。照会時の本人と権限を確かめ、受付番号がなくても同じ依頼の手掛かりだけで照合する。

**CH-000003 ／ UC-000046 ／ 組B ／ UX-000114/K010 ／ 進行を追う人 ／ 指定なし**　元の会話で進行状況と取消後の状態を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010201 ↗](#ia-010201) 作業の停滞を見分ける基準 | 型 | 適用 | 参照 | — | 作業の停滞を見分ける基準を「元の会話で進行状況と取消後の状態を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020089 ↗](#ia-020089) 試行の経過 | 型 | 直接利用 | 参照 | LIF-020011/K004 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020090 ↗](#ia-020090) 取消しの依頼 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020092 ↗](#ia-020092) 取消しの結果の確認 | 型 | 直接利用 | 参照 | LIF-020011/K003 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |

**CH-000003 ／ UC-000046 ／ 組B ／ UX-000115/K011 ／ 進行を追う人 ／ 指定なし**　元の会話で進行状況と取消後の状態を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010201 ↗](#ia-010201) 作業の停滞を見分ける基準 | 型 | 適用 | 参照 | — | 作業の停滞を見分ける基準を「元の会話で進行状況と取消後の状態を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020089 ↗](#ia-020089) 試行の経過 | 型 | 直接利用 | 参照 | LIF-020011/K004 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020090 ↗](#ia-020090) 取消しの依頼 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020092 ↗](#ia-020092) 取消しの結果の確認 | 型 | 直接利用 | 参照 | LIF-020011/K003 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |

**CH-000003 ／ UC-000047 ／ 組B ／ UX-000114/K007 ／ 完了を判断する人 ／ 指定なし**　完了した範囲と未確認の点を問い直す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000128 ↗](#ia-000128) 依頼した範囲と実際の結果の照合 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000129 ↗](#ia-000129) 完了時に残った課題 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000136 ↗](#ia-000136) 依存先と利用側への影響 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-010004 ↗](#ia-010004) 信頼と検証 | 型 | 適用 | 参照 | — | 信頼と検証を「完了した範囲と未確認の点を問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010009 ↗](#ia-010009) 自己点検と報告の基準 | 型 | 適用 | 参照 | — | 自己点検と報告の基準を「完了した範囲と未確認の点を問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照 | LIF-000006/K002、LIF-000006/K003 | 別途追跡する残件の処置と完了報告は別 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020093 ↗](#ia-020093) 仕事全体の実行結果（Result） | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |

関連性：[REL-020017 ↗](#rel-020017) 成果を受け取る人が対象を確認できる場合のみ。報告に残る影響から未完了事項の担当と次の判断を探す。今回の受入を妨げるものを先に読む。 ／ [REL-020020 ↗](#rel-020020) 依頼者が対象を確認できる場合のみ。元の依頼・作業・試行を固定し、必要な範囲や版を実際に受け取ったものと比較する。

**CH-000003 ／ UC-000048 ／ 組A ／ UX-000114/K011 ／ 再開を決める人 ／ 指定なし**　切断前の依頼に戻り、前回の結果を尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「切断前の依頼に戻り、前回の結果を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |

**CH-000003 ／ UC-000048 ／ 組A ／ UX-000115/K009 ／ 再開を決める人 ／ 指定なし**　切断前の依頼に戻り、前回の結果を尋ねる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「切断前の依頼に戻り、前回の結果を尋ねる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |

関連性：[REL-020020 ↗](#rel-020020) 依頼者が対象を確認できる場合のみ。元の依頼・作業・試行を固定し、必要な範囲や版を実際に受け取ったものと比較する。

**CH-000003 ／ UC-000049 ／ 組A ／ UX-000114/K011 ／ 人 ／ 指定なし**　元の会話で切断した依頼を照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「元の会話で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「元の会話で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照 | LIF-020016/K003 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |

**CH-000003 ／ UC-000049 ／ 組A ／ UX-000115/K007 ／ 人 ／ 指定なし**　元の会話で切断した依頼を照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「元の会話で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「元の会話で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照 | LIF-020016/K003 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |

**CH-000003 ／ UC-000049 ／ 組A ／ UX-000115/K008 ／ 人 ／ 指定なし**　元の会話で切断した依頼を照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「元の会話で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「元の会話で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照 | LIF-020016/K003 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |

関連性：[REL-020019 ↗](#rel-020019) 再接続した本人が対象を確認できる場合のみ。照会時の本人と権限を確かめ、受付番号がなくても同じ依頼の手掛かりだけで照合する。

**CH-000003 ／ UC-000063 ／ 組A ／ UX-000119/K004 ／ 人 ／ 指定なし**　実行記録をAIと比較検討する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「実行記録をAIと比較検討する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 対話での評価に観測期間、母集団と除外理由を結び、推定と生の事実を分ける。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 保存成立と改善判断の効力を分ける |
| [IA-020098 ↗](#ia-020098) 実行状況の観測記録 | 型 | 直接利用 | 参照 | — | 対話での評価に観測期間、母集団と除外理由を結び、推定と生の事実を分ける。 |
| [IA-020099 ↗](#ia-020099) 観測に基づく改善案 | 型 | 直接利用 | 参照 | — | 対話での評価に観測期間、母集団と除外理由を結び、推定と生の事実を分ける。 |
| [IA-020100 ↗](#ia-020100) 指標ごとの観測 | 型 | 直接利用 | 参照 | — | 対話での評価に観測期間、母集団と除外理由を結び、推定と生の事実を分ける。 |
| [IA-020101 ↗](#ia-020101) 観測の出所 | 型 | 直接利用 | 参照 | — | 対話での評価に観測期間、母集団と除外理由を結び、推定と生の事実を分ける。 |
| [IA-020104 ↗](#ia-020104) 実行記録の保存結果 | 型 | 直接利用 | 参照 | LIF-020013/K001 | 保存成立と改善判断の効力を分ける |

関連性：[REL-020027 ↗](#rel-020027) 改善を判断する人が対象を確認できる場合のみ。案を起こした一件だけでなく全観測の単位、範囲、実測か推定かを照合する。

**CH-000003 ／ UC-000067 ／ 組A ／ UX-000121/K001 ／ 外部送信を判断する人 ／ 指定なし**　送信が必要な理由と送ってよい範囲を相談する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010052 ↗](#ia-010052) 外部への送信 | 型 | 適用 | 参照 | — | 外部への送信を「送信が必要な理由と送ってよい範囲を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010053 ↗](#ia-010053) 送信範囲の選定基準 | 型 | 適用 | 参照 | — | 送信範囲の選定基準を「送信が必要な理由と送ってよい範囲を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010054 ↗](#ia-010054) 送信許可の判定 | 型 | 適用 | 参照 | — | 送信許可の判定を「送信が必要な理由と送ってよい範囲を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010055 ↗](#ia-010055) 送信許可の再確認 | 型 | 適用 | 参照 | — | 送信許可の再確認を「送信が必要な理由と送ってよい範囲を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020026 ↗](#ia-020026) 操作を認める範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020029 ↗](#ia-020029) 送受信の判断 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |

**CH-000003 ／ UC-000067 ／ 組A ／ UX-000121/K003 ／ 外部送信を判断する人 ／ 指定なし**　送信が必要な理由と送ってよい範囲を相談する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010052 ↗](#ia-010052) 外部への送信 | 型 | 適用 | 参照 | — | 外部への送信を「送信が必要な理由と送ってよい範囲を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010053 ↗](#ia-010053) 送信範囲の選定基準 | 型 | 適用 | 参照 | — | 送信範囲の選定基準を「送信が必要な理由と送ってよい範囲を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010054 ↗](#ia-010054) 送信許可の判定 | 型 | 適用 | 参照 | — | 送信許可の判定を「送信が必要な理由と送ってよい範囲を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010055 ↗](#ia-010055) 送信許可の再確認 | 型 | 適用 | 参照 | — | 送信許可の再確認を「送信が必要な理由と送ってよい範囲を相談する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020026 ↗](#ia-020026) 操作を認める範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020029 ↗](#ia-020029) 送受信の判断 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |

**CH-000003 ／ UC-000068 ／ 組B ／ UX-000121/K005 ／ 情報の採否を決める人 ／ 指定なし**　外部情報の裏付けと未確認の点を問い直す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010042 ↗](#ia-010042) 情報の取得と利用 | 型 | 適用 | 参照 | — | 情報の取得と利用を「外部情報の裏付けと未確認の点を問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010043 ↗](#ia-010043) 取得範囲の選定基準 | 型 | 適用 | 参照 | — | 取得範囲の選定基準を「外部情報の裏付けと未確認の点を問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010044 ↗](#ia-010044) 情報源の評価基準 | 型 | 適用 | 参照 | — | 情報源の評価基準を「外部情報の裏付けと未確認の点を問い直す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |
| [IA-020031 ↗](#ia-020031) 取得した情報の評価 | 型 | 直接利用 | 参照 | — | 外部の主張と出所・利用条件・確認結果を分け、会話の引用を採用判断としない。 |

</details>

<details>
<summary>CH-000004 専用操作画面（92場面）</summary>

**CH-000004 ／ UC-000006 ／ 組B ／ UX-000103/K001 ／ 計画担当者 ／ 指定なし**　見直し時期を迎えた構想と判断状況を探す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000032 ↗](#ia-000032) 将来検討する候補 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000113 ↗](#ia-000113) ロードマップ | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000114 ↗](#ia-000114) ロードマップ上の目標 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000115 ↗](#ia-000115) 計画 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-010179 ↗](#ia-010179) ロードマップ管理 | 型 | 適用 | 参照 | — | ロードマップ管理を「見直し時期を迎えた構想と判断状況を探す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010180 ↗](#ia-010180) ロードマップの構成基準 | 型 | 適用 | 参照 | — | ロードマップの構成基準を「見直し時期を迎えた構想と判断状況を探す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010181 ↗](#ia-010181) 優先順位の設定基準 | 型 | 適用 | 参照 | — | 優先順位の設定基準を「見直し時期を迎えた構想と判断状況を探す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 候補の掲載・採用・節目の受入は別 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 候補の掲載・採用・節目の受入は別 |

**CH-000004 ／ UC-000006 ／ 組B ／ UX-000103/K002 ／ 計画担当者 ／ 指定なし**　見直し時期を迎えた構想と判断状況を探す

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000032 ↗](#ia-000032) 将来検討する候補 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000113 ↗](#ia-000113) ロードマップ | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000114 ↗](#ia-000114) ロードマップ上の目標 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-000115 ↗](#ia-000115) 計画 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-010179 ↗](#ia-010179) ロードマップ管理 | 型 | 適用 | 参照 | — | ロードマップ管理を「見直し時期を迎えた構想と判断状況を探す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010180 ↗](#ia-010180) ロードマップの構成基準 | 型 | 適用 | 参照 | — | ロードマップの構成基準を「見直し時期を迎えた構想と判断状況を探す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010181 ↗](#ia-010181) 優先順位の設定基準 | 型 | 適用 | 参照 | — | 優先順位の設定基準を「見直し時期を迎えた構想と判断状況を探す」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 候補の掲載・採用・節目の受入は別 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 一覧上の構想から採用判断の記録に戻し、実施の約束と混同しない。 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 候補の掲載・採用・節目の受入は別 |

関連性：[REL-000006 ↗](#rel-000006) 企画担当が対象を確認できる場合のみ。同じ製品の節目と候補の採否から、採用した期間と範囲だけを計画に照合する。

**CH-000004 ／ UC-000024 ／ 組B ／ UX-000110/K001 ／ 計画担当者 ／ 指定なし**　未完了の仕事をまとめて探し、次の扱いを選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。。参照元の版と箇所を組にして解決する |
| [IA-010182 ↗](#ia-010182) 未完了事項の追跡 | 型 | 適用 | 参照 | — | 未完了事項の追跡を「未完了の仕事をまとめて探し、次の扱いを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010183 ↗](#ia-010183) 未完了事項の登録基準 | 型 | 適用 | 参照 | — | 未完了事項の登録基準を「未完了の仕事をまとめて探し、次の扱いを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010184 ↗](#ia-010184) 採否と進行の区別 | 型 | 適用 | 参照 | — | 採否と進行の区別を「未完了の仕事をまとめて探し、次の扱いを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照 | LIF-000006/K002、LIF-000006/K003 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |

**CH-000004 ／ UC-000024 ／ 組B ／ UX-000110/K002 ／ 計画担当者 ／ 指定なし**　未完了の仕事をまとめて探し、次の扱いを選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。。参照元の版と箇所を組にして解決する |
| [IA-010182 ↗](#ia-010182) 未完了事項の追跡 | 型 | 適用 | 参照 | — | 未完了事項の追跡を「未完了の仕事をまとめて探し、次の扱いを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010183 ↗](#ia-010183) 未完了事項の登録基準 | 型 | 適用 | 参照 | — | 未完了事項の登録基準を「未完了の仕事をまとめて探し、次の扱いを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010184 ↗](#ia-010184) 採否と進行の区別 | 型 | 適用 | 参照 | — | 採否と進行の区別を「未完了の仕事をまとめて探し、次の扱いを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照 | LIF-000006/K002、LIF-000006/K003 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |

**CH-000004 ／ UC-000024 ／ 組B ／ UX-000110/K003 ／ 計画担当者 ／ 指定なし**　未完了の仕事をまとめて探し、次の扱いを選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。。参照元の版と箇所を組にして解決する |
| [IA-010182 ↗](#ia-010182) 未完了事項の追跡 | 型 | 適用 | 参照 | — | 未完了事項の追跡を「未完了の仕事をまとめて探し、次の扱いを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010183 ↗](#ia-010183) 未完了事項の登録基準 | 型 | 適用 | 参照 | — | 未完了事項の登録基準を「未完了の仕事をまとめて探し、次の扱いを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010184 ↗](#ia-010184) 採否と進行の区別 | 型 | 適用 | 参照 | — | 採否と進行の区別を「未完了の仕事をまとめて探し、次の扱いを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照 | LIF-000006/K002、LIF-000006/K003 | 一覧から保留時の記録へ戻り、担当者・再開条件と現在の状態を見比べる。 |

関連性：[REL-020014 ↗](#rel-020014) 残件の担当者が対象を確認できる場合のみ。登録元と再検討条件をたどり、同名でも別の変更から生じた残件を除く。

**CH-000004 ／ UC-000027 ／ 組A ／ UX-000107/K002 ／ 人 ／ 画面**　ブランチと差分を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「ブランチと差分を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020051 ↗](#ia-020051) 切り替え前の仕事と再開に必要な情報 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000004 ／ UC-000027 ／ 組A ／ UX-000107/K003 ／ 人 ／ 画面**　ブランチと差分を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「ブランチと差分を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000004 ／ UC-000027 ／ 組A ／ UX-000107/K004 ／ 人 ／ 画面**　ブランチと差分を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「ブランチと差分を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020055 ↗](#ia-020055) 差分の破棄判断 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000004 ／ UC-000027 ／ 組A ／ UX-000108/K004 ／ 人 ／ 画面**　ブランチと差分を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000131 ↗](#ia-000131) 変更 | 型 | 直接利用 | 参照 | LIF-000007/K001 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-000133 ↗](#ia-000133) 変更対象 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「ブランチと差分を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020051 ↗](#ia-020051) 切り替え前の仕事と再開に必要な情報 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020055 ↗](#ia-020055) 差分の破棄判断 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

関連性：[REL-000003 ↗](#rel-000003) 引き継いだ開発者が対象を確認できる場合のみ。変更対象の基準版と記録された差分の比較元・比較先を照合する。別の作業領域での変更は混ぜない。

**CH-000004 ／ UC-000028 ／ 組A・B ／ UX-000111/K001 ／ 人 ／ 画面**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 会議の登録。引継ぎ元は既存記録。処置を依頼したときの識別子で照合 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |

**CH-000004 ／ UC-000028 ／ 組A・B ／ UX-000111/K005 ／ 人 ／ 画面**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・作成 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 論点の登録、会議記録・論点の一覧と取得。案件を保持。処置を依頼したときの識別子で照合 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |

**CH-000004 ／ UC-000028 ／ 組A・B ／ UX-000111/K009 ／ 人 ／ 画面**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の編集。変更前の版を保持。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 会議記録・論点の編集。変更前の版を保持。処置を依頼したときの識別子で照合 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |

**CH-000004 ／ UC-000028 ／ 組A・B ／ UX-000111/K010 ／ 人 ／ 画面**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「会議記録・論点の登録、編集、削除、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない。処置を依頼したときの識別子で照合 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |

関連性：[REL-020008 ↗](#rel-020008) 記録の管理者が対象を確認できる場合のみ。削除する記録の版と参照元を照合し、別の所管の論点・宿題に削除の許可を広げない。

**CH-000004 ／ UC-000028 ／ 組A・B ／ UX-000111/K011 ／ 人 ／ 画面**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 応答断後に同じ操作の結果を確認。再送しない。処置を依頼したときの識別子で照合 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |

**CH-000004 ／ UC-000029 ／ 組A ／ UX-000107/K006 ／ 人 ／ 画面**　確定した変更を送信する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010054 ↗](#ia-010054) 送信許可の判定 | 型 | 適用 | 参照 | — | 送信許可の判定を「確定した変更を送信する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「確定した変更を送信する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020056 ↗](#ia-020056) 共有先への送信 | 型 | 直接利用 | 作成 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020057 ↗](#ia-020057) 送信する履歴 | 型 | 直接利用 | 参照 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020058 ↗](#ia-020058) 送信結果の照合 | 型 | 直接利用 | 参照 | LIF-020014/K001 | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |

関連性：[REL-020018 ↗](#rel-020018) 開発者が対象を確認できる場合のみ。送信ごとに宛先・履歴・相手側で確認した版を合わせ、手元だけの変更は分ける。

**CH-000004 ／ UC-000030 ／ 組A・B ／ UX-000108/K001 ／ 人 ／ 画面**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-000121 ↗](#ia-000121) 次の判断材料 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-010199 ↗](#ia-010199) 進捗とリスクの管理 | 型 | 適用 | 参照 | — | 進捗とリスクの管理を「案件の現況を把握する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010200 ↗](#ia-010200) 進捗指標の算出基準 | 型 | 適用 | 参照 | — | 進捗指標の算出基準を「案件の現況を把握する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「案件の現況を把握する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020033 ↗](#ia-020033) 案件の基本情報 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020034 ↗](#ia-020034) 案件の参照先 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020038 ↗](#ia-020038) 共有分析 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020039 ↗](#ia-020039) 共有する解釈 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020040 ↗](#ia-020040) 解釈の訂正と移管 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020042 ↗](#ia-020042) 期限の設定履歴 | 型 | 直接利用 | 参照 | LIF-020005/K001 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |
| [IA-020043 ↗](#ia-020043) 日程の評価 | 型 | 直接利用 | 参照 | LIF-020005/K002 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照 | LIF-000006/K002、LIF-000006/K003 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 画面・会話・記録で案件と観測時点をそろえ、古い報告を現在値にしない。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 現況に含む期限・宿題・残件のみ。会議時点とは区別 |

**CH-000004 ／ UC-000030 ／ 組A・B ／ UX-000108/K002 ／ 人 ／ 画面**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照 | — | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 案件の基準時点から残件・期限・未回答の問いをたどる。要約と出典が違えば元の記録を優先 |

**CH-000004 ／ UC-000030 ／ 組A・B ／ UX-000108/K003 ／ 人 ／ 画面**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-000121 ↗](#ia-000121) 次の判断材料 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020038 ↗](#ia-020038) 共有分析 | 型 | 直接利用 | 参照 | — | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 同じ案件の停止理由・判断待ち・再開条件を観測時点とともに確認。記録を取得できないだけでは停止としない |

関連性：[REL-020012 ↗](#rel-020012) 運営担当が同じ案件と時点の残件から停止理由と判断待ちを確かめる。記録不足と停止は別。

**CH-000004 ／ UC-000030 ／ 組A・B ／ UX-000108/K005 ／ 人 ／ 画面**　案件の現況を把握する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議当時の決定と現在の宿題・案件の版と時点を分ける。読めない会議の有無を示さない |

関連性：[REL-020002 ↗](#rel-020002) 会議が属する案件に限り、当時の決定と現在の情報を時点・版で照合。現況の方が古ければ保留。

**CH-000004 ／ UC-000031 ／ 組A ／ UX-000108/K006 ／ 作業を依頼する人 ／ 指定なし**　案件に属する作業先と基点を選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「案件に属する作業先と基点を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「案件に属する作業先と基点を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 識別不能なら再指定。 |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 識別不能なら再指定。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020050 ↗](#ia-020050) 作業の基点 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 内部利用 | 参照 | — | 識別不能なら再指定。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 識別不能なら再指定。 |

**CH-000004 ／ UC-000031 ／ 組A ／ UX-000114/K002 ／ 作業を依頼する人 ／ 指定なし**　案件に属する作業先と基点を選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「案件に属する作業先と基点を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「案件に属する作業先と基点を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |
| [IA-020050 ↗](#ia-020050) 作業の基点 | 型 | 直接利用 | 参照 | — | 発話の略称だけで選択を引き継がず、案件とリポジトリの組を確認する。 |

**CH-000004 ／ UC-000032 ／ 組A ／ UX-000109/K001 ／ 計画担当者 ／ 指定なし**　版と作業を区別して期限を設定・変更する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000115 ↗](#ia-000115) 計画 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-000116 ↗](#ia-000116) 計画の構成 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-000118 ↗](#ia-000118) 計画上の作業項目 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-010187 ↗](#ia-010187) 計画管理 | 型 | 適用 | 参照 | — | 計画管理を「版と作業を区別して期限を設定・変更する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010188 ↗](#ia-010188) 計画範囲の選定基準 | 型 | 適用 | 参照 | — | 計画範囲の選定基準を「版と作業を区別して期限を設定・変更する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010190 ↗](#ia-010190) 期限設定の基準 | 型 | 適用 | 参照 | — | 期限設定の基準を「版と作業を区別して期限を設定・変更する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010191 ↗](#ia-010191) 提供を約束したとみなす条件 | 型 | 適用 | 参照 | — | 提供を約束したとみなす条件を「版と作業を区別して期限を設定・変更する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照・更新 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020042 ↗](#ia-020042) 期限の設定履歴 | 型 | 直接利用 | 作成 | LIF-020005/K001 | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |

**CH-000004 ／ UC-000032 ／ 組A ／ UX-000109/K002 ／ 計画担当者 ／ 指定なし**　版と作業を区別して期限を設定・変更する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000115 ↗](#ia-000115) 計画 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-000116 ↗](#ia-000116) 計画の構成 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-000118 ↗](#ia-000118) 計画上の作業項目 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-010187 ↗](#ia-010187) 計画管理 | 型 | 適用 | 参照 | — | 計画管理を「版と作業を区別して期限を設定・変更する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010188 ↗](#ia-010188) 計画範囲の選定基準 | 型 | 適用 | 参照 | — | 計画範囲の選定基準を「版と作業を区別して期限を設定・変更する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010190 ↗](#ia-010190) 期限設定の基準 | 型 | 適用 | 参照 | — | 期限設定の基準を「版と作業を区別して期限を設定・変更する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010191 ↗](#ia-010191) 提供を約束したとみなす条件 | 型 | 適用 | 参照 | — | 提供を約束したとみなす条件を「版と作業を区別して期限を設定・変更する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照・更新 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020042 ↗](#ia-020042) 期限の設定履歴 | 型 | 直接利用 | 作成 | LIF-020005/K001 | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020043 ↗](#ia-020043) 日程の評価 | 型 | 直接利用 | 参照 | LIF-020005/K002 | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 現在の期限と変更前の期日・当時の実績を別々に示す。 |

関連性：[REL-020007 ↗](#rel-020007) 日程を調整する人が対象を確認できる場合のみ。約束の期限と作業の期限を分け、作業を確認対象にした節目を逆引きし計画に戻る。 ／ [REL-020013 ↗](#rel-020013) 計画担当が対象を確認できる場合のみ。作業と評価時点で有効な期限を選ぶ。現在の期日で過去の完了実績を再解釈しない。

**CH-000004 ／ UC-000033 ／ 組A ／ UX-000109/K002 ／ 日程の判断者 ／ 指定なし**　残作業と期限を比べて見直す範囲を選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000116 ↗](#ia-000116) 計画の構成 | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-000117 ↗](#ia-000117) 目標達成の見通し | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-000118 ↗](#ia-000118) 計画上の作業項目 | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-010187 ↗](#ia-010187) 計画管理 | 型 | 適用 | 参照 | — | 計画管理を「残作業と期限を比べて見直す範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010202 ↗](#ia-010202) 日程見通しの評価基準 | 型 | 適用 | 参照 | — | 日程見通しの評価基準を「残作業と期限を比べて見直す範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010203 ↗](#ia-010203) 計画の見直し基準 | 型 | 適用 | 参照 | — | 計画の見直し基準を「残作業と期限を比べて見直す範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020042 ↗](#ia-020042) 期限の設定履歴 | 型 | 直接利用 | 参照 | LIF-020005/K001 | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020043 ↗](#ia-020043) 日程の評価 | 型 | 直接利用 | 参照 | LIF-020005/K002 | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |

関連性：[REL-020007 ↗](#rel-020007) 日程の判断者が宿題と作業の関係を確かめ、計画版と対象の節目から影響を試算する。未設定・情報不足は未評価。期限の変更は別判断。 ／ [REL-020013 ↗](#rel-020013) 計画担当が対象を確認できる場合のみ。作業と評価時点で有効な期限を選ぶ。現在の期日で過去の完了実績を再解釈しない。

**CH-000004 ／ UC-000033 ／ 組A ／ UX-000109/K003 ／ 日程の判断者 ／ 指定なし**　残作業と期限を比べて見直す範囲を選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000116 ↗](#ia-000116) 計画の構成 | 型 | 直接利用 | 参照 | — | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |
| [IA-000117 ↗](#ia-000117) 目標達成の見通し | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-000118 ↗](#ia-000118) 計画上の作業項目 | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-010187 ↗](#ia-010187) 計画管理 | 型 | 適用 | 参照 | — | 計画管理を「残作業と期限を比べて見直す範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010202 ↗](#ia-010202) 日程見通しの評価基準 | 型 | 適用 | 参照 | — | 日程見通しの評価基準を「残作業と期限を比べて見直す範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010203 ↗](#ia-010203) 計画の見直し基準 | 型 | 適用 | 参照 | — | 計画の見直し基準を「残作業と期限を比べて見直す範囲を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照 | — | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020042 ↗](#ia-020042) 期限の設定履歴 | 型 | 直接利用 | 参照 | LIF-020005/K001 | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020043 ↗](#ia-020043) 日程の評価 | 型 | 直接利用 | 参照 | LIF-020005/K002 | 日程の試算と承認された計画を区別し、会話からの提案で期限を更新しない。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 宿題に結んだ作業から対象の節目と計画版を特定。約束・作業・版の期限は別。根拠不足なら影響は未評価、試算では期日を動かさない |

関連性：[REL-020007 ↗](#rel-020007) 日程の判断者が宿題と作業の関係を確かめ、計画版と対象の節目から影響を試算する。未設定・情報不足は未評価。期限の変更は別判断。

**CH-000004 ／ UC-000034 ／ 組B ／ UX-000111/K002 ／ 会議の参加者 ／ 指定なし**　決定候補の採否と行き先を選び、反映を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010023 ↗](#ia-010023) 判断の管理場所 | 型 | 適用 | 参照 | — | 判断の管理場所を「決定候補の採否と行き先を選び、反映を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「決定候補の採否と行き先を選び、反映を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 作成 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020064 ↗](#ia-020064) 会議で挙がった検討候補 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020065 ↗](#ia-020065) 候補の出所 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020066 ↗](#ia-020066) 候補の振り分け | 型 | 直接利用 | 作成 | LIF-020009/K001 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議で出た案と合意された判断を元の議題からたどる。 |

**CH-000004 ／ UC-000034 ／ 組B ／ UX-000111/K003 ／ 会議の参加者 ／ 指定なし**　決定候補の採否と行き先を選び、反映を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010023 ↗](#ia-010023) 判断の管理場所 | 型 | 適用 | 参照 | — | 判断の管理場所を「決定候補の採否と行き先を選び、反映を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「決定候補の採否と行き先を選び、反映を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020064 ↗](#ia-020064) 会議で挙がった検討候補 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020065 ↗](#ia-020065) 候補の出所 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020066 ↗](#ia-020066) 候補の振り分け | 型 | 直接利用 | 参照 | LIF-020009/K001 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議で出た案と合意された判断を元の議題からたどる。 |

**CH-000004 ／ UC-000034 ／ 組B ／ UX-000111/K011 ／ 会議の参加者 ／ 指定なし**　決定候補の採否と行き先を選び、反映を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010023 ↗](#ia-010023) 判断の管理場所 | 型 | 適用 | 参照 | — | 判断の管理場所を「決定候補の採否と行き先を選び、反映を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「決定候補の採否と行き先を選び、反映を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 会議で出た案と合意された判断を元の議題からたどる。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 会議で出た案と合意された判断を元の議題からたどる。 |

**CH-000004 ／ UC-000035 ／ 組A・B ／ UX-000111/K001 ／ 人 ／ 画面**　会議記録・論点の登録、編集、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の登録、編集、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議の登録。引継ぎ元は既存記録 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議の登録。引継ぎ元は既存記録 |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 会議の登録。引継ぎ元は既存記録 |

関連性：[REL-020001 ↗](#rel-020001) 次の会議を準備する人が対象を確認できる場合のみ。会議が引き継ぐ前回の記録を指定し、締め時点の宿題と現在の進捗を読む。同じ案件で直近というだけでは結ばない。

**CH-000004 ／ UC-000035 ／ 組A・B ／ UX-000111/K005 ／ 人 ／ 画面**　会議記録・論点の登録、編集、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の登録、編集、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・作成 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議を閉じても論点は自動で終了しない |

関連性：[REL-020002 ↗](#rel-020002) 会議後に合流した人が対象を確認できる場合のみ。会議の案件から現況の基準時点・版を選び、当時の決定と比較する。現況の方が古ければ更新を待つ。

**CH-000004 ／ UC-000035 ／ 組A・B ／ UX-000111/K009 ／ 人 ／ 画面**　会議記録・論点の登録、編集、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の登録、編集、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の編集。変更前の版を保持。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議を閉じても論点は自動で終了しない |

**CH-000004 ／ UC-000036 ／ 組A・B ／ UX-000111/K007 ／ 人 ／ 画面**　会議記録の一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010048 ↗](#ia-010048) 保護区分ごとの条件 | 型 | 適用 | 参照 | — | 保護区分ごとの条件を「会議記録の一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録の一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020073 ↗](#ia-020073) 進捗報告に対する依頼者の確認 | 型 | 直接利用 | 参照 | — | 依頼者が確認した報告番号・時点のみ。閲覧と新たな確認の記録は別 |

関連性：[REL-020001 ↗](#rel-020001) 次の会議を準備する人が対象を確認できる場合のみ。会議が引き継ぐ前回の記録を指定し、締め時点の宿題と現在の進捗を読む。同じ案件で直近というだけでは結ばない。 ／ [REL-020003 ↗](#rel-020003) 議論を引き継ぐ人が対象を確認できる場合のみ。論点の管理元と識別子で会議を絞る。IA-020063 議題ごとの記録/K005 の決定が、その論点のIA-020068 論点の経緯/K003 またはIA-020069 論点の検討状況/K004 と同じ判断を指す場合だけ、開催順に議題と結論を読む。一致しなければ対応を保留し、候補を決定とみなさない。 ／ [REL-020005 ↗](#rel-020005) 引き継ぐ人が対象を確認できる場合のみ。会議の終了記録から宿題を絞り、管理元・宿題の識別子・報告番号で確認を結ぶ。

**CH-000004 ／ UC-000037 ／ 組B ／ UX-000111/K008 ／ 宿題の担当者 ／ 指定なし**　引き受けた宿題を選び、報告と確認状況を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000116 ↗](#ia-000116) 計画の構成 | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |
| [IA-010201 ↗](#ia-010201) 作業の停滞を見分ける基準 | 型 | 適用 | 参照 | — | 作業の停滞を見分ける基準を「引き受けた宿題を選び、報告と確認状況を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020041 ↗](#ia-020041) 期限 | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |
| [IA-020073 ↗](#ia-020073) 進捗報告に対する依頼者の確認 | K002 | 直接利用 | 参照 | — | IA-020072/K007の報告番号に対応する確認時点のみ。閲覧を依頼者による確認の記録としない |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 宿題と報告番号を組にする。担当作業の終了と報告ごとの依頼者確認は別 |

関連性：[REL-020005 ↗](#rel-020005) 引き継ぐ人が対象を確認できる場合のみ。会議の終了記録から宿題を絞り、管理元・宿題の識別子・報告番号で確認を結ぶ。

**CH-000004 ／ UC-000037 ／ 組B ／ UX-000111/K011 ／ 宿題の担当者 ／ 指定なし**　引き受けた宿題を選び、報告と確認状況を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010201 ↗](#ia-010201) 作業の停滞を見分ける基準 | 型 | 適用 | 参照 | — | 作業の停滞を見分ける基準を「引き受けた宿題を選び、報告と確認状況を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 報告番号と反映結果を再照合。閲覧は依頼者の確認にならない |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 報告番号と反映結果を再照合。閲覧は依頼者の確認にならない |
| [IA-020073 ↗](#ia-020073) 進捗報告に対する依頼者の確認 | K002 | 直接利用 | 参照 | — | IA-020072/K007の報告番号に対応する確認時点のみ。閲覧を依頼者による確認の記録としない |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 報告番号と反映結果を再照合。閲覧は依頼者の確認にならない |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 内部利用 | 参照 | — | 報告番号と反映結果を再照合。閲覧は依頼者の確認にならない |

**CH-000004 ／ UC-000037 ／ 組C ／ UX-000111/K008 ／ 宿題の依頼者 ／ 指定なし**　報告と結び付いた作業の進み具合と停止理由を見る

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 本人の宿題と報告番号で照合。閲覧は確認の記入にも受入にもならない |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 本人の宿題と報告番号で照合。閲覧は確認の記入にも受入にもならない |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 本人の宿題と報告番号で照合。閲覧は確認の記入にも受入にもならない |
| [IA-020073 ↗](#ia-020073) 進捗報告に対する依頼者の確認 | 型 | 直接利用 | 参照 | — | 本人の宿題と報告番号で照合。閲覧は確認の記入にも受入にもならない |
| [IA-020084 ↗](#ia-020084) 作業（Task） | K002・K003 | 直接利用 | 参照 | — | 宿題で指定された作業だけを照合。担当者名の一致で補わない |
| [IA-020086 ↗](#ia-020086) 作業の進行 | K002・K004・K006・K009 | 直接利用 | 参照 | LIF-020011/K001 | 読める範囲で担当と停止理由・観測時点を確かめる。作業終了は宿題の完了ではない |

関連性：[REL-020006 ↗](#rel-020006) 依頼者が宿題に明示された作業を読める場合に限る。停止理由と報告を比べるだけで、確認の記入・受入にはしない。

**CH-000004 ／ UC-000037 ／ 組D ／ UX-000111/K008 ／ 宿題の依頼者 ／ 指定なし**　対象の報告を指定し、確認した内容を記録する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | 依頼者本人と現在の記入権限を照合 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 元の宿題・約束の依頼者と照合。担当者の報告や完了状態を変更しない |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 元の宿題・約束の依頼者と照合。担当者の報告や完了状態を変更しない |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | K001・K002・K003・K004・K007 | 直接利用 | 参照 | — | 同じ宿題の対象報告を指定。最新報告に自動で置き換えない |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | K005・K008 | 内部利用 | 更新 | LIF-020009/K005 | 指定した報告だけに確認を結び、確認履歴から状態を判定。ほかの回に引き継がない |
| [IA-020073 ↗](#ia-020073) 進捗報告に対する依頼者の確認 | 型 | 直接利用 | 参照・作成 | — | 対象報告に対して本人が確認した時点と内容を追記。応答がなければ先に履歴を照会 |

**CH-000004 ／ UC-000038 ／ 組A・B ／ UX-000111/K010 ／ 人 ／ 画面**　会議記録・論点の削除

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の削除」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「会議記録・論点の削除」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「会議記録・論点の削除」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020027 ↗](#ia-020027) 操作の許可根拠 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |

関連性：[REL-020008 ↗](#rel-020008) 記録の管理者が対象を確認できる場合のみ。削除する記録の版と参照元を照合し、別の所管の論点・宿題に削除の許可を広げない。

**CH-000004 ／ UC-000039 ／ 組A ／ UX-000112/K001 ／ 複数案件の管理者 ／ 指定なし**　複数案件を一覧で比べ、根拠を調べる先を選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000122 ↗](#ia-000122) 案件間の比較 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000123 ↗](#ia-000123) 比較対象の案件 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「複数案件を一覧で比べ、根拠を調べる先を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010200 ↗](#ia-010200) 進捗指標の算出基準 | 型 | 適用 | 参照 | — | 進捗指標の算出基準を「複数案件を一覧で比べ、根拠を調べる先を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「複数案件を一覧で比べ、根拠を調べる先を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020033 ↗](#ia-020033) 案件の基本情報 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020037 ↗](#ia-020037) 参照の限界 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 遅れ・未処置と記録の未取得を区別。非開示案件は除く |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |

**CH-000004 ／ UC-000039 ／ 組A ／ UX-000112/K002 ／ 複数案件の管理者 ／ 指定なし**　複数案件を一覧で比べ、根拠を調べる先を選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000122 ↗](#ia-000122) 案件間の比較 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000123 ↗](#ia-000123) 比較対象の案件 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「複数案件を一覧で比べ、根拠を調べる先を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010200 ↗](#ia-010200) 進捗指標の算出基準 | 型 | 適用 | 参照 | — | 進捗指標の算出基準を「複数案件を一覧で比べ、根拠を調べる先を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「複数案件を一覧で比べ、根拠を調べる先を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 根拠の時点と開示境界。 |
| [IA-020033 ↗](#ia-020033) 案件の基本情報 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる 根拠の時点と開示境界。 |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 根拠の時点と開示境界。 |
| [IA-020037 ↗](#ia-020037) 参照の限界 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる 根拠の時点と開示境界。 |
| [IA-020038 ↗](#ia-020038) 共有分析 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 遅れ・未処置と記録の未取得を区別。非開示案件は除く |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる 根拠の時点と開示境界。 |

関連性：[REL-020015 ↗](#rel-020015) 複数案件の運営者が対象を確認できる場合のみ。同じ集計期間と観点で案件を区別し、要約から各案件で実際に取得した根拠を探す。

**CH-000004 ／ UC-000039 ／ 組A ／ UX-000112/K003 ／ 複数案件の管理者 ／ 指定なし**　複数案件を一覧で比べ、根拠を調べる先を選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000122 ↗](#ia-000122) 案件間の比較 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-000123 ↗](#ia-000123) 比較対象の案件 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「複数案件を一覧で比べ、根拠を調べる先を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010200 ↗](#ia-010200) 進捗指標の算出基準 | 型 | 適用 | 参照 | — | 進捗指標の算出基準を「複数案件を一覧で比べ、根拠を調べる先を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010204 ↗](#ia-010204) 進捗指標の利用限界 | 型 | 適用 | 参照 | — | 進捗指標の利用限界を「複数案件を一覧で比べ、根拠を調べる先を選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020033 ↗](#ia-020033) 案件の基本情報 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020037 ↗](#ia-020037) 参照の限界 | 型 | 直接利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 遅れ・未処置と記録の未取得を区別。非開示案件は除く |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 閲覧可能な案件だけを同じ単位で比較。観測点と不足を示し、非開示件数は伏せる |

**CH-000004 ／ UC-000041 ／ 組B ／ UX-000113/K002 ／ 委任者 ／ 指定なし**　実行可能な範囲を照合し、続行の可否を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「実行可能な範囲を照合し、続行の可否を確認する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010006 ↗](#ia-010006) 委任の基準 | 型 | 適用 | 参照 | — | 委任の基準を「実行可能な範囲を照合し、続行の可否を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010015 ↗](#ia-010015) 自律性の変更基準 | 型 | 適用 | 参照 | — | 自律性の変更基準を「実行可能な範囲を照合し、続行の可否を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020001 ↗](#ia-020001) 委任範囲 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020003 ↗](#ia-020003) 委任の限界 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020085 ↗](#ia-020085) 作業の目的と条件 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |

関連性：[REL-020011 ↗](#rel-020011) 委任者が判断待ち・依存・競合・現在の許可を照合して、任せた範囲で今進められる仕事だけを選ぶ。

**CH-000004 ／ UC-000041 ／ 組B ／ UX-000113/K005 ／ 委任者 ／ 指定なし**　実行可能な範囲を照合し、続行の可否を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「実行可能な範囲を照合し、続行の可否を確認する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010006 ↗](#ia-010006) 委任の基準 | 型 | 適用 | 参照 | — | 委任の基準を「実行可能な範囲を照合し、続行の可否を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010015 ↗](#ia-010015) 自律性の変更基準 | 型 | 適用 | 参照 | — | 自律性の変更基準を「実行可能な範囲を照合し、続行の可否を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020001 ↗](#ia-020001) 委任範囲 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020003 ↗](#ia-020003) 委任の限界 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 参照 | — | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 人が委任した対象とAIが実際に行った処置を、同じ依頼からたどる。 |

**CH-000004 ／ UC-000042 ／ 組A ／ UX-000113/K003 ／ 決定権限者 ／ 指定なし**　重大な影響を確認し、判断事項ごとに回答する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010001 ↗](#ia-010001) 基本理念 | 型 | 適用 | 参照 | — | 基本理念を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010033 ↗](#ia-010033) 規則と個別判断の区別 | 型 | 適用 | 参照 | — | 規則と個別判断の区別を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 判断ごとに影響と権限を確認。回答前 |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 判断ごとに影響と権限を確認。回答前 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 判断ごとに影響と権限を確認。回答前 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 判断ごとに影響と権限を確認。回答前 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 判断ごとに影響と権限を確認。回答前 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照 | — | 判断ごとに影響と権限を確認。回答前 |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 参照 | — | 判断ごとに影響と権限を確認。回答前 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 判断ごとに影響と権限を確認。回答前 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 判断ごとに影響と権限を確認。回答前 |

関連性：[REL-020009 ↗](#rel-020009) 判断を見直す人が対象を確認できる場合のみ。同じ問いへの回答順を固定し、案ごとの見送り理由と今の前提を比較する。保留と未提示は除く。

**CH-000004 ／ UC-000042 ／ 組A ／ UX-000113/K004 ／ 決定権限者 ／ 指定なし**　重大な影響を確認し、判断事項ごとに回答する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010001 ↗](#ia-010001) 基本理念 | 型 | 適用 | 参照 | — | 基本理念を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010033 ↗](#ia-010033) 規則と個別判断の区別 | 型 | 適用 | 参照 | — | 規則と個別判断の区別を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照・作成 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 参照・作成 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 参照・作成 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 判断の反映と実際の処置は別 |

関連性：[REL-020009 ↗](#rel-020009) 判断を見直す人が対象を確認できる場合のみ。同じ問いへの回答順を固定し、案ごとの見送り理由と今の前提を比較する。保留と未提示は除く。 ／ [REL-020010 ↗](#rel-020010) 回答者と担当者が対象を確認できる場合のみ。問いごとに回答の効力と反映先を比べ、別の判断を待つ作業を除く。

**CH-000004 ／ UC-000042 ／ 組A ／ UX-000114/K008 ／ 決定権限者 ／ 指定なし**　重大な影響を確認し、判断事項ごとに回答する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-000129 ↗](#ia-000129) 完了時に残った課題 | 型 | 直接利用 | 参照 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-010001 ↗](#ia-010001) 基本理念 | 型 | 適用 | 参照 | — | 基本理念を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010033 ↗](#ia-010033) 規則と個別判断の区別 | 型 | 適用 | 参照 | — | 規則と個別判断の区別を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010034 ↗](#ia-010034) 判断の記録基準 | 型 | 適用 | 参照 | — | 判断の記録基準を「重大な影響を確認し、判断事項ごとに回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020005 ↗](#ia-020005) 判断の前提 | 型 | 直接利用 | 参照 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020006 ↗](#ia-020006) 判断の選択肢 | 型 | 直接利用 | 参照 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 作成 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020009 ↗](#ia-020009) 判断の根拠と適用範囲 | 型 | 直接利用 | 作成 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020010 ↗](#ia-020010) 選択肢ごとの判断 | 型 | 直接利用 | 作成 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 権限のある項目ごとに決定を残す。反映完了とは別 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 権限のある項目ごとに決定を残す。反映完了とは別 |

関連性：[REL-020010 ↗](#rel-020010) 回答者と担当者が対象を確認できる場合のみ。問いごとに回答の効力と反映先を比べ、別の判断を待つ作業を除く。 ／ [REL-020017 ↗](#rel-020017) 成果を受け取る人が対象を確認できる場合のみ。報告に残る影響から未完了事項の担当と次の判断を探す。今回の受入を妨げるものを先に読む。

**CH-000004 ／ UC-000043 ／ 組B ／ UX-000114/K001 ／ 依頼者 ／ 指定なし**　節目ごとに依頼範囲と実績を比較する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-010189 ↗](#ia-010189) 節目の設定基準 | 型 | 適用 | 参照 | — | 節目の設定基準を「節目ごとに依頼範囲と実績を比較する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020074 ↗](#ia-020074) 目標（Objective） | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020075 ↗](#ia-020075) 達成したいこと | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020076 ↗](#ia-020076) 目標の達成評価 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020078 ↗](#ia-020078) 到達点の条件 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |

関連性：[REL-020016 ↗](#rel-020016) 依頼者が対象を確認できる場合のみ。目標だけでなく節目を指定し、その判定時に対象だった作業と実績を照合する。

**CH-000004 ／ UC-000043 ／ 組B ／ UX-000114/K007 ／ 依頼者 ／ 指定なし**　節目ごとに依頼範囲と実績を比較する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-010189 ↗](#ia-010189) 節目の設定基準 | 型 | 適用 | 参照 | — | 節目の設定基準を「節目ごとに依頼範囲と実績を比較する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020074 ↗](#ia-020074) 目標（Objective） | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020075 ↗](#ia-020075) 達成したいこと | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020076 ↗](#ia-020076) 目標の達成評価 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020078 ↗](#ia-020078) 到達点の条件 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 目標と節目の受入条件をそろえ、個々の作業終了から受入を推測しない。 |

関連性：[REL-020020 ↗](#rel-020020) 依頼者が対象を確認できる場合のみ。元の依頼・作業・試行を固定し、必要な範囲や版を実際に受け取ったものと比較する。

**CH-000004 ／ UC-000045 ／ 組B ／ UX-000114/K004 ／ 分担を任せる人 ／ 指定なし**　役別の進行と独立確認の結果を比べて全体の完了を判断する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-010056 ↗](#ia-010056) エージェント（Agent）による分担 | 型 | 適用 | 参照 | — | エージェント（Agent）による分担を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010060 ↗](#ia-010060) 並行作業の調整基準 | 型 | 適用 | 参照 | — | 並行作業の調整基準を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010061 ↗](#ia-010061) 成果の統合基準 | 型 | 適用 | 参照 | — | 成果の統合基準を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020013 ↗](#ia-020013) 分担 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020014 ↗](#ia-020014) 担当の割り当て | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020015 ↗](#ia-020015) 分担した成果の受け渡し | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020085 ↗](#ia-020085) 作業の目的と条件 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |

**CH-000004 ／ UC-000045 ／ 組B ／ UX-000114/K006 ／ 分担を任せる人 ／ 指定なし**　役別の進行と独立確認の結果を比べて全体の完了を判断する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-010056 ↗](#ia-010056) エージェント（Agent）による分担 | 型 | 適用 | 参照 | — | エージェント（Agent）による分担を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010060 ↗](#ia-010060) 並行作業の調整基準 | 型 | 適用 | 参照 | — | 並行作業の調整基準を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010061 ↗](#ia-010061) 成果の統合基準 | 型 | 適用 | 参照 | — | 成果の統合基準を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020013 ↗](#ia-020013) 分担 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020014 ↗](#ia-020014) 担当の割り当て | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020015 ↗](#ia-020015) 分担した成果の受け渡し | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020074 ↗](#ia-020074) 目標（Objective） | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020077 ↗](#ia-020077) 節目 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020079 ↗](#ia-020079) 節目の受入 | 型 | 直接利用 | 参照 | LIF-020012/K001 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020085 ↗](#ia-020085) 作業の目的と条件 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |

関連性：[REL-020016 ↗](#rel-020016) 依頼者が対象を確認できる場合のみ。目標だけでなく節目を指定し、その判定時に対象だった作業と実績を照合する。

**CH-000004 ／ UC-000045 ／ 組B ／ UX-000114/K007 ／ 分担を任せる人 ／ 指定なし**　役別の進行と独立確認の結果を比べて全体の完了を判断する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-000129 ↗](#ia-000129) 完了時に残った課題 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-010056 ↗](#ia-010056) エージェント（Agent）による分担 | 型 | 適用 | 参照 | — | エージェント（Agent）による分担を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010060 ↗](#ia-010060) 並行作業の調整基準 | 型 | 適用 | 参照 | — | 並行作業の調整基準を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010061 ↗](#ia-010061) 成果の統合基準 | 型 | 適用 | 参照 | — | 成果の統合基準を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020013 ↗](#ia-020013) 分担 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020014 ↗](#ia-020014) 担当の割り当て | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020015 ↗](#ia-020015) 分担した成果の受け渡し | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020085 ↗](#ia-020085) 作業の目的と条件 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |

関連性：[REL-020020 ↗](#rel-020020) 依頼者が対象を確認できる場合のみ。元の依頼・作業・試行を固定し、必要な範囲や版を実際に受け取ったものと比較する。

**CH-000004 ／ UC-000045 ／ 組B ／ UX-000114/K009 ／ 分担を任せる人 ／ 指定なし**　役別の進行と独立確認の結果を比べて全体の完了を判断する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-010056 ↗](#ia-010056) エージェント（Agent）による分担 | 型 | 適用 | 参照 | — | エージェント（Agent）による分担を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010060 ↗](#ia-010060) 並行作業の調整基準 | 型 | 適用 | 参照 | — | 並行作業の調整基準を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010061 ↗](#ia-010061) 成果の統合基準 | 型 | 適用 | 参照 | — | 成果の統合基準を「役別の進行と独立確認の結果を比べて全体の完了を判断する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020013 ↗](#ia-020013) 分担 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020014 ↗](#ia-020014) 担当の割り当て | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020015 ↗](#ia-020015) 分担した成果の受け渡し | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020018 ↗](#ia-020018) 箇所ごとの是正 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020085 ↗](#ia-020085) 作業の目的と条件 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020121 ↗](#ia-020121) 障害の発生点 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 通知の有無によらず、各役の停止理由、判断待ちの相手と再開条件を再取得できるようにする。 |

**CH-000004 ／ UC-000046 ／ 組A ／ UX-000114/K005 ／ 進行を追う人 ／ 指定なし**　依頼を一覧し、停止理由と判断の要否を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010201 ↗](#ia-010201) 作業の停滞を見分ける基準 | 型 | 適用 | 参照 | — | 作業の停滞を見分ける基準を「依頼を一覧し、停止理由と判断の要否を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020089 ↗](#ia-020089) 試行の経過 | 型 | 直接利用 | 参照 | LIF-020011/K004 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |

関連性：[REL-020019 ↗](#rel-020019) 再接続した本人が対象を確認できる場合のみ。照会時の本人と権限を確かめ、受付番号がなくても同じ依頼の手掛かりだけで照合する。

**CH-000004 ／ UC-000046 ／ 組A ／ UX-000114/K008 ／ 進行を追う人 ／ 指定なし**　依頼を一覧し、停止理由と判断の要否を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010201 ↗](#ia-010201) 作業の停滞を見分ける基準 | 型 | 適用 | 参照 | — | 作業の停滞を見分ける基準を「依頼を一覧し、停止理由と判断の要否を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020089 ↗](#ia-020089) 試行の経過 | 型 | 直接利用 | 参照 | LIF-020011/K004 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |

関連性：[REL-020010 ↗](#rel-020010) 回答者と担当者が対象を確認できる場合のみ。問いごとに回答の効力と反映先を比べ、別の判断を待つ作業を除く。

**CH-000004 ／ UC-000046 ／ 組A ／ UX-000115/K011 ／ 進行を追う人 ／ 指定なし**　依頼を一覧し、停止理由と判断の要否を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010201 ↗](#ia-010201) 作業の停滞を見分ける基準 | 型 | 適用 | 参照 | — | 作業の停滞を見分ける基準を「依頼を一覧し、停止理由と判断の要否を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020089 ↗](#ia-020089) 試行の経過 | 型 | 直接利用 | 参照 | LIF-020011/K004 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020090 ↗](#ia-020090) 取消しの依頼 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020092 ↗](#ia-020092) 取消しの結果の確認 | 型 | 直接利用 | 参照 | LIF-020011/K003 | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 進行状況の観測時点と人の判断が必要な期限を分け、古い応答を最新とみなさない。 |

**CH-000004 ／ UC-000047 ／ 組C ／ UX-000114/K007 ／ 完了を判断する人 ／ 指定なし**　受入条件ごとに完了報告と実績を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000127 ↗](#ia-000127) 完了報告 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000128 ↗](#ia-000128) 依頼した範囲と実際の結果の照合 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000129 ↗](#ia-000129) 完了時に残った課題 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-000136 ↗](#ia-000136) 依存先と利用側への影響 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-010004 ↗](#ia-010004) 信頼と検証 | 型 | 適用 | 参照 | — | 信頼と検証を「受入条件ごとに完了報告と実績を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010009 ↗](#ia-010009) 自己点検と報告の基準 | 型 | 適用 | 参照 | — | 自己点検と報告の基準を「受入条件ごとに完了報告と実績を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020044 ↗](#ia-020044) 未完了事項 | 型 | 直接利用 | 参照 | LIF-000006/K001 | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020045 ↗](#ia-020045) 未完了事項の由来 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020046 ↗](#ia-020046) 未完了事項への対応 | 型 | 直接利用 | 参照 | LIF-000006/K002、LIF-000006/K003 | 別途追跡する残件の処置と完了報告は別 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020093 ↗](#ia-020093) 仕事全体の実行結果（Result） | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 完了報告から条件ごとの根拠と未確認範囲に戻す。AIの報告と人の受入は別である。 |

関連性：[REL-020017 ↗](#rel-020017) 成果を受け取る人が対象を確認できる場合のみ。報告に残る影響から未完了事項の担当と次の判断を探す。今回の受入を妨げるものを先に読む。 ／ [REL-020020 ↗](#rel-020020) 依頼者が対象を確認できる場合のみ。元の依頼・作業・試行を固定し、必要な範囲や版を実際に受け取ったものと比較する。

**CH-000004 ／ UC-000048 ／ 組B ／ UX-000114/K009 ／ 再開を決める人 ／ 指定なし**　残る作用を確認し、再試行か回復かを選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「残る作用を確認し、再試行か回復かを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020014 ↗](#ia-020014) 担当の割り当て | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 直接利用 | 参照 | LIF-020011/K001 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020121 ↗](#ia-020121) 障害の発生点 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |

**CH-000004 ／ UC-000048 ／ 組B ／ UX-000115/K009 ／ 再開を決める人 ／ 指定なし**　残る作用を確認し、再試行か回復かを選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「残る作用を確認し、再試行か回復かを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |

関連性：[REL-020020 ↗](#rel-020020) 依頼者が対象を確認できる場合のみ。元の依頼・作業・試行を固定し、必要な範囲や版を実際に受け取ったものと比較する。

**CH-000004 ／ UC-000048 ／ 組B ／ UX-000115/K014 ／ 再開を決める人 ／ 指定なし**　残る作用を確認し、再試行か回復かを選ぶ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「残る作用を確認し、再試行か回復かを選ぶ」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020096 ↗](#ia-020096) 受け取る結果の照合条件 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |

**CH-000004 ／ UC-000049 ／ 組C・D ／ UX-000115/K007 ／ 人 ／ 画面**　共有先で切断した依頼を照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「共有先で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「共有先で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照 | LIF-020016/K003 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |

**CH-000004 ／ UC-000049 ／ 組C・D ／ UX-000115/K008 ／ 人 ／ 画面**　共有先で切断した依頼を照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「共有先で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「共有先で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照 | LIF-020016/K003 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |

関連性：[REL-020019 ↗](#rel-020019) 再接続した本人が対象を確認できる場合のみ。照会時の本人と権限を確かめ、受付番号がなくても同じ依頼の手掛かりだけで照合する。

**CH-000004 ／ UC-000050 ／ 組A・B ／ UX-000115/K001 ／ 人 ／ 画面**　許可対象を確認して利用する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010047 ↗](#ia-010047) 情報の保護 | 型 | 適用 | 参照 | — | 情報の保護を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020123 ↗](#ia-020123) 利用者 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020128 ↗](#ia-020128) 共有対象 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020138 ↗](#ia-020138) 接点での本人確認 | 型 | 内部利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 直接利用 | 参照 | LIF-020016/K003 | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |

**CH-000004 ／ UC-000050 ／ 組A・B ／ UX-000115/K002 ／ 人 ／ 画面**　許可対象を確認して利用する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010047 ↗](#ia-010047) 情報の保護 | 型 | 適用 | 参照 | — | 情報の保護を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020123 ↗](#ia-020123) 利用者 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020128 ↗](#ia-020128) 共有対象 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020138 ↗](#ia-020138) 接点での本人確認 | 型 | 内部利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 直接利用 | 参照 | LIF-020016/K003 | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |

**CH-000004 ／ UC-000050 ／ 組A・B ／ UX-000115/K003 ／ 人 ／ 画面**　許可対象を確認して利用する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010047 ↗](#ia-010047) 情報の保護 | 型 | 適用 | 参照 | — | 情報の保護を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020123 ↗](#ia-020123) 利用者 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020128 ↗](#ia-020128) 共有対象 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020138 ↗](#ia-020138) 接点での本人確認 | 型 | 内部利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 直接利用 | 参照 | LIF-020016/K003 | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |

**CH-000004 ／ UC-000052 ／ 組A ／ UX-000116/K004 ／ 管理者・管理担当 ／ 画面**　権限に応じて一覧を読み、利用者・役割・登録先を変更する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「権限に応じて一覧を読み、利用者・役割・登録先を変更する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「権限に応じて一覧を読み、利用者・役割・登録先を変更する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 現在の管理権限に限る。登録・役割の反映を個別確認 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 内部利用 | 参照 | — | 許可された登録に限定。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 現在の管理権限に限る。登録・役割の反映を個別確認 許可された登録に限定。 |
| [IA-020123 ↗](#ia-020123) 利用者 | 型 | 直接利用 | 参照・更新 | — | 現在の管理権限に限る。登録・役割の反映を個別確認 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 直接利用 | 参照・作成・更新 | — | 登録時の役割付与と変更を区別。現在の管理権限の範囲に限る |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 直接利用 | 作成 | — | 一覧閲覧でも変更でも、その都度本人の明示確認と現在の管理権限が必要。管理担当は管理者を招待できない |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 内部利用 | 参照・作成・更新 | — | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 直接利用 | 参照・作成・更新 | — | 共有先ごとに登録し、解除時にはその登録の効力を更新。現在の権限と反映結果を確認 許可された登録に限定。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 内部利用 | 参照・更新 | — | 許可された登録に限定。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 現在の管理権限に限る。登録・役割の反映を個別確認 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 許可された登録に限定。 |
| [IA-020131 ↗](#ia-020131) 招待 | 型 | 直接利用 | 参照・作成 | — | 管理担当は管理者を招待できない。本人に未結び付けの招待の再発行は管理者のみ。新旧を別件として結ぶ |
| [IA-020132 ↗](#ia-020132) 招待の宛先 | 型 | 直接利用 | 参照・作成 | — | 許された役割と共有先を宛先に結ぶ。再発行時も元の宛先を照合し、招待を本人の登録と混同しない |
| [IA-020133 ↗](#ia-020133) 招待の効力 | K001・K002・K003・K006 | 内部利用 | 作成・更新 | LIF-020016/K002 | 新しい招待に有効範囲を設定。再発行時に旧招待を失効させ、受諾の事実は作らない |

関連性：[REL-020021 ↗](#rel-020021) 管理担当または管理者が対象を確認できる場合のみ。利用先と対象を固定し、閲覧時と変更時で役割の有効期間・許可を照合し直す。

**CH-000004 ／ UC-000052 ／ 組B ／ UX-000116/K004 ／ 管理者 ／ 指定なし**　任意の承認者指定を記録・変更・解除する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 指定なしも選べる。既存の判断履歴は上書きしない。 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 内部利用 | 参照 | — | 指定なしも選べる。既存の判断履歴は上書きしない。 |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 内部利用 | 参照・作成・更新 | — | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 指定なしも選べる。既存の判断履歴は上書きしない。 |
| [IA-020166 ↗](#ia-020166) 再確立の事前指定 | 型 | 直接利用 | 作成・更新 | LIF-020018/K001 | 指定なしも選べる。既存の判断履歴は上書きしない。 |

**CH-000004 ／ UC-000054 ／ 組A ／ UX-000116/K007 ／ 招待された本人 ／ 外部ログイン**　共有画面で招待と本人を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「共有画面で招待と本人を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 招待の届け方は限定しない。共有画面に戻ったとき、招待先、外部で確認した本人、現在の利用資格を照合する。 |
| [IA-020131 ↗](#ia-020131) 招待 | 型 | 直接利用 | 参照 | — | 招待の届け方は限定しない。共有画面に戻ったとき、招待先、外部で確認した本人、現在の利用資格を照合する。 |
| [IA-020132 ↗](#ia-020132) 招待の宛先 | 型 | 直接利用 | 参照 | — | 招待の届け方は限定しない。共有画面に戻ったとき、招待先、外部で確認した本人、現在の利用資格を照合する。 |
| [IA-020133 ↗](#ia-020133) 招待の効力 | 型 | 直接利用 | 参照 | LIF-020016/K002 | 招待の届け方は限定しない。共有画面に戻ったとき、招待先、外部で確認した本人、現在の利用資格を照合する。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 直接利用 | 参照 | — | 招待の届け方は限定しない。共有画面に戻ったとき、招待先、外部で確認した本人、現在の利用資格を照合する。 |
| [IA-020138 ↗](#ia-020138) 接点での本人確認 | 型 | 内部利用 | 参照 | — | 招待の届け方は限定しない。共有画面に戻ったとき、招待先、外部で確認した本人、現在の利用資格を照合する。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 直接利用 | 参照 | LIF-020016/K003 | 招待の到着と現在の利用資格を区別 |

**CH-000004 ／ UC-000057 ／ 組A ／ UX-000117/K003 ／ 管理者・管理担当 ／ 指定なし**　共有環境で役別のAIを選び、有効な構成を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010058 ↗](#ia-010058) 担当の選定基準 | 型 | 適用 | 参照 | — | 担当の選定基準を「共有環境で役別のAIを選び、有効な構成を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010129 ↗](#ia-010129) 設定の継承基準 | 型 | 適用 | 参照 | — | 設定の継承基準を「共有環境で役別のAIを選び、有効な構成を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020088 ↗](#ia-020088) 試行の実施 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 共有時に必要な資格に限る。 |
| [IA-020112 ↗](#ia-020112) 実行環境の構成 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 共有時に必要な資格に限る。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照・更新 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020115 ↗](#ia-020115) AIの候補 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020117 ↗](#ia-020117) 設定項目の指定 | 型 | 直接利用 | 参照 | LIF-020003/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020118 ↗](#ia-020118) AIの構成 | 型 | 直接利用 | 参照・更新 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。。候補の構成と試行に実際に使った構成を区別 |
| [IA-020119 ↗](#ia-020119) 推論設定 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 共有時に必要な資格に限る。 |

**CH-000004 ／ UC-000057 ／ 組A ／ UX-000117/K004 ／ 管理者・管理担当 ／ 指定なし**　共有環境で役別のAIを選び、有効な構成を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010058 ↗](#ia-010058) 担当の選定基準 | 型 | 適用 | 参照 | — | 担当の選定基準を「共有環境で役別のAIを選び、有効な構成を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010129 ↗](#ia-010129) 設定の継承基準 | 型 | 適用 | 参照 | — | 設定の継承基準を「共有環境で役別のAIを選び、有効な構成を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020088 ↗](#ia-020088) 試行の実施 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020112 ↗](#ia-020112) 実行環境の構成 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照・更新 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020115 ↗](#ia-020115) AIの候補 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020117 ↗](#ia-020117) 設定項目の指定 | 型 | 直接利用 | 参照 | LIF-020003/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020118 ↗](#ia-020118) AIの構成 | 型 | 直接利用 | 参照・更新 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。。候補の構成と試行に実際に使った構成を区別 |
| [IA-020119 ↗](#ia-020119) 推論設定 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |

**CH-000004 ／ UC-000057 ／ 組A ／ UX-000117/K006 ／ 管理者・管理担当 ／ 指定なし**　共有環境で役別のAIを選び、有効な構成を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010058 ↗](#ia-010058) 担当の選定基準 | 型 | 適用 | 参照 | — | 担当の選定基準を「共有環境で役別のAIを選び、有効な構成を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010129 ↗](#ia-010129) 設定の継承基準 | 型 | 適用 | 参照 | — | 設定の継承基準を「共有環境で役別のAIを選び、有効な構成を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020088 ↗](#ia-020088) 試行の実施 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020112 ↗](#ia-020112) 実行環境の構成 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照・更新 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020115 ↗](#ia-020115) AIの候補 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020117 ↗](#ia-020117) 設定項目の指定 | 型 | 直接利用 | 参照 | LIF-020003/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020118 ↗](#ia-020118) AIの構成 | 型 | 直接利用 | 参照・更新 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。。候補の構成と試行に実際に使った構成を区別 |
| [IA-020119 ↗](#ia-020119) 推論設定 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |

**CH-000004 ／ UC-000059 ／ 組A ／ UX-000117/K008 ／ 障害の調査者 ／ 指定なし**　画面が使えるときに停止の影響を受ける仕事を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「画面が使えるときに停止の影響を受ける仕事を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020120 ↗](#ia-020120) 障害の影響 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020121 ↗](#ia-020121) 障害の発生点 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |

関連性：[REL-020024 ↗](#rel-020024) 実行を続けたい担当者が対象を確認できる場合のみ。影響を受ける作業の試行で使った環境と機能を確かめ、同じ目的で利用できる代替を読む。

**CH-000004 ／ UC-000064 ／ 組A ／ UX-000120/K001 ／ 本人 ／ 指定なし**　自分のデータとAIの利用範囲を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010045 ↗](#ia-010045) 同意の要否 | 型 | 適用 | 参照 | — | 同意の要否を「自分のデータとAIの利用範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020020 ↗](#ia-020020) 本人の同意 | 型 | 直接利用 | 参照 | LIF-020002/K001 | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020021 ↗](#ia-020021) 同意を求める条件 | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020022 ↗](#ia-020022) 意思表示 | 型 | 直接利用 | 参照 | LIF-020002/K003 | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020036 ↗](#ia-020036) 記録の出所 | 型 | 直接利用 | 参照 | — | 開示を許された情報源の版と取得時点 |

**CH-000004 ／ UC-000064 ／ 組A ／ UX-000120/K002 ／ 本人 ／ 指定なし**　自分のデータとAIの利用範囲を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010045 ↗](#ia-010045) 同意の要否 | 型 | 適用 | 参照 | — | 同意の要否を「自分のデータとAIの利用範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020020 ↗](#ia-020020) 本人の同意 | 型 | 直接利用 | 参照 | LIF-020002/K001 | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020021 ↗](#ia-020021) 同意を求める条件 | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020022 ↗](#ia-020022) 意思表示 | 型 | 直接利用 | 参照 | LIF-020002/K003 | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020036 ↗](#ia-020036) 記録の出所 | 型 | 直接利用 | 参照 | — | 開示を許された情報源の版と取得時点 |

**CH-000004 ／ UC-000064 ／ 組A ／ UX-000121/K002 ／ 本人 ／ 指定なし**　自分のデータとAIの利用範囲を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010045 ↗](#ia-010045) 同意の要否 | 型 | 適用 | 参照 | — | 同意の要否を「自分のデータとAIの利用範囲を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020020 ↗](#ia-020020) 本人の同意 | 型 | 直接利用 | 参照 | LIF-020002/K001 | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020021 ↗](#ia-020021) 同意を求める条件 | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020022 ↗](#ia-020022) 意思表示 | 型 | 直接利用 | 参照 | LIF-020002/K003 | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 現在の設定と実際の利用先・利用時点を記録で照合する。 |
| [IA-020036 ↗](#ia-020036) 記録の出所 | 型 | 直接利用 | 参照 | — | 開示を許された情報源の版と取得時点 |

関連性：[REL-020029 ↗](#rel-020029) 情報の利用を選ぶ本人が対象を確認できる場合のみ。目的・相手・対象別に意思表示の時点と実際の利用を比べる。反映待ちでも撤回した利用は止める。

**CH-000004 ／ UC-000065 ／ 組A ／ UX-000120/K003 ／ 本人 ／ 指定なし**　自分の情報の訂正・削除を依頼する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010046 ↗](#ia-010046) 本人の選択の保障 | 型 | 適用 | 参照 | — | 本人の選択の保障を「自分の情報の訂正・削除を依頼する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「自分の情報の訂正・削除を依頼する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020021 ↗](#ia-020021) 同意を求める条件 | 型 | 直接利用 | 参照 | — | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020023 ↗](#ia-020023) 本人からの訂正・削除依頼 | 型 | 直接利用 | 参照・作成 | — | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020024 ↗](#ia-020024) 訂正・削除を求めた箇所 | 型 | 直接利用 | 参照・作成 | LIF-020010/K003 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020036 ↗](#ia-020036) 記録の出所 | 型 | 直接利用 | 参照 | — | 本人の依頼箇所を受け付けた時点の出所 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。。訂正・削除依頼の番号で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。。訂正・削除依頼の番号で照合 |
| [IA-020093 ↗](#ia-020093) 仕事全体の実行結果（Result） | 型 | 直接利用 | 参照 | — | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 本人の依頼ごとに対象箇所、反映済みと未確認の範囲を追う。 |

関連性：[REL-020028 ↗](#rel-020028) 依頼した本人が対象を確認できる場合のみ。本人と依頼識別子で受付を特定し、訂正か削除か、管理元・箇所・版（なければ取得時点）と実際の操作を照合する。

**CH-000004 ／ UC-000066 ／ 組A ／ UX-000120/K004 ／ 本人 ／ 指定なし**　利用許可を変更・撤回し、未反映の範囲を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010046 ↗](#ia-010046) 本人の選択の保障 | 型 | 適用 | 参照 | — | 本人の選択の保障を「利用許可を変更・撤回し、未反映の範囲を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020020 ↗](#ia-020020) 本人の同意 | 型 | 直接利用 | 参照 | LIF-020002/K001 | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |
| [IA-020021 ↗](#ia-020021) 同意を求める条件 | 型 | 直接利用 | 参照 | — | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |
| [IA-020022 ↗](#ia-020022) 意思表示 | 型 | 直接利用 | 作成 | LIF-020002/K003 | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |
| [IA-020026 ↗](#ia-020026) 操作を認める範囲 | 型 | 直接利用 | 参照 | — | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |

**CH-000004 ／ UC-000066 ／ 組A ／ UX-000120/K005 ／ 本人 ／ 指定なし**　利用許可を変更・撤回し、未反映の範囲を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010046 ↗](#ia-010046) 本人の選択の保障 | 型 | 適用 | 参照 | — | 本人の選択の保障を「利用許可を変更・撤回し、未反映の範囲を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020020 ↗](#ia-020020) 本人の同意 | 型 | 直接利用 | 参照 | LIF-020002/K001 | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |
| [IA-020021 ↗](#ia-020021) 同意を求める条件 | 型 | 直接利用 | 参照 | — | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |
| [IA-020022 ↗](#ia-020022) 意思表示 | 型 | 直接利用 | 作成 | LIF-020002/K003 | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |
| [IA-020026 ↗](#ia-020026) 操作を認める範囲 | 型 | 直接利用 | 参照 | — | 本人の撤回と反映先の確認を分け、反映待ちを利用継続の許可としない。 |

関連性：[REL-020029 ↗](#rel-020029) 情報の利用を選ぶ本人が対象を確認できる場合のみ。目的・相手・対象別に意思表示の時点と実際の利用を比べる。反映待ちでも撤回した利用は止める。

**CH-000004 ／ UC-000067 ／ 組B ／ UX-000121/K003 ／ 外部送信を判断する人 ／ 指定なし**　送信先と情報を確認し、許可と結果を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010052 ↗](#ia-010052) 外部への送信 | 型 | 適用 | 参照 | — | 外部への送信を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010053 ↗](#ia-010053) 送信範囲の選定基準 | 型 | 適用 | 参照 | — | 送信範囲の選定基準を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010054 ↗](#ia-010054) 送信許可の判定 | 型 | 適用 | 参照 | — | 送信許可の判定を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010055 ↗](#ia-010055) 送信許可の再確認 | 型 | 適用 | 参照 | — | 送信許可の再確認を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020026 ↗](#ia-020026) 操作を認める範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020029 ↗](#ia-020029) 送受信の判断 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |

**CH-000004 ／ UC-000067 ／ 組B ／ UX-000121/K004 ／ 外部送信を判断する人 ／ 指定なし**　送信先と情報を確認し、許可と結果を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010052 ↗](#ia-010052) 外部への送信 | 型 | 適用 | 参照 | — | 外部への送信を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010053 ↗](#ia-010053) 送信範囲の選定基準 | 型 | 適用 | 参照 | — | 送信範囲の選定基準を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010054 ↗](#ia-010054) 送信許可の判定 | 型 | 適用 | 参照 | — | 送信許可の判定を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010055 ↗](#ia-010055) 送信許可の再確認 | 型 | 適用 | 参照 | — | 送信許可の再確認を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020026 ↗](#ia-020026) 操作を認める範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020029 ↗](#ia-020029) 送受信の判断 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 会話での同意と実際の送付先・内容の許可を照合する。 |

関連性：[REL-020030 ↗](#rel-020030) 送信を確認する人が対象を確認できる場合のみ。相手・目的・分類・送信時点を固定し、許可した範囲と実際の送受信を比較する。

**CH-000004 ／ UC-000067 ／ 組B ／ UX-000121/K007 ／ 外部送信を判断する人 ／ 指定なし**　送信先と情報を確認し、許可と結果を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010052 ↗](#ia-010052) 外部への送信 | 型 | 適用 | 参照 | — | 外部への送信を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010053 ↗](#ia-010053) 送信範囲の選定基準 | 型 | 適用 | 参照 | — | 送信範囲の選定基準を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010054 ↗](#ia-010054) 送信許可の判定 | 型 | 適用 | 参照 | — | 送信許可の判定を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010055 ↗](#ia-010055) 送信許可の再確認 | 型 | 適用 | 参照 | — | 送信許可の再確認を「送信先と情報を確認し、許可と結果を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020026 ↗](#ia-020026) 操作を認める範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020028 ↗](#ia-020028) 情報の受け渡し | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020029 ↗](#ia-020029) 送受信の判断 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |
| [IA-020030 ↗](#ia-020030) 受け渡した範囲 | 型 | 直接利用 | 参照 | — | 会話での同意と実際の送付先・内容の許可を照合する。 |

**CH-000004 ／ UC-000075 ／ 組B ／ UX-000117/K016 ／ CRDD管理者 ／ 指定なし**　管理範囲で使えるサービスと自分の仕事の可否を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 内部利用 | 参照 | LIF-020015/K001 | 本人の実行可否を調べる際に、必要な機能と構成の確認結果を使う。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 現在の本人と利用資格を照合し、権限外の存在を知らせない。 |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | K001・K002・K003・K004・K006・K007・K010・K012・K013 | 直接利用 | 参照 | LIF-020017/K002、LIF-020017/K003 | 管理対象の影響と本人の操作可否を分ける |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | 型 | 内部利用 | 作成 | LIF-020017/K002、LIF-020017/K003 | 本人と呼び出し元を分け、許可された対象に限り照会結果を組み立てる。 |

**CH-000004 ／ UC-000075 ／ 組C ／ UX-000117/K016 ／ 一般利用者 ／ 指定なし**　自分が使えるサービスと仕事の実行可否を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 内部利用 | 参照 | LIF-020015/K001 | 本人の実行可否を調べる際に、必要な機能と構成の確認結果を使う。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 現在の本人と利用資格を照合し、権限外の存在を知らせない。 |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | K001・K002・K003・K004・K006・K007・K010・K012・K013 | 直接利用 | 参照 | LIF-020017/K002、LIF-020017/K003 | 操作前に自分の範囲で確認する |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | 型 | 内部利用 | 作成 | LIF-020017/K002、LIF-020017/K003 | 本人と呼び出し元を分け、許可された対象に限り照会結果を組み立てる。 |

**CH-000004 ／ UC-000075 ／ 組D ／ UX-000117/K016 ／ 利用者資格のあるホスト運用者 ／ 指定なし**　利用者として自分の仕事の実行可否を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 内部利用 | 参照 | LIF-020015/K001 | 本人の実行可否を調べる際に、必要な機能と構成の確認結果を使う。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 現在の本人と利用資格を照合し、権限外の存在を知らせない。 |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | K001・K002・K003・K004・K006・K007・K010・K012・K013 | 直接利用 | 参照 | LIF-020017/K002、LIF-020017/K003 | 運用権限とは別に利用者として確認する |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | 型 | 内部利用 | 作成 | LIF-020017/K002、LIF-020017/K003 | 本人と呼び出し元を分け、許可された対象に限り照会結果を組み立てる。 |

**CH-000004 ／ UC-000076 ／ 組B ／ UX-000117/K017 ／ CRDD管理者 ／ 指定なし**　管理を許された範囲の停止影響を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 現在の本人と利用資格を照合し、権限外の存在を知らせない。 |
| [IA-020164 ↗](#ia-020164) 共有環境の停止判断と結果 | K001・K003・K013・K016 | 内部利用 | 参照 | — | 対象と版を特定し、全体件数を返さない。 |
| [IA-020165 ↗](#ia-020165) 停止による仕事への影響 | K003・K005・K007 | 直接利用 | 参照 | — | 管理範囲に限定し、作業・個人の内訳を除いた影響のみ。 |

**CH-000004 ／ UC-000076 ／ 組C ／ UX-000117/K017 ／ 一般利用者 ／ 指定なし**　自分の仕事への停止影響を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 現在の本人と利用資格を照合し、権限外の存在を知らせない。 |
| [IA-020164 ↗](#ia-020164) 共有環境の停止判断と結果 | K001・K003・K013・K016 | 内部利用 | 参照 | — | 対象と版を特定し、全体件数を返さない。 |
| [IA-020165 ↗](#ia-020165) 停止による仕事への影響 | K001・K003・K004・K005・K006・K007 | 直接利用 | 参照 | — | 本人の仕事への影響と保全・再開の見通しだけ。 |

**CH-000004 ／ UC-000077 ／ 組A ／ UX-000116/K008 ／ 管理者 ／ 指定なし**　管理を継続できる人に引き継ぐ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 交代前後の実効権限。兼任者も資格別に判定。 |
| [IA-020124 ↗](#ia-020124) 本人の登録 | 型 | 内部利用 | 参照・作成・更新 | — | 登録済みの本人を重ねず、新任時だけ結び付ける。付与と旧権限の失効を別々に確認。 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 内部利用 | 参照・作成・更新 | — | 登録済みの本人を重ねず、新任時だけ結び付ける。付与と旧権限の失効を別々に確認。 |
| [IA-020126 ↗](#ia-020126) 外部の本人確認先 | 型 | 内部利用 | 参照・作成・更新 | — | 登録済みの本人を重ねず、新任時だけ結び付ける。付与と旧権限の失効を別々に確認。 |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 内部利用 | 参照・作成・更新 | — | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 交代前後の実効権限。兼任者も資格別に判定。 |
| [IA-020131 ↗](#ia-020131) 招待 | 型 | 内部利用 | 参照・作成 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020132 ↗](#ia-020132) 招待の宛先 | 型 | 内部利用 | 参照・作成 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020133 ↗](#ia-020133) 招待の効力 | 型 | 内部利用 | 参照・作成・更新 | LIF-020016/K002 | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020134 ↗](#ia-020134) 共有環境の管理状態 | 型 | 内部利用 | 参照 | — | 交代前後の実効権限。兼任者も資格別に判定。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 交代前後の実効権限。兼任者も資格別に判定。 |
| [IA-020167 ↗](#ia-020167) 管理責任の変更 | 型 | 直接利用 | 作成・更新 | LIF-020018/K002、LIF-020018/K003 | 交代前後の実効権限。兼任者も資格別に判定。 |

関連性：[REL-020036 ↗](#rel-020036) 管理者だけが、本人の明示確認と現在の許可の範囲で照合する。

**CH-000004 ／ UC-000078 ／ 組A ／ UX-000116/K009 ／ 正当に失効を指示できる人 ／ 指定なし**　緊急失効の反映を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 内部利用 | 参照・更新 | — | 緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 内部利用 | 参照・作成・更新 | — | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 |
| [IA-020131 ↗](#ia-020131) 招待 | 型 | 内部利用 | 参照 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020132 ↗](#ia-020132) 招待の宛先 | 型 | 内部利用 | 参照 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020133 ↗](#ia-020133) 招待の効力 | 型 | 内部利用 | 参照・更新 | LIF-020016/K002 | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照・更新 | — | 緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照・更新 | LIF-020016/K003 | 緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 |
| [IA-020166 ↗](#ia-020166) 再確立の事前指定 | 型 | 内部利用 | 参照・更新 | LIF-020018/K001 | 緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 |
| [IA-020167 ↗](#ia-020167) 管理責任の変更 | 型 | 直接利用 | 作成・更新 | LIF-020018/K002、LIF-020018/K003 | 緊急失効と反映待ちを区別。失効者の指定と承認は再利用不可。 |

**CH-000004 ／ UC-000079 ／ 組A ／ UX-000116/K010 ／ 後任候補 ／ 指定なし**　管理不能時に再確立を申請する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020124 ↗](#ia-020124) 本人の登録 | 型 | 内部利用 | 参照 | — | 自分の申請だけ。管理者一覧や指定者の名簿を返さない。 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 内部利用 | 参照 | — | 自分の申請だけ。管理者一覧や指定者の名簿を返さない。 |
| [IA-020134 ↗](#ia-020134) 共有環境の管理状態 | 型 | 内部利用 | 参照 | — | 自分の申請だけ。管理者一覧や指定者の名簿を返さない。 |
| [IA-020136 ↗](#ia-020136) 管理者と本人確認先の再設定 | 型 | 内部利用 | 参照 | — | 自分の申請だけ。管理者一覧や指定者の名簿を返さない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 自分の申請だけ。管理者一覧や指定者の名簿を返さない。 |
| [IA-020166 ↗](#ia-020166) 再確立の事前指定 | 型 | 内部利用 | 参照 | LIF-020018/K001 | 自分の申請だけ。管理者一覧や指定者の名簿を返さない。 |
| [IA-020167 ↗](#ia-020167) 管理責任の変更 | K001・K002・K004 | 直接利用 | 作成 | — | 自分の申請だけ。管理者一覧や指定者の名簿を返さない。 |

**CH-000004 ／ UC-000079 ／ 組B ／ UX-000116/K011 ／ 事前指定された承認者 ／ 指定なし**　別人への再確立の可否を決める

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |
| [IA-020124 ↗](#ia-020124) 本人の登録 | 型 | 内部利用 | 参照 | — | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 内部利用 | 参照 | — | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 内部利用 | 参照・作成・更新 | — | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020134 ↗](#ia-020134) 共有環境の管理状態 | 型 | 内部利用 | 参照 | — | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |
| [IA-020136 ↗](#ia-020136) 管理者と本人確認先の再設定 | 型 | 内部利用 | 参照 | — | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |
| [IA-020166 ↗](#ia-020166) 再確立の事前指定 | 型 | 内部利用 | 参照 | LIF-020018/K001 | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |
| [IA-020167 ↗](#ia-020167) 管理責任の変更 | K001・K002・K004・K005 | 直接利用 | 参照・更新 | — | 承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |

**CH-000004 ／ UC-000079 ／ 組C ／ UX-000116/K012 ／ 承認対象の後任者 ／ 指定なし**　承認後の本人確認と管理可否を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |
| [IA-020124 ↗](#ia-020124) 本人の登録 | 型 | 内部利用 | 参照・作成・更新 | — | 登録済みの本人を重ねず、新任時だけ結び付ける。付与と旧権限の失効を別々に確認。 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 内部利用 | 参照・作成・更新 | — | 登録済みの本人を重ねず、新任時だけ結び付ける。付与と旧権限の失効を別々に確認。 |
| [IA-020126 ↗](#ia-020126) 外部の本人確認先 | 型 | 内部利用 | 参照・作成・更新 | — | 登録済みの本人を重ねず、新任時だけ結び付ける。付与と旧権限の失効を別々に確認。 |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 内部利用 | 参照・作成・更新 | — | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |
| [IA-020131 ↗](#ia-020131) 招待 | 型 | 内部利用 | 参照・作成 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020132 ↗](#ia-020132) 招待の宛先 | 型 | 内部利用 | 参照・作成 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020133 ↗](#ia-020133) 招待の効力 | 型 | 内部利用 | 参照・作成・更新 | LIF-020016/K002 | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020134 ↗](#ia-020134) 共有環境の管理状態 | 型 | 内部利用 | 参照 | — | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |
| [IA-020136 ↗](#ia-020136) 管理者と本人確認先の再設定 | 型 | 内部利用 | 参照 | — | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |
| [IA-020166 ↗](#ia-020166) 再確立の事前指定 | 型 | 内部利用 | 参照 | LIF-020018/K001 | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |
| [IA-020167 ↗](#ia-020167) 管理責任の変更 | K001・K002・K007・K014 | 直接利用 | 参照 | LIF-020018/K003 | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |
| [IA-020167 ↗](#ia-020167) 管理責任の変更 | 型 | 内部利用 | 参照・更新 | LIF-020018/K002、LIF-020018/K003 | 付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |

**CH-000004 ／ UC-000080 ／ 組A ／ UX-000116/K013 ／ 管理者 ／ 指定なし**　一人の利用を終え、残務を引き継ぐ

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 内部利用 | 参照 | — | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020124 ↗](#ia-020124) 本人の登録 | 型 | 内部利用 | 参照・更新 | — | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 内部利用 | 参照・更新 | — | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020126 ↗](#ia-020126) 外部の本人確認先 | 型 | 内部利用 | 参照・更新 | — | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 内部利用 | 参照・作成・更新 | — | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020131 ↗](#ia-020131) 招待 | 型 | 内部利用 | 参照 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020132 ↗](#ia-020132) 招待の宛先 | 型 | 内部利用 | 参照 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020133 ↗](#ia-020133) 招待の効力 | 型 | 内部利用 | 参照・更新 | LIF-020016/K002 | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照・更新 | — | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照・更新 | LIF-020016/K003 | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020163 ↗](#ia-020163) 受付済みの実行予定 | 型 | 内部利用 | 参照 | — | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020166 ↗](#ia-020166) 再確立の事前指定 | 型 | 内部利用 | 参照・更新 | LIF-020018/K001 | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020167 ↗](#ia-020167) 管理責任の変更 | 型 | 内部利用 | 参照 | LIF-020018/K002、LIF-020018/K003 | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |
| [IA-020168 ↗](#ia-020168) 利用終了 | 型 | 直接利用 | 作成・更新 | LIF-020018/K003、LIF-020018/K004 | 最後の承認者には再確立不能の可能性を伝え離脱可。最後の管理者の通常解除は不可。確認対象は終了先だけ。履歴、保全対象は削除しない。 |

関連性：[REL-020036 ↗](#rel-020036) 管理者だけが、本人の明示確認と現在の許可の範囲で照合する。

**CH-000004 ／ UC-000081 ／ 組A ／ UX-000116/K014 ／ 移行元・先の各管理者 ／ 指定なし**　移行先で利用を再開できる範囲を決める

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 内部利用 | 参照 | — | 元の依頼から同じ受付・作業・試行・処置を照合。不明なら再依頼しない。 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 元の依頼から同じ受付・作業・試行・処置を照合。不明なら再依頼しない。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 内部利用 | 参照 | LIF-020011/K001 | 元の依頼から同じ受付・作業・試行・処置を照合。不明なら再依頼しない。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 内部利用 | 参照 | — | 元の依頼から同じ受付・作業・試行・処置を照合。不明なら再依頼しない。 |
| [IA-020089 ↗](#ia-020089) 試行の経過 | 型 | 内部利用 | 参照 | LIF-020011/K004 | 元の依頼から同じ受付・作業・試行・処置を照合。不明なら再依頼しない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照 | LIF-020006/K001 | 元の依頼から同じ受付・作業・試行・処置を照合。不明なら再依頼しない。 |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 内部利用 | 参照・作成・更新 | — | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 内部利用 | 参照 | — | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 |
| [IA-020131 ↗](#ia-020131) 招待 | 型 | 内部利用 | 参照 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020132 ↗](#ia-020132) 招待の宛先 | 型 | 内部利用 | 参照 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020133 ↗](#ia-020133) 招待の効力 | 型 | 内部利用 | 参照 | LIF-020016/K002 | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020134 ↗](#ia-020134) 共有環境の管理状態 | 型 | 内部利用 | 参照 | — | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 |
| [IA-020166 ↗](#ia-020166) 再確立の事前指定 | 型 | 内部利用 | 参照 | LIF-020018/K001 | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 |
| [IA-020167 ↗](#ia-020167) 管理責任の変更 | 型 | 内部利用 | 参照 | LIF-020018/K002、LIF-020018/K003 | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 |
| [IA-020168 ↗](#ia-020168) 利用終了 | 型 | 内部利用 | 参照 | LIF-020018/K003、LIF-020018/K004 | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 |
| [IA-020169 ↗](#ia-020169) 共有環境の移行 | 型 | 直接利用 | 作成・更新 | LIF-020018/K004 | 両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 |

関連性：[REL-020037 ↗](#rel-020037) 各管理者は自分の許可範囲だけを調べる。運用者には稼働・受付・件数の集計だけを渡す。

**CH-000004 ／ UC-000082 ／ 組A ／ UX-000116/K015 ／ 管理者 ／ 指定なし**　廃止前に利用終了と引き渡しを確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 内部利用 | 参照・更新 | — | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 内部利用 | 参照・作成・更新 | — | 対象と影響を本人が明示確認し、現在の操作許可を照合。通常ログインだけでは不可。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 内部利用 | 参照 | — | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020131 ↗](#ia-020131) 招待 | 型 | 内部利用 | 参照 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020132 ↗](#ia-020132) 招待の宛先 | 型 | 内部利用 | 参照 | — | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020133 ↗](#ia-020133) 招待の効力 | 型 | 内部利用 | 参照・更新 | LIF-020016/K002 | 該当する招待だけ。再発行元と新しい招待を分け、宛先の一致だけで利用を認めない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照・更新 | — | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照・更新 | LIF-020016/K003 | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020163 ↗](#ia-020163) 受付済みの実行予定 | 型 | 内部利用 | 参照 | — | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020164 ↗](#ia-020164) 共有環境の停止判断と結果 | 型 | 内部利用 | 参照 | LIF-020017/K004、LIF-020010/K001 | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020165 ↗](#ia-020165) 停止による仕事への影響 | 型 | 内部利用 | 参照 | — | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020166 ↗](#ia-020166) 再確立の事前指定 | 型 | 内部利用 | 参照・更新 | LIF-020018/K001 | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020167 ↗](#ia-020167) 管理責任の変更 | 型 | 内部利用 | 参照 | LIF-020018/K002、LIF-020018/K003 | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020168 ↗](#ia-020168) 利用終了 | 型 | 内部利用 | 参照 | LIF-020018/K003、LIF-020018/K004 | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020169 ↗](#ia-020169) 共有環境の移行 | 型 | 内部利用 | 参照 | LIF-020018/K004 | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| [IA-020170 ↗](#ia-020170) 共有環境の廃止 | 型 | 直接利用 | 作成・更新 | LIF-020018/K004 | 移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |

</details>

<details>
<summary>CH-000005 コマンド操作（24場面）</summary>

**CH-000005/K001 ／ UC-000020 ／ 組A ／ UX-000105/K003 ／ 文書の作成者（本人・許可されたAI） ／ 指定なし**　対象を指定して事前検査を実行する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000007 ↗](#ia-000007) 成果物への参照 | 型 | 内部利用 | 参照 | — | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。参照元の版と箇所を組にして解決する |
| [IA-000089 ↗](#ia-000089) 確認結果 | 型 | 直接利用 | 参照 | — | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-000091 ↗](#ia-000091) 観点別の評価 | 型 | 直接利用 | 参照 | — | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-000092 ↗](#ia-000092) 確認の前提 | 型 | 直接利用 | 参照 | — | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-000095 ↗](#ia-000095) 準拠表明 | 型 | 直接利用 | 参照 | LIF-000005/K001 | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-010073 ↗](#ia-010073) 自己点検の基準 | 型 | 適用 | 参照 | — | 自己点検の基準を「対象を指定して事前検査を実行する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010083 ↗](#ia-010083) 文書監査 | 型 | 適用 | 参照 | — | 文書監査を「対象を指定して事前検査を実行する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010084 ↗](#ia-010084) 構造の監査基準 | 型 | 適用 | 参照 | — | 構造の監査基準を「対象を指定して事前検査を実行する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010085 ↗](#ia-010085) 用語の監査基準 | 型 | 適用 | 参照 | — | 用語の監査基準を「対象を指定して事前検査を実行する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010086 ↗](#ia-010086) 参照先と変更の反映を調べる基準 | 型 | 適用 | 参照 | — | 参照先と変更の反映を調べる基準を「対象を指定して事前検査を実行する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010088 ↗](#ia-010088) 確認できなかった範囲の扱い | 型 | 適用 | 参照 | — | 確認できなかった範囲の扱いを「対象を指定して事前検査を実行する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010089 ↗](#ia-010089) 準拠監査 | 型 | 適用 | 参照 | — | 準拠監査を「対象を指定して事前検査を実行する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010090 ↗](#ia-010090) 準拠の必須条件 | 型 | 適用 | 参照 | — | 準拠の必須条件を「対象を指定して事前検査を実行する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010091 ↗](#ia-010091) 準拠の評価基準 | 型 | 適用 | 参照 | — | 準拠の評価基準を「対象を指定して事前検査を実行する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020016 ↗](#ia-020016) 指摘 | 型 | 直接利用 | 参照 | LIF-000003/K001 | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |
| [IA-020019 ↗](#ia-020019) 指摘の影響箇所 | 型 | 直接利用 | 参照 | — | 実行時の対象版・範囲と読める検査結果を結び、未検査と合格を区別する。 |

**CH-000005/K001 ／ UC-000055 ／ 組B ／ UX-000117/K002 ／ 基盤の導入担当者 ／ 指定なし**　同じ版に含まれる代表ツールを起動して結果を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000003 ↗](#ia-000003) 実装と設定を再現するための情報 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-010239 ↗](#ia-010239) 標準の導入 | 型 | 適用 | 参照 | — | 標準の導入を「同じ版に含まれる代表ツールを起動して結果を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010241 ↗](#ia-010241) 初期構築の評価基準 | 型 | 適用 | 参照 | — | 初期構築の評価基準を「同じ版に含まれる代表ツールを起動して結果を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020112 ↗](#ia-020112) 実行環境の構成 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020120 ↗](#ia-020120) 障害の影響 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020147 ↗](#ia-020147) 標準の利用条件 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |

**CH-000005/K001 ／ UC-000055 ／ 組B ／ UX-000117/K006 ／ 基盤の導入担当者 ／ 指定なし**　同じ版に含まれる代表ツールを起動して結果を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000003 ↗](#ia-000003) 実装と設定を再現するための情報 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-010239 ↗](#ia-010239) 標準の導入 | 型 | 適用 | 参照 | — | 標準の導入を「同じ版に含まれる代表ツールを起動して結果を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010241 ↗](#ia-010241) 初期構築の評価基準 | 型 | 適用 | 参照 | — | 初期構築の評価基準を「同じ版に含まれる代表ツールを起動して結果を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020112 ↗](#ia-020112) 実行環境の構成 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020120 ↗](#ia-020120) 障害の影響 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |
| [IA-020147 ↗](#ia-020147) 標準の利用条件 | 型 | 直接利用 | 参照 | — | 手順書の版と起動したツールの版・実行結果を対応付ける。 |

**CH-000005/K002 ／ UC-000048 ／ 組C ／ UX-000117/K009 ／ 復旧担当者 ／ 指定なし**　許可された回復後に同じ仕事の再開可否を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「許可された回復後に同じ仕事の再開可否を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020109 ↗](#ia-020109) 回復対象 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |

**CH-000005/K002 ／ UC-000048 ／ 組C ／ UX-000117/K010 ／ 復旧担当者 ／ 指定なし**　許可された回復後に同じ仕事の再開可否を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000130 ↗](#ia-000130) 完了条件ごとの達成状況 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「許可された回復後に同じ仕事の再開可否を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020109 ↗](#ia-020109) 回復対象 | 型 | 直接利用 | 参照 | — | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 回復で再開する試行と再試行で新しく始める試行を分け、前の結果の遅着を照合する。 |

**CH-000005/K002 ／ UC-000051 ／ 組A ／ UX-000116/K003 ／ ホスト運用者 ／ ホスト端末**　最初の管理者を設定する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「最初の管理者を設定する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「最初の管理者を設定する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 初回応答がなくても重ねて登録しない |
| [IA-020124 ↗](#ia-020124) 本人の登録 | 型 | 直接利用 | 作成 | — | 未設定が確かで既存管理者がいないときだけ。確認不能なら停止 |
| [IA-020125 ↗](#ia-020125) 共有環境の役割 | 型 | 直接利用 | 参照・作成 | — | 管理者が未設定と確かめた環境で最初の管理者の役割を作成。確認不能なら停止 |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 直接利用 | 作成 | — | 未設定が確かで既存管理者がいないときだけ。確認不能なら停止 |
| [IA-020134 ↗](#ia-020134) 共有環境の管理状態 | 型 | 直接利用 | 参照 | — | 未設定が確かで既存管理者がいないときだけ。確認不能なら停止 |
| [IA-020135 ↗](#ia-020135) 初期設定の確認 | 型 | 直接利用 | 参照・更新 | LIF-020016/K001 | 未設定が確かで既存管理者がいないときだけ。確認不能なら停止 |

**CH-000005/K002 ／ UC-000053 ／ 組A ／ UX-000116/K005 ／ 回復権限を持つホスト運用者・既存管理者 ／ ホスト端末**　管理を再開する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010003 ↗](#ia-010003) 決定権限 | 型 | 適用 | 参照 | — | 決定権限を「管理を再開する」の判断に用いる。本人が決められる範囲だけを確かめる |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「管理を再開する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 旧資格の失効と処置結果を確認。未確認なら再設定しない |
| [IA-020126 ↗](#ia-020126) 外部の本人確認先 | 型 | 直接利用 | 参照 | — | 既存の管理者と結び直し旧資格の失効を確認。初期設定に戻さない |
| [IA-020127 ↗](#ia-020127) 管理操作の確認 | 型 | 直接利用 | 作成 | — | 既存の管理者と結び直し旧資格の失効を確認。初期設定に戻さない |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 既存の管理者と結び直し旧資格の失効を確認。初期設定に戻さない |
| [IA-020134 ↗](#ia-020134) 共有環境の管理状態 | 型 | 直接利用 | 参照 | — | 既存の管理者と結び直し旧資格の失効を確認。初期設定に戻さない |
| [IA-020136 ↗](#ia-020136) 管理者と本人確認先の再設定 | 型 | 直接利用 | 作成 | — | 既存の管理者と結び直し旧資格の失効を確認。初期設定に戻さない |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 直接利用 | 参照 | — | 既存の管理者と結び直し旧資格の失効を確認。初期設定に戻さない |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 直接利用 | 参照 | LIF-020016/K003 | 旧資格の失効と処置結果を確認。未確認なら再設定しない |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | K001・K003・K004 | 内部利用 | 更新 | LIF-020016/K003 | 回復時に旧資格を失効させ終了時点と理由を記録。確認不能なら旧資格を再利用せず、初期設定に戻さない |

関連性：[REL-020022 ↗](#rel-020022) 回復権限者が対象を確認できる場合のみ。元の登録と新しい本人確認先を照らし、以前の資格ごとに失効を確かめる。

**CH-000005/K002 ／ UC-000056 ／ 組B ／ UX-000117/K003 ／ 更新担当者 ／ 指定なし**　候補を試し、現在有効な版と区別する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000095 ↗](#ia-000095) 準拠表明 | 型 | 直接利用 | 参照 | LIF-000005/K001 | 適用版を替えた場合に旧版の判定を引き継がない |
| [IA-010037 ↗](#ia-010037) 依存関係の管理 | 型 | 適用 | 参照 | — | 依存関係の管理を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010038 ↗](#ia-010038) 個別に管理する依存関係の選び方 | 型 | 適用 | 参照 | — | 個別に管理する依存関係の選び方を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010039 ↗](#ia-010039) 依存先の版の選択 | 型 | 適用 | 参照 | — | 依存先の版の選択を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010040 ↗](#ia-010040) 依存先の更新基準 | 型 | 適用 | 参照 | — | 依存先の更新基準を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010041 ↗](#ia-010041) 適用状況の追跡基準 | 型 | 適用 | 参照 | — | 適用状況の追跡基準を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010245 ↗](#ia-010245) 適用中の標準の管理と切替 | 型 | 適用 | 参照 | — | 適用中の標準の管理と切替を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010246 ↗](#ia-010246) 適用版の識別基準 | 型 | 適用 | 参照 | — | 適用版の識別基準を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010247 ↗](#ia-010247) 移行範囲の選定基準 | 型 | 適用 | 参照 | — | 移行範囲の選定基準を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010250 ↗](#ia-010250) 適用版の切替判断 | 型 | 適用 | 参照 | — | 適用版の切替判断を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020115 ↗](#ia-020115) AIの候補 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020143 ↗](#ia-020143) 依存先 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020144 ↗](#ia-020144) 依存関係 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照 | LIF-020008/K001 | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020148 ↗](#ia-020148) 適用先での差異 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |

**CH-000005/K002 ／ UC-000056 ／ 組B ／ UX-000117/K006 ／ 更新担当者 ／ 指定なし**　候補を試し、現在有効な版と区別する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000095 ↗](#ia-000095) 準拠表明 | 型 | 直接利用 | 参照 | LIF-000005/K001 | 適用版を替えた場合に旧版の判定を引き継がない |
| [IA-010037 ↗](#ia-010037) 依存関係の管理 | 型 | 適用 | 参照 | — | 依存関係の管理を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010038 ↗](#ia-010038) 個別に管理する依存関係の選び方 | 型 | 適用 | 参照 | — | 個別に管理する依存関係の選び方を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010039 ↗](#ia-010039) 依存先の版の選択 | 型 | 適用 | 参照 | — | 依存先の版の選択を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010040 ↗](#ia-010040) 依存先の更新基準 | 型 | 適用 | 参照 | — | 依存先の更新基準を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010041 ↗](#ia-010041) 適用状況の追跡基準 | 型 | 適用 | 参照 | — | 適用状況の追跡基準を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010245 ↗](#ia-010245) 適用中の標準の管理と切替 | 型 | 適用 | 参照 | — | 適用中の標準の管理と切替を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010246 ↗](#ia-010246) 適用版の識別基準 | 型 | 適用 | 参照 | — | 適用版の識別基準を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010247 ↗](#ia-010247) 移行範囲の選定基準 | 型 | 適用 | 参照 | — | 移行範囲の選定基準を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010250 ↗](#ia-010250) 適用版の切替判断 | 型 | 適用 | 参照 | — | 適用版の切替判断を「候補を試し、現在有効な版と区別する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020115 ↗](#ia-020115) AIの候補 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020143 ↗](#ia-020143) 依存先 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020144 ↗](#ia-020144) 依存関係 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照 | LIF-020008/K001 | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |
| [IA-020148 ↗](#ia-020148) 適用先での差異 | 型 | 直接利用 | 参照 | — | コマンドで試した候補と有効版を分け、確認結果を評価対象に戻す。 |

**CH-000005/K002 ／ UC-000057 ／ 組B ／ UX-000117/K003 ／ ローカル設定者 ／ 指定なし**　単体で手元の構成候補と実際の選択を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010058 ↗](#ia-010058) 担当の選定基準 | 型 | 適用 | 参照 | — | 担当の選定基準を「単体で手元の構成候補と実際の選択を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010129 ↗](#ia-010129) 設定の継承基準 | 型 | 適用 | 参照 | — | 設定の継承基準を「単体で手元の構成候補と実際の選択を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020088 ↗](#ia-020088) 試行の実施 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020112 ↗](#ia-020112) 実行環境の構成 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020115 ↗](#ia-020115) AIの候補 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020117 ↗](#ia-020117) 設定項目の指定 | 型 | 直接利用 | 参照 | LIF-020003/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020118 ↗](#ia-020118) AIの構成 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。。候補の構成と試行に実際に使った構成を区別 |
| [IA-020119 ↗](#ia-020119) 推論設定 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |

**CH-000005/K002 ／ UC-000057 ／ 組B ／ UX-000117/K006 ／ ローカル設定者 ／ 指定なし**　単体で手元の構成候補と実際の選択を照合する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010058 ↗](#ia-010058) 担当の選定基準 | 型 | 適用 | 参照 | — | 担当の選定基準を「単体で手元の構成候補と実際の選択を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010129 ↗](#ia-010129) 設定の継承基準 | 型 | 適用 | 参照 | — | 設定の継承基準を「単体で手元の構成候補と実際の選択を照合する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020088 ↗](#ia-020088) 試行の実施 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020112 ↗](#ia-020112) 実行環境の構成 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020115 ↗](#ia-020115) AIの候補 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020117 ↗](#ia-020117) 設定項目の指定 | 型 | 直接利用 | 参照 | LIF-020003/K001 | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |
| [IA-020118 ↗](#ia-020118) AIの構成 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。。候補の構成と試行に実際に使った構成を区別 |
| [IA-020119 ↗](#ia-020119) 推論設定 | 型 | 直接利用 | 参照 | — | 共有環境と手元の設定範囲を区別し、指定したモデルと実際に使われたモデルを比較する。 |

**CH-000005/K002 ／ UC-000058 ／ 組B ／ UX-000117/K005 ／ 更新担当者 ／ 指定なし**　以前の構成に戻し、復旧結果を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010245 ↗](#ia-010245) 適用中の標準の管理と切替 | 型 | 適用 | 参照 | — | 適用中の標準の管理と切替を「以前の構成に戻し、復旧結果を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010248 ↗](#ia-010248) 切替手順の成立基準 | 型 | 適用 | 参照 | — | 切替手順の成立基準を「以前の構成に戻し、復旧結果を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020120 ↗](#ia-020120) 障害の影響 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照・更新 | LIF-020008/K001 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |

関連性：[REL-020023 ↗](#rel-020023) 環境の運用者が対象を確認できる場合のみ。利用先・切替前の有効版・変更範囲を固定し、復旧後の機能確認と比べる。

**CH-000005/K002 ／ UC-000058 ／ 組B ／ UX-000117/K006 ／ 更新担当者 ／ 指定なし**　以前の構成に戻し、復旧結果を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010245 ↗](#ia-010245) 適用中の標準の管理と切替 | 型 | 適用 | 参照 | — | 適用中の標準の管理と切替を「以前の構成に戻し、復旧結果を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010248 ↗](#ia-010248) 切替手順の成立基準 | 型 | 適用 | 参照 | — | 切替手順の成立基準を「以前の構成に戻し、復旧結果を確認する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照 | LIF-020006/K002 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020116 ↗](#ia-020116) AIの適用判断 | 型 | 直接利用 | 参照 | LIF-020003/K002 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020120 ↗](#ia-020120) 障害の影響 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020145 ↗](#ia-020145) 適用版の切替 | 型 | 直接利用 | 参照・更新 | LIF-020008/K001 | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |
| [IA-020146 ↗](#ia-020146) 標準の適用 | 型 | 直接利用 | 参照 | — | 更新前の構成と復元後に確認した構成・利用可否を対にする。 |

関連性：[REL-020024 ↗](#rel-020024) 実行を続けたい担当者が対象を確認できる場合のみ。影響を受ける作業の試行で使った環境と機能を確かめ、同じ目的で利用できる代替を読む。

**CH-000005/K002 ／ UC-000059 ／ 組B ／ UX-000117/K007 ／ 許可された運用者 ／ 指定なし**　通常の入口を使わずに故障箇所を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「通常の入口を使わずに故障箇所を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020120 ↗](#ia-020120) 障害の影響 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020121 ↗](#ia-020121) 障害の発生点 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |

**CH-000005/K002 ／ UC-000059 ／ 組B ／ UX-000117/K008 ／ 許可された運用者 ／ 指定なし**　通常の入口を使わずに故障箇所を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「通常の入口を使わずに故障箇所を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 直接利用 | 参照 | LIF-020015/K001 | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020114 ↗](#ia-020114) AIの選定 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020120 ↗](#ia-020120) 障害の影響 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020121 ↗](#ia-020121) 障害の発生点 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |
| [IA-020122 ↗](#ia-020122) 仕事別の障害影響 | 型 | 直接利用 | 参照 | — | 通常の入口が停止しても、ホスト側の観測範囲と確認不能な部分を識別できるようにする。 |

関連性：[REL-020024 ↗](#rel-020024) 実行を続けたい担当者が対象を確認できる場合のみ。影響を受ける作業の試行で使った環境と機能を確かめ、同じ目的で利用できる代替を読む。

**CH-000005/K002 ／ UC-000060 ／ 組B ／ UX-000117/K009 ／ 復旧担当者 ／ 指定なし**　対象を再確認して回復・清掃し、残存を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「対象を再確認して回復・清掃し、残存を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020105 ↗](#ia-020105) 作業で生じた残存物 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020106 ↗](#ia-020106) 残存物の発生元と管理者 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020107 ↗](#ia-020107) 残存物の保管条件 | 型 | 直接利用 | 参照 | LIF-020004/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020109 ↗](#ia-020109) 回復対象 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照・作成 | LIF-020006/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |

**CH-000005/K002 ／ UC-000060 ／ 組B ／ UX-000117/K013 ／ 復旧担当者 ／ 指定なし**　対象を再確認して回復・清掃し、残存を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「対象を再確認して回復・清掃し、残存を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020105 ↗](#ia-020105) 作業で生じた残存物 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 不明な所有物を破棄しない。 |
| [IA-020106 ↗](#ia-020106) 残存物の発生元と管理者 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020107 ↗](#ia-020107) 残存物の保管条件 | 型 | 直接利用 | 参照 | LIF-020004/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 不明な所有物を破棄しない。 |
| [IA-020109 ↗](#ia-020109) 回復対象 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照・作成 | LIF-020006/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020111 ↗](#ia-020111) 実行環境 | 型 | 内部利用 | 参照 | — | 不明な所有物を破棄しない。 |

**CH-000005/K002 ／ UC-000060 ／ 組B ／ UX-000117/K014 ／ 復旧担当者 ／ 指定なし**　対象を再確認して回復・清掃し、残存を確かめる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「対象を再確認して回復・清掃し、残存を確かめる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 直接利用 | 参照 | LIF-020002/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020105 ↗](#ia-020105) 作業で生じた残存物 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020106 ↗](#ia-020106) 残存物の発生元と管理者 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020107 ↗](#ia-020107) 残存物の保管条件 | 型 | 直接利用 | 参照 | LIF-020004/K001 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020109 ↗](#ia-020109) 回復対象 | 型 | 直接利用 | 参照 | — | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照・作成 | LIF-020006/K002 | 清掃対象とその所有者、終了後に残った資源と観測不能を区別する。 |

関連性：[REL-020025 ↗](#rel-020025) 運用担当が対象を確認できる場合のみ。所有者・生成した試行・資源の識別を保ち、保持条件と実際の処置を照合する。

**CH-000005/K002 ／ UC-000061 ／ 組B ／ UX-000117/K013 ／ 実行環境の管理者 ／ 指定なし**　使用状況を確認し、許可されたデータだけ手動で清掃する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「使用状況を確認し、許可されたデータだけ手動で清掃する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「使用状況を確認し、許可されたデータだけ手動で清掃する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020105 ↗](#ia-020105) 作業で生じた残存物 | 型 | 直接利用 | 参照・削除 | — | 対象の利用状況と保持条件を実行直前に再確認し、記録上の削除だけで完了としない。 |
| [IA-020106 ↗](#ia-020106) 残存物の発生元と管理者 | 型 | 直接利用 | 参照 | — | 対象の利用状況と保持条件を実行直前に再確認し、記録上の削除だけで完了としない。 |
| [IA-020107 ↗](#ia-020107) 残存物の保管条件 | 型 | 直接利用 | 参照 | LIF-020004/K001 | 対象の利用状況と保持条件を実行直前に再確認し、記録上の削除だけで完了としない。 |
| [IA-020110 ↗](#ia-020110) 回復の経過 | 型 | 直接利用 | 参照・作成 | LIF-020006/K002 | 対象の利用状況と保持条件を実行直前に再確認し、記録上の削除だけで完了としない。 |

**CH-000005/K002 ／ UC-000074 ／ 組A ／ UX-000117/K015 ／ ホスト運用者 ／ 指定なし**　設定済みの共有環境を起動して利用開始を判断する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | K001・K004・K005・K006・K007・K008 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 同じ依頼で再照会し、操作の受付を稼働・停止の証拠にしない。 |
| [IA-020160 ↗](#ia-020160) 共有サーバーの稼働確認 | 型 | 直接利用 | 参照・作成 | LIF-020017/K001 | ホストで対象を確認して開始し、サービスを案内できるか判断する |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | K001・K002・K003・K004・K010 | 直接利用 | 参照 | LIF-020017/K002 | 確認対象のサービスの応答を調べ、利用者別の情報は見せない。 |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | K001・K002・K003・K004・K010・K013 | 内部利用 | 作成 | LIF-020017/K002 | ホストで対象を確認して開始し、サービスを案内できるか判断する |

関連性：[REL-020034 ↗](#rel-020034) 別個体や古い応答を混ぜず、本人別の可否は開示しない。

**CH-000005/K002 ／ UC-000075 ／ 組A ／ UX-000117/K016 ／ ホスト運用者 ／ 指定なし**　担当サーバーの稼働と必要なサービスの応答を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020160 ↗](#ia-020160) 共有サーバーの稼働確認 | 型 | 直接利用 | 参照・作成 | LIF-020017/K001 | 稼働の観測を利用者の接続から独立させる |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | K001・K002・K003・K004・K010 | 直接利用 | 参照 | LIF-020017/K002 | 確認対象のサービスの応答を調べ、利用者別の情報は見せない。 |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | K001・K002・K003・K004・K010・K013 | 内部利用 | 作成 | LIF-020017/K002 | 稼働の観測を利用者の接続から独立させる |

関連性：[REL-020034 ↗](#rel-020034) 別個体や古い応答を混ぜず、本人別の可否は開示しない。

**CH-000005/K002 ／ UC-000076 ／ 組A ／ UX-000117/K017 ／ ホスト運用者 ／ 指定なし**　仕事と受付への影響から停止するか決める

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 内部利用 | 参照 | — | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 内部利用 | 参照 | — | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020105 ↗](#ia-020105) 作業で生じた残存物 | 型 | 内部利用 | 参照 | — | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 内部利用 | 参照 | — | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020163 ↗](#ia-020163) 受付済みの実行予定 | 型 | 内部利用 | 参照 | — | 実行開始前の一回分を識別し、集計に反映する。 |
| [IA-020164 ↗](#ia-020164) 共有環境の停止判断と結果 | K001・K002・K003・K004・K005・K006・K008・K009・K015・K016 | 直接利用 | 参照・作成 | — | 担当範囲を時点・版で照合。延期時は判断まで。内容を含まない運用集計だけを扱う。 |
| [IA-020164 ↗](#ia-020164) 共有環境の停止判断と結果 | K007・K013・K014 | 内部利用 | 参照・作成 | — | 集計根拠を運用者に開示しない。 |
| [IA-020165 ↗](#ia-020165) 停止による仕事への影響 | 型 | 内部利用 | 参照・作成 | — | 内容を読まず対象全体への影響を判断する |

**CH-000005/K002 ／ UC-000076 ／ 組D ／ UX-000117/K018 ／ ホスト運用者 ／ 指定なし**　停止を実施して結果と残る処置を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 内部利用 | 参照 | — | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 内部利用 | 参照 | — | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | K001・K004・K005・K006・K007・K008 | 内部利用 | 参照・作成・更新 | LIF-020006/K001 | 同じ依頼で再照会し、操作の受付を稼働・停止の証拠にしない。 |
| [IA-020105 ↗](#ia-020105) 作業で生じた残存物 | 型 | 内部利用 | 参照 | — | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 内部利用 | 参照 | — | 受付・作業・試行と保全対象の照合に限る。運用者には個別内容を返さない。 |
| [IA-020160 ↗](#ia-020160) 共有サーバーの稼働確認 | 型 | 直接利用 | 参照・作成 | LIF-020017/K001 | 停止対象のサービスが応答しなくても結果を調べ直せるようにする |
| [IA-020163 ↗](#ia-020163) 受付済みの実行予定 | 型 | 内部利用 | 参照 | — | 実行開始前の一回分を識別し、集計に反映する。 |
| [IA-020164 ↗](#ia-020164) 共有環境の停止判断と結果 | K001・K002・K003・K004・K005・K006・K008・K009・K010・K011・K012・K015・K016・K017・K018 | 直接利用 | 参照・作成 | LIF-020017/K004、LIF-020010/K001 | 担当範囲を時点・版で照合。受付と処理経過を確認し、依頼済みなら再送しない。内容を含まない運用集計だけを扱う。 |
| [IA-020164 ↗](#ia-020164) 共有環境の停止判断と結果 | K007・K013・K014 | 内部利用 | 参照・作成 | — | 集計根拠を運用者に開示しない。 |
| [IA-020165 ↗](#ia-020165) 停止による仕事への影響 | 型 | 内部利用 | 参照・作成 | — | 停止対象のサービスが応答しなくても結果を調べ直せるようにする |

関連性：[REL-020035 ↗](#rel-020035) 個別案件・本人・内容・件数の内訳を特定できない集計だけを渡す。

**CH-000005/K002 ／ UC-000081 ／ 組B ／ UX-000116/K014 ／ ホスト運用者 ／ 指定なし**　切替前後の稼働と未完了件数を確認する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020160 ↗](#ia-020160) 共有サーバーの稼働確認 | 型 | 直接利用 | 参照 | LIF-020017/K001 | 対象個体、受付状況と集計まで。個別内容を見せない。 |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | 型 | 内部利用 | 参照 | LIF-020017/K002、LIF-020017/K003 | 対象個体、受付状況と集計まで。個別内容を見せない。 |
| [IA-020163 ↗](#ia-020163) 受付済みの実行予定 | 型 | 内部利用 | 参照 | — | 対象個体、受付状況と集計まで。個別内容を見せない。 |
| [IA-020165 ↗](#ia-020165) 停止による仕事への影響 | 型 | 内部利用 | 参照 | — | 対象個体、受付状況と集計まで。個別内容を見せない。 |
| [IA-020169 ↗](#ia-020169) 共有環境の移行 | K001・K004・K007・K011 | 直接利用 | 参照 | — | 対象個体、受付状況と集計まで。個別内容を見せない。 |

</details>

<details>
<summary>CH-000006 システム連携（38場面）</summary>

**CH-000006/K001 ／ UC-000027 ／ 組D ／ UX-000107/K002 ／ 許可された既存連携元 ／ HTTP API**　公開済みの差分照会・ステージ・解除・取り込み

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「公開済みの差分照会・ステージ・解除・取り込み」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020051 ↗](#ia-020051) 切り替え前の仕事と再開に必要な情報 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000006/K001 ／ UC-000027 ／ 組D ／ UX-000107/K003 ／ 許可された既存連携元 ／ HTTP API**　公開済みの差分照会・ステージ・解除・取り込み

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「公開済みの差分照会・ステージ・解除・取り込み」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000006/K001 ／ UC-000027 ／ 組D ／ UX-000107/K004 ／ 許可された既存連携元 ／ HTTP API**　公開済みの差分照会・ステージ・解除・取り込み

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「公開済みの差分照会・ステージ・解除・取り込み」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照・更新 | LIF-020014/K002 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000006/K001 ／ UC-000028 ／ 組A・B ／ UX-000111/K001 ／ 外部アプリ ／ HTTP API**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 会議の登録。引継ぎ元は既存記録。処置を依頼したときの識別子で照合 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |

**CH-000006/K001 ／ UC-000028 ／ 組A・B ／ UX-000111/K005 ／ 外部アプリ ／ HTTP API**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・作成 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 論点の登録、会議記録・論点の一覧と取得。案件を保持。処置を依頼したときの識別子で照合 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |

**CH-000006/K001 ／ UC-000028 ／ 組A・B ／ UX-000111/K009 ／ 外部アプリ ／ HTTP API**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の編集。変更前の版を保持。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 会議記録・論点の編集。変更前の版を保持。処置を依頼したときの識別子で照合 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |

**CH-000006/K001 ／ UC-000028 ／ 組A・B ／ UX-000111/K010 ／ 外部アプリ ／ HTTP API**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「会議記録・論点の登録、編集、削除、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない。処置を依頼したときの識別子で照合 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |

関連性：[REL-020008 ↗](#rel-020008) 記録の管理者が許可済みの連携元を通じて対象を確認できる場合のみ。削除する記録の版と参照元を照合し、別の所管の論点・宿題に削除の許可を広げない。

**CH-000006/K001 ／ UC-000028 ／ 組A・B ／ UX-000111/K011 ／ 外部アプリ ／ HTTP API**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 応答断後に同じ操作の結果を確認。再送しない。処置を依頼したときの識別子で照合 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |

**CH-000006/K001 ／ UC-000029 ／ 組D ／ UX-000107/K006 ／ 許可された既存連携元 ／ HTTP API**　公開済みのコミット・設定済み送信先への通常送信

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010054 ↗](#ia-010054) 送信許可の判定 | 型 | 適用 | 参照 | — | 送信許可の判定を「公開済みのコミット・設定済み送信先への通常送信」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「公開済みのコミット・設定済み送信先への通常送信」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020056 ↗](#ia-020056) 共有先への送信 | 型 | 直接利用 | 作成 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020057 ↗](#ia-020057) 送信する履歴 | 型 | 直接利用 | 参照 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020058 ↗](#ia-020058) 送信結果の照合 | 型 | 直接利用 | 参照 | LIF-020014/K001 | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |

関連性：[REL-020018 ↗](#rel-020018) 開発者が許可済みの連携元を通じて対象を確認できる場合のみ。送信ごとに宛先・履歴・相手側で確認した版を合わせ、手元だけの変更は分ける。

**CH-000006/K001 ／ UC-000035 ／ 組A・B ／ UX-000111/K001 ／ 外部アプリ ／ HTTP API**　会議記録・論点の登録、編集、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の登録、編集、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議の登録。引継ぎ元は既存記録 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議の登録。引継ぎ元は既存記録 |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 会議の登録。引継ぎ元は既存記録 |

関連性：[REL-020001 ↗](#rel-020001) 次の会議を準備する人が許可済みの連携元を通じて対象を確認できる場合のみ。会議が引き継ぐ前回の記録を指定し、締め時点の宿題と現在の進捗を読む。同じ案件で直近というだけでは結ばない。

**CH-000006/K001 ／ UC-000035 ／ 組A・B ／ UX-000111/K005 ／ 外部アプリ ／ HTTP API**　会議記録・論点の登録、編集、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の登録、編集、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・作成 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議を閉じても論点は自動で終了しない |

関連性：[REL-020002 ↗](#rel-020002) 会議後に合流した人が許可済みの連携元を通じて対象を確認できる場合のみ。会議の案件から現況の基準時点・版を選び、当時の決定と比較する。現況の方が古ければ更新を待つ。

**CH-000006/K001 ／ UC-000035 ／ 組A・B ／ UX-000111/K009 ／ 外部アプリ ／ HTTP API**　会議記録・論点の登録、編集、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の登録、編集、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の編集。変更前の版を保持。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議を閉じても論点は自動で終了しない |

**CH-000006/K001 ／ UC-000036 ／ 組A・B ／ UX-000111/K007 ／ 外部アプリ ／ HTTP API**　会議記録の一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010048 ↗](#ia-010048) 保護区分ごとの条件 | 型 | 適用 | 参照 | — | 保護区分ごとの条件を「会議記録の一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録の一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020073 ↗](#ia-020073) 進捗報告に対する依頼者の確認 | 型 | 直接利用 | 参照 | — | 依頼者が確認した報告番号・時点のみ。閲覧と新たな確認の記録は別 |

関連性：[REL-020001 ↗](#rel-020001) 次の会議を準備する人が許可済みの連携元を通じて対象を確認できる場合のみ。会議が引き継ぐ前回の記録を指定し、締め時点の宿題と現在の進捗を読む。同じ案件で直近というだけでは結ばない。 ／ [REL-020003 ↗](#rel-020003) 議論を引き継ぐ人が許可済みの連携元を通じて対象を確認できる場合のみ。論点の管理元と識別子で会議を絞る。IA-020063 議題ごとの記録/K005 の決定が、その論点のIA-020068 論点の経緯/K003 またはIA-020069 論点の検討状況/K004 と同じ判断を指す場合だけ、開催順に議題と結論を読む。一致しなければ対応を保留し、候補を決定とみなさない。 ／ [REL-020005 ↗](#rel-020005) 引き継ぐ人が許可済みの連携元を通じて対象を確認できる場合のみ。会議の終了記録から宿題を絞り、管理元・宿題の識別子・報告番号で確認を結ぶ。

**CH-000006/K001 ／ UC-000038 ／ 組A・B ／ UX-000111/K010 ／ 外部アプリ ／ HTTP API**　会議記録・論点の削除

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の削除」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「会議記録・論点の削除」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「会議記録・論点の削除」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020027 ↗](#ia-020027) 操作の許可根拠 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |

関連性：[REL-020008 ↗](#rel-020008) 記録の管理者が許可済みの連携元を通じて対象を確認できる場合のみ。削除する記録の版と参照元を照合し、別の所管の論点・宿題に削除の許可を広げない。

**CH-000006/K002 ／ UC-000027 ／ 組C ／ UX-000107/K002 ／ AIツール ／ MCP**　専用画面なしで同じ文書・記録と公開済み機能を使う

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020051 ↗](#ia-020051) 切り替え前の仕事と再開に必要な情報 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000006/K002 ／ UC-000027 ／ 組C ／ UX-000107/K003 ／ AIツール ／ MCP**　専用画面なしで同じ文書・記録と公開済み機能を使う

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000006/K002 ／ UC-000027 ／ 組C ／ UX-000107/K004 ／ AIツール ／ MCP**　専用画面なしで同じ文書・記録と公開済み機能を使う

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010158 ↗](#ia-010158) 実行の再現基準 | 型 | 適用 | 参照 | — | 実行の再現基準を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020048 ↗](#ia-020048) 履歴の比較 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020049 ↗](#ia-020049) 作業領域 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020053 ↗](#ia-020053) 変更部分 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020054 ↗](#ia-020054) 変更部分の反映 | 型 | 直接利用 | 参照 | LIF-020014/K002 | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |
| [IA-020055 ↗](#ia-020055) 差分の破棄判断 | 型 | 直接利用 | 参照 | — | 画面と既存連携でブランチ、差分、ステージ、競合、未コミットの状態を照合する。外部エディターで未保存の変更を取得済みとしない。 |

**CH-000006/K002 ／ UC-000028 ／ 組A・B ／ UX-000111/K001 ／ AIツール ／ MCP**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 会議の登録。引継ぎ元は既存記録。処置を依頼したときの識別子で照合 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |

**CH-000006/K002 ／ UC-000028 ／ 組A・B ／ UX-000111/K005 ／ AIツール ／ MCP**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・作成 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 論点の登録、会議記録・論点の一覧と取得。案件を保持。処置を依頼したときの識別子で照合 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |

**CH-000006/K002 ／ UC-000028 ／ 組A・B ／ UX-000111/K009 ／ AIツール ／ MCP**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の編集。変更前の版を保持。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 会議記録・論点の編集。変更前の版を保持。処置を依頼したときの識別子で照合 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |

**CH-000006/K002 ／ UC-000028 ／ 組A・B ／ UX-000111/K010 ／ AIツール ／ MCP**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「会議記録・論点の登録、編集、削除、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない。処置を依頼したときの識別子で照合 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |

関連性：[REL-020008 ↗](#rel-020008) 記録の管理者が許可済みの連携元を通じて対象を確認できる場合のみ。削除する記録の版と参照元を照合し、別の所管の論点・宿題に削除の許可を広げない。

**CH-000006/K002 ／ UC-000028 ／ 組A・B ／ UX-000111/K011 ／ AIツール ／ MCP**　会議記録・論点の登録、編集、削除、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000038 ↗](#ia-000038) 接点 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-000039 ↗](#ia-000039) 接点での行為 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-000040 ↗](#ia-000040) 接点間の引き継ぎと結果確認 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照 | LIF-020010/K001 | 応答断後に同じ操作の結果を確認。再送しない。処置を依頼したときの識別子で照合 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 応答断後に同じ操作の結果を確認。再送しない |

**CH-000006/K002 ／ UC-000029 ／ 組C ／ UX-000107/K006 ／ AIツール ／ MCP**　専用画面なしで同じ文書・記録と公開済み機能を使う

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010054 ↗](#ia-010054) 送信許可の判定 | 型 | 適用 | 参照 | — | 送信許可の判定を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「専用画面なしで同じ文書・記録と公開済み機能を使う」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020052 ↗](#ia-020052) 差分 | 型 | 直接利用 | 参照 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020056 ↗](#ia-020056) 共有先への送信 | 型 | 直接利用 | 作成 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020057 ↗](#ia-020057) 送信する履歴 | 型 | 直接利用 | 参照 | — | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020058 ↗](#ia-020058) 送信結果の照合 | 型 | 直接利用 | 参照 | LIF-020014/K001 | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 送信元の確定版と設定済みの共有先、反映を確認した版を区別する。既存連携の通常送信を任意の送信に広げない。 |

関連性：[REL-020018 ↗](#rel-020018) 開発者が許可済みの連携元を通じて対象を確認できる場合のみ。送信ごとに宛先・履歴・相手側で確認した版を合わせ、手元だけの変更は分ける。

**CH-000006/K002 ／ UC-000035 ／ 組A・B ／ UX-000111/K001 ／ AIツール ／ MCP**　会議記録・論点の登録、編集、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の登録、編集、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 作成 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議の登録。引継ぎ元は既存記録 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議の登録。引継ぎ元は既存記録 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議の登録。引継ぎ元は既存記録 |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 会議の登録。引継ぎ元は既存記録 |

関連性：[REL-020001 ↗](#rel-020001) 次の会議を準備する人が許可済みの連携元を通じて対象を確認できる場合のみ。会議が引き継ぐ前回の記録を指定し、締め時点の宿題と現在の進捗を読む。同じ案件で直近というだけでは結ばない。

**CH-000006/K002 ／ UC-000035 ／ 組A・B ／ UX-000111/K005 ／ AIツール ／ MCP**　会議記録・論点の登録、編集、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000119 ↗](#ia-000119) プロジェクトの現在地 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-000120 ↗](#ia-000120) 案件の現況 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の登録、編集、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020032 ↗](#ia-020032) プロジェクト | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020060 ↗](#ia-020060) 会議で扱った内容 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・作成 | — | 論点の登録、会議記録・論点の一覧と取得。案件を保持 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議を閉じても論点は自動で終了しない |

関連性：[REL-020002 ↗](#rel-020002) 会議後に合流した人が許可済みの連携元を通じて対象を確認できる場合のみ。会議の案件から現況の基準時点・版を選び、当時の決定と比較する。現況の方が古ければ更新を待つ。

**CH-000006/K002 ／ UC-000035 ／ 組A・B ／ UX-000111/K009 ／ AIツール ／ MCP**　会議記録・論点の登録、編集、一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の登録、編集、一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の編集。変更前の版を保持。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・更新 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議記録・論点の編集。変更前の版を保持 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議を閉じても論点は自動で終了しない |

**CH-000006/K002 ／ UC-000036 ／ 組A・B ／ UX-000111/K007 ／ AIツール ／ MCP**　会議記録の一覧、取得

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010048 ↗](#ia-010048) 保護区分ごとの条件 | 型 | 適用 | 参照 | — | 保護区分ごとの条件を「会議記録の一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録の一覧、取得」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020061 ↗](#ia-020061) 会議の終了確認 | 型 | 直接利用 | 参照 | LIF-020009/K002 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020063 ↗](#ia-020063) 議題ごとの記録 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020068 ↗](#ia-020068) 論点の経緯 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020069 ↗](#ia-020069) 論点の検討状況 | 型 | 直接利用 | 参照 | LIF-020009/K004 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020071 ↗](#ia-020071) 宿題の約束 | 型 | 直接利用 | 参照 | — | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020072 ↗](#ia-020072) 宿題の進捗 | 型 | 直接利用 | 参照 | LIF-020009/K005 | 会議の決定と現在の履行状況は照会手段を替えても時点を分ける。 |
| [IA-020073 ↗](#ia-020073) 進捗報告に対する依頼者の確認 | 型 | 直接利用 | 参照 | — | 依頼者が確認した報告番号・時点のみ。閲覧と新たな確認の記録は別 |

関連性：[REL-020001 ↗](#rel-020001) 次の会議を準備する人が許可済みの連携元を通じて対象を確認できる場合のみ。会議が引き継ぐ前回の記録を指定し、締め時点の宿題と現在の進捗を読む。同じ案件で直近というだけでは結ばない。 ／ [REL-020003 ↗](#rel-020003) 議論を引き継ぐ人が許可済みの連携元を通じて対象を確認できる場合のみ。論点の管理元と識別子で会議を絞る。IA-020063 議題ごとの記録/K005 の決定が、その論点のIA-020068 論点の経緯/K003 またはIA-020069 論点の検討状況/K004 と同じ判断を指す場合だけ、開催順に議題と結論を読む。一致しなければ対応を保留し、候補を決定とみなさない。 ／ [REL-020005 ↗](#rel-020005) 引き継ぐ人が許可済みの連携元を通じて対象を確認できる場合のみ。会議の終了記録から宿題を絞り、管理元・宿題の識別子・報告番号で確認を結ぶ。

**CH-000006/K002 ／ UC-000038 ／ 組A・B ／ UX-000111/K010 ／ AIツール ／ MCP**　会議記録・論点の削除

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「会議記録・論点の削除」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010050 ↗](#ia-010050) 保持と削除の基準 | 型 | 適用 | 参照 | — | 保持と削除の基準を「会議記録・論点の削除」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「会議記録・論点の削除」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020027 ↗](#ia-020027) 操作の許可根拠 | 型 | 内部利用 | 参照 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020059 ↗](#ia-020059) 会議記録 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020062 ↗](#ia-020062) 記録の訂正と削除 | 型 | 直接利用 | 作成 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない。会議記録と論点は各識別子で分け、宿題への処置は含めない |
| [IA-020067 ↗](#ia-020067) 論点 | 型 | 直接利用 | 参照・削除 | — | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020070 ↗](#ia-020070) 宿題 | 型 | 直接利用 | 参照 | LIF-020009/K003 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 直接利用 | 参照 | LIF-020006/K001 | 会議記録・論点の削除。明示確認した対象のみ。宿題は消さない |

関連性：[REL-020008 ↗](#rel-020008) 記録の管理者が許可済みの連携元を通じて対象を確認できる場合のみ。削除する記録の版と参照元を照合し、別の所管の論点・宿題に削除の許可を広げない。

**CH-000006/K002 ／ UC-000049 ／ 組C・D ／ UX-000115/K007 ／ AIツール ／ MCP**　共有先で切断した依頼を照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「共有先で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「共有先で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照 | LIF-020016/K003 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |

**CH-000006/K002 ／ UC-000049 ／ 組C・D ／ UX-000115/K008 ／ AIツール ／ MCP**　共有先で切断した依頼を照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010010 ↗](#ia-010010) 中断後の確認基準 | 型 | 適用 | 参照 | — | 中断後の確認基準を「共有先で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「共有先で切断した依頼を照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。。処置を依頼したときの識別子で照合 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020097 ↗](#ia-020097) 依頼者側に届いた作業結果 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020108 ↗](#ia-020108) 回復 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 内部利用 | 参照 | LIF-020016/K003 | 会話で依頼した内容と共有先での受付を照合する。切断を未実行とみなさない。 |

関連性：[REL-020019 ↗](#rel-020019) 再接続した本人が許可済みの連携元を通じて対象を確認できる場合のみ。照会時の本人と権限を確かめ、受付番号がなくても同じ依頼の手掛かりだけで照合する。

**CH-000006/K002 ／ UC-000050 ／ 組A・B ／ UX-000115/K001 ／ AIツール ／ MCP**　許可対象を確認して利用する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010047 ↗](#ia-010047) 情報の保護 | 型 | 適用 | 参照 | — | 情報の保護を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020123 ↗](#ia-020123) 利用者 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020128 ↗](#ia-020128) 共有対象 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020138 ↗](#ia-020138) 接点での本人確認 | 型 | 内部利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 直接利用 | 参照 | LIF-020016/K003 | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |

**CH-000006/K002 ／ UC-000050 ／ 組A・B ／ UX-000115/K002 ／ AIツール ／ MCP**　許可対象を確認して利用する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010047 ↗](#ia-010047) 情報の保護 | 型 | 適用 | 参照 | — | 情報の保護を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 許可されない対象の識別情報を返さない。 |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020047 ↗](#ia-020047) リポジトリ | 型 | 直接利用 | 参照 | — | 許可されない対象の識別情報を返さない。 |
| [IA-020123 ↗](#ia-020123) 利用者 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020128 ↗](#ia-020128) 共有対象 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 内部利用 | 参照 | — | 許可されない対象の識別情報を返さない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 許可されない対象の識別情報を返さない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020138 ↗](#ia-020138) 接点での本人確認 | 型 | 内部利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 直接利用 | 参照 | LIF-020016/K003 | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |

**CH-000006/K002 ／ UC-000050 ／ 組A・B ／ UX-000115/K003 ／ AIツール ／ MCP**　許可対象を確認して利用する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010047 ↗](#ia-010047) 情報の保護 | 型 | 適用 | 参照 | — | 情報の保護を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010049 ↗](#ia-010049) アクセスの判定基準 | 型 | 適用 | 参照 | — | アクセスの判定基準を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 操作の許可を「許可対象を確認して利用する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020035 ↗](#ia-020035) 情報源 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020123 ↗](#ia-020123) 利用者 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020128 ↗](#ia-020128) 共有対象 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020129 ↗](#ia-020129) 共有先への登録 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 直接利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020138 ↗](#ia-020138) 接点での本人確認 | 型 | 内部利用 | 参照 | — | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |
| [IA-020139 ↗](#ia-020139) 資格の有効範囲 | 型 | 直接利用 | 参照 | LIF-020016/K003 | 許可されたリポジトリと有効な資格を照合し、呼出元の権限を本人に移さない。 |

**CH-000006 ／ UC-000049 ／ 組E ／ UX-000115/K008 ／ 外部ツール ／ 指定なし**　切断した依頼の受付と結果を再照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020080 ↗](#ia-020080) 作業の依頼（Request） | 型 | 直接利用 | 参照 | — | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020081 ↗](#ia-020081) 依頼の照会 | 型 | 内部利用 | 参照・作成 | LIF-020010/K001 | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020083 ↗](#ia-020083) 依頼の受付 | 型 | 直接利用 | 参照 | LIF-020010/K001 | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020084 ↗](#ia-020084) 作業（Task） | 型 | 内部利用 | 参照 | — | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020086 ↗](#ia-020086) 作業の進行 | 型 | 内部利用 | 参照 | LIF-020011/K001 | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020087 ↗](#ia-020087) 試行（Attempt） | 型 | 内部利用 | 参照 | — | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020089 ↗](#ia-020089) 試行の経過 | 型 | 内部利用 | 参照 | LIF-020011/K004 | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020094 ↗](#ia-020094) 操作ごとの実行状況と影響 | 型 | 内部利用 | 参照 | LIF-020006/K001 | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020095 ↗](#ia-020095) 必要な結果がそろったかの確認 | 型 | 直接利用 | 参照 | LIF-020010/K002 | 受付を照合できる場合だけ。再実行権限を含まない。 |
| [IA-020130 ↗](#ia-020130) 本人ごとの利用範囲 | 型 | 内部利用 | 参照 | — | 受付を照合できる場合だけ。再実行権限を含まない。 |

関連性：[REL-020019 ↗](#rel-020019) 製品が仕事を受け付けた入口だけ。現在の許可で照合し、応答がないだけでは再発行しない。

**CH-000006 ／ UC-000062 ／ 組A ／ UX-000118/K001 ／ 記録元のアプリ・ツール ／ 指定なし**　実行の事実を記録し照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010048 ↗](#ia-010048) 保護区分ごとの条件 | 型 | 適用 | 参照 | — | 保護区分ごとの条件を「実行の事実を記録し照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020098 ↗](#ia-020098) 実行状況の観測記録 | 型 | 直接利用 | 参照 | — | 別環境やアプリからも同じ実行の事実を記録・照会できることを保つ。方式は限定せず、保存の成否と実行の成否を分ける。 |
| [IA-020100 ↗](#ia-020100) 指標ごとの観測 | 型 | 直接利用 | 参照 | — | 別環境やアプリからも同じ実行の事実を記録・照会できることを保つ。方式は限定せず、保存の成否と実行の成否を分ける。 |
| [IA-020103 ↗](#ia-020103) 記録の由来 | 型 | 直接利用 | 参照 | — | 別環境やアプリからも同じ実行の事実を記録・照会できることを保つ。方式は限定せず、保存の成否と実行の成否を分ける。 |

**CH-000006 ／ UC-000062 ／ 組A ／ UX-000118/K002 ／ 記録元のアプリ・ツール ／ 指定なし**　実行の事実を記録し照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010048 ↗](#ia-010048) 保護区分ごとの条件 | 型 | 適用 | 参照 | — | 保護区分ごとの条件を「実行の事実を記録し照会する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020098 ↗](#ia-020098) 実行状況の観測記録 | 型 | 直接利用 | 参照 | — | 別環境やアプリからも同じ実行の事実を記録・照会できることを保つ。方式は限定せず、保存の成否と実行の成否を分ける。 |
| [IA-020100 ↗](#ia-020100) 指標ごとの観測 | 型 | 直接利用 | 参照 | — | 別環境やアプリからも同じ実行の事実を記録・照会できることを保つ。方式は限定せず、保存の成否と実行の成否を分ける。 |
| [IA-020102 ↗](#ia-020102) 実行記録の保存操作 | 型 | 直接利用 | 参照・作成 | — | 再照会は既存の保存操作を参照し、未記録を確認して再度保存を試す場合だけ新規作成。別環境やアプリからも同じ実行の事実を記録・照会できることを保つ。方式は限定せず、保存の成否と実行の成否を分ける。 |
| [IA-020103 ↗](#ia-020103) 記録の由来 | 型 | 直接利用 | 参照 | — | 別環境やアプリからも同じ実行の事実を記録・照会できることを保つ。方式は限定せず、保存の成否と実行の成否を分ける。 |
| [IA-020104 ↗](#ia-020104) 実行記録の保存結果 | 型 | 直接利用 | 参照 | LIF-020013/K001 | 別環境やアプリからも同じ実行の事実を記録・照会できることを保つ。方式は限定せず、保存の成否と実行の成否を分ける。 |

関連性：[REL-020026 ↗](#rel-020026) 記録元が元の実行・保存操作・結果を照合する。受付は保存完了ではない。応答がなければ同じ保存操作を再照会する。

**CH-000006 ／ UC-000062 ／ 組A ／ UX-000118/K003 ／ 記録元のアプリ・ツール ／ 指定なし**　実行の事実を記録し照会する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010048 ↗](#ia-010048) 保護区分ごとの条件 | 型 | 適用 | 参照 | — | 対象ごとに現在の閲覧・開示範囲を再確認 |
| [IA-020098 ↗](#ia-020098) 実行状況の観測記録 | 型 | 直接利用 | 参照 | — | 同じ実行の観測元・時点と既存の保存操作・結果を照会。別実行として登録せず、上書きしない |
| [IA-020100 ↗](#ia-020100) 指標ごとの観測 | 型 | 直接利用 | 参照 | — | 同じ実行の観測元・時点と既存の保存操作・結果を照会。別実行として登録せず、上書きしない |
| [IA-020102 ↗](#ia-020102) 実行記録の保存操作 | 型 | 直接利用 | 参照 | — | 同じ実行の観測元・時点と既存の保存操作・結果を照会。別実行として登録せず、上書きしない |
| [IA-020103 ↗](#ia-020103) 記録の由来 | 型 | 直接利用 | 参照 | — | 同じ実行の観測元・時点と既存の保存操作・結果を照会。別実行として登録せず、上書きしない |
| [IA-020104 ↗](#ia-020104) 実行記録の保存結果 | 型 | 直接利用 | 参照 | LIF-020013/K001 | 同じ実行の観測元・時点と既存の保存操作・結果を照会。別実行として登録せず、上書きしない |

関連性：[REL-020026 ↗](#rel-020026) 記録元が保存操作と観測元・時点を照合し、競合した既存記録を照会する。再実行・再保存とは別。

**CH-000006 ／ UC-000075 ／ 組F ／ UX-000117/K016 ／ 本人から許可されたAI・外部システム ／ 指定なし**　許可された呼び出し元が依頼された操作の可否を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 適用 | 参照 | LIF-020002/K002 | 環境・本人・目的・操作ごとに現在の許可を確認。運用と製品内の権限は独立。 |
| [IA-020113 ↗](#ia-020113) 機能の確認 | 型 | 内部利用 | 参照 | LIF-020015/K001 | 本人の実行可否を調べる際に、必要な機能と構成の確認結果を使う。 |
| [IA-020137 ↗](#ia-020137) 利用資格 | 型 | 内部利用 | 参照 | — | 現在の本人と利用資格を照合し、権限外の存在を知らせない。 |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | K001・K002・K003・K004・K006・K007・K010・K012・K013 | 直接利用 | 参照 | LIF-020017/K002、LIF-020017/K003 | 本人の範囲内で実行せずに照会。方式は限定しない |
| [IA-020161 ↗](#ia-020161) サービスと仕事の利用可否 | 型 | 内部利用 | 作成 | LIF-020017/K002、LIF-020017/K003 | 本人と呼び出し元を分け、許可された対象に限り照会結果を組み立てる。 |

</details>

<details>
<summary>CH-000007 製品フィードバック（6場面）</summary>

**CH-000007 ／ UC-000072 ／ 組A ／ UX-000123/K001 ／ 提出者 ／ 指定なし**　不具合や提案を届けて回答を読む

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010254 ↗](#ia-010254) 外部報告の受付基準 | 型 | 適用 | 参照 | — | 外部報告の受付基準を「不具合や提案を届けて回答を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020155 ↗](#ia-020155) 外部からの報告 | 型 | 直接利用 | 参照・作成 | LIF-020007/K001 | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020156 ↗](#ia-020156) 報告の内容 | 型 | 直接利用 | 参照・作成 | — | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020157 ↗](#ia-020157) 報告への応答 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020158 ↗](#ia-020158) 報告を受けて決めた対応 | 型 | 直接利用 | 参照 | — | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020159 ↗](#ia-020159) 報告に追加した材料 | 型 | 直接利用 | 参照 | — | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |

**CH-000007 ／ UC-000072 ／ 組A ／ UX-000123/K003 ／ 提出者 ／ 指定なし**　不具合や提案を届けて回答を読む

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010254 ↗](#ia-010254) 外部報告の受付基準 | 型 | 適用 | 参照 | — | 外部報告の受付基準を「不具合や提案を届けて回答を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020155 ↗](#ia-020155) 外部からの報告 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020156 ↗](#ia-020156) 報告の内容 | 型 | 直接利用 | 参照 | — | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020157 ↗](#ia-020157) 報告への応答 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020158 ↗](#ia-020158) 報告を受けて決めた対応 | 型 | 直接利用 | 参照 | — | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020159 ↗](#ia-020159) 報告に追加した材料 | 型 | 直接利用 | 参照・作成 | — | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |

**CH-000007 ／ UC-000072 ／ 組A ／ UX-000123/K005 ／ 提出者 ／ 指定なし**　不具合や提案を届けて回答を読む

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010254 ↗](#ia-010254) 外部報告の受付基準 | 型 | 適用 | 参照 | — | 外部報告の受付基準を「不具合や提案を届けて回答を読む」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 自分の報告と実際に届いた回答のみ。 |
| [IA-020155 ↗](#ia-020155) 外部からの報告 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 自分の報告と実際に届いた回答のみ。 |
| [IA-020156 ↗](#ia-020156) 報告の内容 | 型 | 直接利用 | 参照 | — | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020157 ↗](#ia-020157) 報告への応答 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 自分の報告と実際に届いた回答のみ。 |
| [IA-020158 ↗](#ia-020158) 報告を受けて決めた対応 | 型 | 直接利用 | 参照 | — | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |
| [IA-020159 ↗](#ia-020159) 報告に追加した材料 | 型 | 直接利用 | 参照 | — | 提出と窓口の受領、回答の受け取りを分け、追加の開示は提出者が判断する。 |

関連性：[REL-020033 ↗](#rel-020033) 外部の報告者が対象を確認できる場合のみ。受付先と提出識別子を固定し、追加確認・対応判断と、それぞれの応答先をたどる。

**CH-000007 ／ UC-000073 ／ 組A ／ UX-000123/K002 ／ 受付担当者 ／ 指定なし**　利用結果や提案を受け付けて回答する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010048 ↗](#ia-010048) 保護区分ごとの条件 | 型 | 適用 | 参照 | — | 保護区分ごとの条件を「利用結果や提案を受け付けて回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010254 ↗](#ia-010254) 外部報告の受付基準 | 型 | 適用 | 参照 | — | 外部報告の受付基準を「利用結果や提案を受け付けて回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020155 ↗](#ia-020155) 外部からの報告 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020156 ↗](#ia-020156) 報告の内容 | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020157 ↗](#ia-020157) 報告への応答 | 型 | 直接利用 | 参照・作成 | LIF-020007/K001 | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020158 ↗](#ia-020158) 報告を受けて決めた対応 | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020159 ↗](#ia-020159) 報告に追加した材料 | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |

**CH-000007 ／ UC-000073 ／ 組A ／ UX-000123/K003 ／ 受付担当者 ／ 指定なし**　利用結果や提案を受け付けて回答する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010048 ↗](#ia-010048) 保護区分ごとの条件 | 型 | 適用 | 参照 | — | 保護区分ごとの条件を「利用結果や提案を受け付けて回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010254 ↗](#ia-010254) 外部報告の受付基準 | 型 | 適用 | 参照 | — | 外部報告の受付基準を「利用結果や提案を受け付けて回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020155 ↗](#ia-020155) 外部からの報告 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020156 ↗](#ia-020156) 報告の内容 | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020157 ↗](#ia-020157) 報告への応答 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020158 ↗](#ia-020158) 報告を受けて決めた対応 | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020159 ↗](#ia-020159) 報告に追加した材料 | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |

**CH-000007 ／ UC-000073 ／ 組A ／ UX-000123/K004 ／ 受付担当者 ／ 指定なし**　利用結果や提案を受け付けて回答する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-010048 ↗](#ia-010048) 保護区分ごとの条件 | 型 | 適用 | 参照 | — | 保護区分ごとの条件を「利用結果や提案を受け付けて回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010254 ↗](#ia-010254) 外部報告の受付基準 | 型 | 適用 | 参照 | — | 外部報告の受付基準を「利用結果や提案を受け付けて回答する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020012 ↗](#ia-020012) 判断の反映先 | 型 | 直接利用 | 参照 | LIF-020001/K002 | 公開に戻す場合だけ。報告・観測・提供を混ぜない |
| [IA-020025 ↗](#ia-020025) 操作の許可 | 型 | 内部利用 | 参照 | LIF-020002/K002 | 許された引受先・回答先だけ。 |
| [IA-020142 ↗](#ia-020142) 提供結果 | 型 | 直接利用 | 参照 | LIF-000008/K001 | 公開に戻す場合だけ。報告・観測・提供を混ぜない |
| [IA-020153 ↗](#ia-020153) 公開後に確認した反応 | 型 | 直接利用 | 参照 | LIF-000009/K002 | 公開に戻す場合だけ。報告・観測・提供を混ぜない |
| [IA-020155 ↗](#ia-020155) 外部からの報告 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 許された引受先・回答先だけ。 |
| [IA-020156 ↗](#ia-020156) 報告の内容 | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020157 ↗](#ia-020157) 報告への応答 | 型 | 直接利用 | 参照・作成 | LIF-020007/K001 | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 許された引受先・回答先だけ。 |
| [IA-020158 ↗](#ia-020158) 報告を受けて決めた対応 | 型 | 直接利用 | 参照・作成 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |
| [IA-020159 ↗](#ia-020159) 報告に追加した材料 | 型 | 直接利用 | 参照 | — | 受付、追加確認、採否、回答の到達を別に追い、提供者が利用できる権利と範囲を確かめる。 |

</details>

<details>
<summary>CH-000008 製品情報の公開（7場面）</summary>

**CH-000008 ／ UC-000069 ／ 組A ／ UX-000122/K003 ／ 原稿担当者 ／ 指定なし**　媒体向けの主張を準備する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000095 ↗](#ia-000095) 準拠表明 | 型 | 直接利用 | 参照 | LIF-000005/K001 | 対象版の準拠表明と公開承認は別 |
| [IA-000138 ↗](#ia-000138) 発信内容 | 型 | 直接利用 | 参照・作成 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000139 ↗](#ia-000139) 発信前の探索判断 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000140 ↗](#ia-000140) 発信する主張とその根拠 | 型 | 直接利用 | 参照・作成 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000141 ↗](#ia-000141) 行動を促す場合の案内 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000144 ↗](#ia-000144) 利用条件の案内 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-010092 ↗](#ia-010092) 準拠表明の基準 | 型 | 適用 | 参照 | — | 準拠表明の基準を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010225 ↗](#ia-010225) 発信の目的と内容 | 型 | 適用 | 参照 | — | 発信の目的と内容を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010226 ↗](#ia-010226) 発信目的の分析基準 | 型 | 適用 | 参照 | — | 発信目的の分析基準を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010228 ↗](#ia-010228) 主張の裏付け基準 | 型 | 適用 | 参照 | — | 主張の裏付け基準を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010229 ↗](#ia-010229) 発信表現の選定基準 | 型 | 適用 | 参照 | — | 発信表現の選定基準を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 対象版の準拠表明と公開承認は別 |

**CH-000008 ／ UC-000069 ／ 組A ／ UX-000122/K005 ／ 原稿担当者 ／ 指定なし**　媒体向けの主張を準備する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000002 ↗](#ia-000002) 成果物の版 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000095 ↗](#ia-000095) 準拠表明 | 型 | 直接利用 | 参照 | LIF-000005/K001 | 対象版の準拠表明と公開承認は別 |
| [IA-000138 ↗](#ia-000138) 発信内容 | 型 | 直接利用 | 参照・作成 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000139 ↗](#ia-000139) 発信前の探索判断 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000140 ↗](#ia-000140) 発信する主張とその根拠 | 型 | 直接利用 | 参照・作成 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000141 ↗](#ia-000141) 行動を促す場合の案内 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-000144 ↗](#ia-000144) 利用条件の案内 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-010092 ↗](#ia-010092) 準拠表明の基準 | 型 | 適用 | 参照 | — | 準拠表明の基準を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010225 ↗](#ia-010225) 発信の目的と内容 | 型 | 適用 | 参照 | — | 発信の目的と内容を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010226 ↗](#ia-010226) 発信目的の分析基準 | 型 | 適用 | 参照 | — | 発信目的の分析基準を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010228 ↗](#ia-010228) 主張の裏付け基準 | 型 | 適用 | 参照 | — | 主張の裏付け基準を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010229 ↗](#ia-010229) 発信表現の選定基準 | 型 | 適用 | 参照 | — | 発信表現の選定基準を「媒体向けの主張を準備する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020004 ↗](#ia-020004) 判断事項 | 型 | 直接利用 | 参照 | — | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-020007 ↗](#ia-020007) 回答を待つ範囲 | 型 | 直接利用 | 参照 | LIF-020011/K002 | 媒体で省略した主張と実際に残した条件・根拠を区別する。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 対象版の準拠表明と公開承認は別 |

**CH-000008 ／ UC-000070 ／ 組A ／ UX-000122/K006 ／ 公開判断者・掲載担当者 ／ 指定なし**　承認した内容を掲載・訂正する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000138 ↗](#ia-000138) 発信内容 | 型 | 直接利用 | 参照 | — | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |
| [IA-000141 ↗](#ia-000141) 行動を促す場合の案内 | 型 | 直接利用 | 参照 | — | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |
| [IA-000142 ↗](#ia-000142) 媒体ごとの公開 | 型 | 直接利用 | 参照 | LIF-000009/K001 | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |
| [IA-000143 ↗](#ia-000143) 媒体ごとの主張と掲載内容の対応 | 型 | 直接利用 | 参照 | — | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |
| [IA-010230 ↗](#ia-010230) 公開と訂正 | 型 | 適用 | 参照 | — | 公開と訂正を「承認した内容を掲載・訂正する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010231 ↗](#ia-010231) 公開範囲の確認基準 | 型 | 適用 | 参照 | — | 公開範囲の確認基準を「承認した内容を掲載・訂正する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010232 ↗](#ia-010232) 発信に応じて提供できる範囲の確認基準 | 型 | 適用 | 参照 | — | 発信に応じて提供できる範囲の確認基準を「承認した内容を掲載・訂正する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010233 ↗](#ia-010233) 公開の決定基準 | 型 | 適用 | 参照 | — | 公開の決定基準を「承認した内容を掲載・訂正する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 掲載の事実と許可の効力を区別 |

**CH-000008 ／ UC-000070 ／ 組A ／ UX-000122/K007 ／ 公開判断者・掲載担当者 ／ 指定なし**　承認した内容を掲載・訂正する

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000138 ↗](#ia-000138) 発信内容 | 型 | 直接利用 | 参照 | — | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |
| [IA-000141 ↗](#ia-000141) 行動を促す場合の案内 | 型 | 直接利用 | 参照 | — | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |
| [IA-000142 ↗](#ia-000142) 媒体ごとの公開 | 型 | 直接利用 | 参照・作成・更新 | LIF-000009/K001 | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 実際の反映と判断の時点を分ける。 |
| [IA-000143 ↗](#ia-000143) 媒体ごとの主張と掲載内容の対応 | 型 | 直接利用 | 作成 | — | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |
| [IA-000143 ↗](#ia-000143) 媒体ごとの主張と掲載内容の対応 | 型 | 内部利用 | 参照 | — | 実際の反映と判断の時点を分ける。 |
| [IA-010230 ↗](#ia-010230) 公開と訂正 | 型 | 適用 | 参照 | — | 公開と訂正を「承認した内容を掲載・訂正する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010234 ↗](#ia-010234) 公開内容の訂正基準 | 型 | 適用 | 参照 | — | 公開内容の訂正基準を「承認した内容を掲載・訂正する」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 掲載の事実と許可の効力を区別 |
| [IA-020152 ↗](#ia-020152) 外部の反応 | 型 | 直接利用 | 参照 | — | 公開を認めた原稿と実際の掲載版、訂正前後の版を分ける。 |

**CH-000008 ／ UC-000071 ／ 組A ／ UX-000122/K008 ／ 反応の分析担当者 ／ 指定なし**　反応が指す掲載版を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000016 ↗](#ia-000016) 探索記録 | 型 | 直接利用 | 参照 | LIF-000001/K001 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000138 ↗](#ia-000138) 発信内容 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000140 ↗](#ia-000140) 発信する主張とその根拠 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000142 ↗](#ia-000142) 媒体ごとの公開 | 型 | 直接利用 | 参照 | LIF-000009/K001 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 掲載内容と当時の主張だけ。 |
| [IA-000143 ↗](#ia-000143) 媒体ごとの主張と掲載内容の対応 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000143 ↗](#ia-000143) 媒体ごとの主張と掲載内容の対応 | 型 | 内部利用 | 参照 | — | 掲載内容と当時の主張だけ。 |
| [IA-010235 ↗](#ia-010235) 発信の効果測定と次の検討への活用 | 型 | 適用 | 参照 | — | 発信の効果測定と次の検討への活用を「反応が指す掲載版を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010236 ↗](#ia-010236) 測定の設計基準 | 型 | 適用 | 参照 | — | 測定の設計基準を「反応が指す掲載版を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010237 ↗](#ia-010237) 反応の評価基準 | 型 | 適用 | 参照 | — | 反応の評価基準を「反応が指す掲載版を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 掲載当時の版に対する判断の効力を確認 |
| [IA-020152 ↗](#ia-020152) 外部の反応 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 掲載内容と当時の主張だけ。 |
| [IA-020153 ↗](#ia-020153) 公開後に確認した反応 | 型 | 直接利用 | 参照 | LIF-000009/K002 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020154 ↗](#ia-020154) 反応の解釈 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020155 ↗](#ia-020155) 外部からの報告 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |

関連性：[REL-020031 ↗](#rel-020031) 反応を分析する人が対象を確認できる場合のみ。媒体・掲載時点・原稿版を照合し、その媒体に掲載された主張だけを根拠までたどる。

**CH-000008 ／ UC-000071 ／ 組A ／ UX-000122/K009 ／ 反応の分析担当者 ／ 指定なし**　反応が指す掲載版を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000016 ↗](#ia-000016) 探索記録 | 型 | 直接利用 | 参照 | LIF-000001/K001 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000138 ↗](#ia-000138) 発信内容 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000140 ↗](#ia-000140) 発信する主張とその根拠 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000142 ↗](#ia-000142) 媒体ごとの公開 | 型 | 直接利用 | 参照 | LIF-000009/K001 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000143 ↗](#ia-000143) 媒体ごとの主張と掲載内容の対応 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-010235 ↗](#ia-010235) 発信の効果測定と次の検討への活用 | 型 | 適用 | 参照 | — | 発信の効果測定と次の検討への活用を「反応が指す掲載版を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010236 ↗](#ia-010236) 測定の設計基準 | 型 | 適用 | 参照 | — | 測定の設計基準を「反応が指す掲載版を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010237 ↗](#ia-010237) 反応の評価基準 | 型 | 適用 | 参照 | — | 反応の評価基準を「反応が指す掲載版を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 掲載当時の版に対する判断の効力を確認 |
| [IA-020152 ↗](#ia-020152) 外部の反応 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020153 ↗](#ia-020153) 公開後に確認した反応 | 型 | 直接利用 | 参照 | LIF-000009/K002 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020154 ↗](#ia-020154) 反応の解釈 | 型 | 直接利用 | 参照・作成 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020155 ↗](#ia-020155) 外部からの報告 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |

関連性：[REL-020032 ↗](#rel-020032) 発信企画の担当者が対象を確認できる場合のみ。解釈の根拠にした観測から調べた範囲を読み、許可された報告だけを次の問いに対応付ける。

**CH-000008 ／ UC-000071 ／ 組A ／ UX-000122/K010 ／ 反応の分析担当者 ／ 指定なし**　反応が指す掲載版を調べる

| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |
|---|---|---|---|---|---|
| [IA-000016 ↗](#ia-000016) 探索記録 | 型 | 直接利用 | 参照 | LIF-000001/K001 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000138 ↗](#ia-000138) 発信内容 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000140 ↗](#ia-000140) 発信する主張とその根拠 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000142 ↗](#ia-000142) 媒体ごとの公開 | 型 | 直接利用 | 参照 | LIF-000009/K001 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-000143 ↗](#ia-000143) 媒体ごとの主張と掲載内容の対応 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-010235 ↗](#ia-010235) 発信の効果測定と次の検討への活用 | 型 | 適用 | 参照 | — | 発信の効果測定と次の検討への活用を「反応が指す掲載版を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-010238 ↗](#ia-010238) 発信で分かったことを次の検討に渡す基準 | 型 | 適用 | 参照 | — | 発信で分かったことを次の検討に渡す基準を「反応が指す掲載版を調べる」の判断に用いる。適用条件を満たす場合に限る |
| [IA-020008 ↗](#ia-020008) 判断（Decision） | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020011 ↗](#ia-020011) 判断の有効性と反映 | 型 | 直接利用 | 参照 | LIF-020001/K001 | 掲載当時の版に対する判断の効力を確認 |
| [IA-020152 ↗](#ia-020152) 外部の反応 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020153 ↗](#ia-020153) 公開後に確認した反応 | 型 | 直接利用 | 参照 | LIF-000009/K002 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020154 ↗](#ia-020154) 反応の解釈 | 型 | 直接利用 | 参照 | — | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |
| [IA-020155 ↗](#ia-020155) 外部からの報告 | 型 | 直接利用 | 参照 | LIF-020007/K001 | 反応が指す当時の掲載版へ戻し、観測値を原因の断定に使わない。 |

関連性：[REL-020032 ↗](#rel-020032) 発信企画の担当者が対象を確認できる場合のみ。解釈の根拠にした観測から調べた範囲を読み、許可された報告だけを次の問いに対応付ける。

</details>

<details>
<summary>情報型・状態定義・関連性から情報マップを探す</summary>

| 参照元 | 掲載先（図の確認範囲は各定義を参照） |
|---|---|
| [IA-000001 ↗](#ia-000001) | [MAP-000002 ↗](#map-000002) |
| [IA-000002 ↗](#ia-000002) | [MAP-000002 ↗](#map-000002) |
| [IA-000003 ↗](#ia-000003) | [MAP-000002 ↗](#map-000002) |
| [IA-000004 ↗](#ia-000004) | [MAP-000002 ↗](#map-000002) |
| [IA-000005 ↗](#ia-000005) | [MAP-000002 ↗](#map-000002) |
| [IA-000006 ↗](#ia-000006) | [MAP-000002 ↗](#map-000002) |
| [IA-000007 ↗](#ia-000007) | [MAP-000004 ↗](#map-000004) |
| [IA-000010 ↗](#ia-000010) | [MAP-000002 ↗](#map-000002) |
| [IA-000011 ↗](#ia-000011) | [MAP-000002 ↗](#map-000002)、[MAP-000003 ↗](#map-000003) |
| [IA-000012 ↗](#ia-000012) | [MAP-000002 ↗](#map-000002) |
| [IA-000014 ↗](#ia-000014) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [IA-000015 ↗](#ia-000015) | [MAP-000002 ↗](#map-000002) |
| [IA-000016 ↗](#ia-000016) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000019 ↗](#ia-000019) | [MAP-000002 ↗](#map-000002) |
| [IA-000028 ↗](#ia-000028) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [IA-000029 ↗](#ia-000029) | [MAP-000002 ↗](#map-000002) |
| [IA-000030 ↗](#ia-000030) | [MAP-000002 ↗](#map-000002) |
| [IA-000031 ↗](#ia-000031) | [MAP-000002 ↗](#map-000002) |
| [IA-000032 ↗](#ia-000032) | [MAP-000002 ↗](#map-000002) |
| [IA-000033 ↗](#ia-000033) | [MAP-000002 ↗](#map-000002) |
| [IA-000034 ↗](#ia-000034) | [MAP-000002 ↗](#map-000002) |
| [IA-000035 ↗](#ia-000035) | [MAP-000002 ↗](#map-000002) |
| [IA-000036 ↗](#ia-000036) | [MAP-000002 ↗](#map-000002) |
| [IA-000037 ↗](#ia-000037) | [MAP-000002 ↗](#map-000002) |
| [IA-000038 ↗](#ia-000038) | [MAP-000002 ↗](#map-000002) |
| [IA-000041 ↗](#ia-000041) | [MAP-000002 ↗](#map-000002) |
| [IA-000047 ↗](#ia-000047) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [IA-000050 ↗](#ia-000050) | [MAP-000002 ↗](#map-000002) |
| [IA-000051 ↗](#ia-000051) | [MAP-000002 ↗](#map-000002) |
| [IA-000052 ↗](#ia-000052) | [MAP-000002 ↗](#map-000002) |
| [IA-000054 ↗](#ia-000054) | [MAP-000002 ↗](#map-000002) |
| [IA-000059 ↗](#ia-000059) | [MAP-000002 ↗](#map-000002) |
| [IA-000063 ↗](#ia-000063) | [MAP-000002 ↗](#map-000002) |
| [IA-000068 ↗](#ia-000068) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [IA-000073 ↗](#ia-000073) | [MAP-000002 ↗](#map-000002) |
| [IA-000074 ↗](#ia-000074) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [IA-000075 ↗](#ia-000075) | [MAP-000002 ↗](#map-000002) |
| [IA-000078 ↗](#ia-000078) | [MAP-000002 ↗](#map-000002) |
| [IA-000080 ↗](#ia-000080) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [IA-000082 ↗](#ia-000082) | [MAP-000002 ↗](#map-000002) |
| [IA-000084 ↗](#ia-000084) | [MAP-000002 ↗](#map-000002) |
| [IA-000085 ↗](#ia-000085) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [IA-000087 ↗](#ia-000087) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [IA-000088 ↗](#ia-000088) | [MAP-000002 ↗](#map-000002) |
| [IA-000089 ↗](#ia-000089) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000095 ↗](#ia-000095) | [MAP-000002 ↗](#map-000002) |
| [IA-000096 ↗](#ia-000096) | [MAP-000002 ↗](#map-000002) |
| [IA-000097 ↗](#ia-000097) | [MAP-000002 ↗](#map-000002) |
| [IA-000101 ↗](#ia-000101) | [MAP-000002 ↗](#map-000002) |
| [IA-000102 ↗](#ia-000102) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [IA-000103 ↗](#ia-000103) | [MAP-000002 ↗](#map-000002) |
| [IA-000107 ↗](#ia-000107) | [MAP-000002 ↗](#map-000002) |
| [IA-000108 ↗](#ia-000108) | [MAP-000002 ↗](#map-000002) |
| [IA-000109 ↗](#ia-000109) | [MAP-000002 ↗](#map-000002) |
| [IA-000113 ↗](#ia-000113) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000115 ↗](#ia-000115) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000118 ↗](#ia-000118) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-000119 ↗](#ia-000119) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000120 ↗](#ia-000120) | [MAP-000004 ↗](#map-000004) |
| [IA-000122 ↗](#ia-000122) | [MAP-000004 ↗](#map-000004) |
| [IA-000124 ↗](#ia-000124) | [MAP-000002 ↗](#map-000002) |
| [IA-000126 ↗](#ia-000126) | [MAP-000002 ↗](#map-000002) |
| [IA-000127 ↗](#ia-000127) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000129 ↗](#ia-000129) | [MAP-000004 ↗](#map-000004) |
| [IA-000130 ↗](#ia-000130) | [MAP-000004 ↗](#map-000004) |
| [IA-000131 ↗](#ia-000131) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000133 ↗](#ia-000133) | [MAP-000004 ↗](#map-000004) |
| [IA-000135 ↗](#ia-000135) | [MAP-000002 ↗](#map-000002) |
| [IA-000138 ↗](#ia-000138) | [MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000140 ↗](#ia-000140) | [MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000142 ↗](#ia-000142) | [MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000143 ↗](#ia-000143) | [MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-000144 ↗](#ia-000144) | [MAP-000002 ↗](#map-000002) |
| [IA-000145 ↗](#ia-000145) | [MAP-000002 ↗](#map-000002) |
| [IA-010001 ↗](#ia-010001) | [MAP-000001 ↗](#map-000001)、[MAP-000003 ↗](#map-000003) |
| [IA-010005 ↗](#ia-010005) | [MAP-000003 ↗](#map-000003) |
| [IA-010016 ↗](#ia-010016) | [MAP-000003 ↗](#map-000003) |
| [IA-010021 ↗](#ia-010021) | [MAP-000003 ↗](#map-000003) |
| [IA-010027 ↗](#ia-010027) | [MAP-000003 ↗](#map-000003) |
| [IA-010032 ↗](#ia-010032) | [MAP-000003 ↗](#map-000003) |
| [IA-010037 ↗](#ia-010037) | [MAP-000003 ↗](#map-000003) |
| [IA-010042 ↗](#ia-010042) | [MAP-000003 ↗](#map-000003) |
| [IA-010047 ↗](#ia-010047) | [MAP-000003 ↗](#map-000003) |
| [IA-010052 ↗](#ia-010052) | [MAP-000003 ↗](#map-000003) |
| [IA-010056 ↗](#ia-010056) | [MAP-000003 ↗](#map-000003) |
| [IA-010064 ↗](#ia-010064) | [MAP-000003 ↗](#map-000003) |
| [IA-010071 ↗](#ia-010071) | [MAP-000001 ↗](#map-000001)、[MAP-000003 ↗](#map-000003) |
| [IA-010078 ↗](#ia-010078) | [MAP-000003 ↗](#map-000003) |
| [IA-010083 ↗](#ia-010083) | [MAP-000003 ↗](#map-000003) |
| [IA-010089 ↗](#ia-010089) | [MAP-000003 ↗](#map-000003) |
| [IA-010093 ↗](#ia-010093) | [MAP-000003 ↗](#map-000003) |
| [IA-010098 ↗](#ia-010098) | [MAP-000003 ↗](#map-000003) |
| [IA-010102 ↗](#ia-010102) | [MAP-000001 ↗](#map-000001)、[MAP-000003 ↗](#map-000003) |
| [IA-010108 ↗](#ia-010108) | [MAP-000001 ↗](#map-000001)、[MAP-000003 ↗](#map-000003) |
| [IA-010114 ↗](#ia-010114) | [MAP-000003 ↗](#map-000003) |
| [IA-010119 ↗](#ia-010119) | [MAP-000003 ↗](#map-000003) |
| [IA-010126 ↗](#ia-010126) | [MAP-000003 ↗](#map-000003) |
| [IA-010132 ↗](#ia-010132) | [MAP-000003 ↗](#map-000003) |
| [IA-010138 ↗](#ia-010138) | [MAP-000003 ↗](#map-000003) |
| [IA-010144 ↗](#ia-010144) | [MAP-000003 ↗](#map-000003) |
| [IA-010149 ↗](#ia-010149) | [MAP-000003 ↗](#map-000003) |
| [IA-010156 ↗](#ia-010156) | [MAP-000003 ↗](#map-000003) |
| [IA-010161 ↗](#ia-010161) | [MAP-000003 ↗](#map-000003) |
| [IA-010166 ↗](#ia-010166) | [MAP-000001 ↗](#map-000001)、[MAP-000003 ↗](#map-000003) |
| [IA-010170 ↗](#ia-010170) | [MAP-000003 ↗](#map-000003) |
| [IA-010175 ↗](#ia-010175) | [MAP-000003 ↗](#map-000003) |
| [IA-010179 ↗](#ia-010179) | [MAP-000003 ↗](#map-000003) |
| [IA-010182 ↗](#ia-010182) | [MAP-000003 ↗](#map-000003) |
| [IA-010187 ↗](#ia-010187) | [MAP-000003 ↗](#map-000003) |
| [IA-010192 ↗](#ia-010192) | [MAP-000003 ↗](#map-000003) |
| [IA-010199 ↗](#ia-010199) | [MAP-000003 ↗](#map-000003) |
| [IA-010205 ↗](#ia-010205) | [MAP-000001 ↗](#map-000001)、[MAP-000003 ↗](#map-000003) |
| [IA-010219 ↗](#ia-010219) | [MAP-000003 ↗](#map-000003) |
| [IA-010225 ↗](#ia-010225) | [MAP-000003 ↗](#map-000003) |
| [IA-010230 ↗](#ia-010230) | [MAP-000003 ↗](#map-000003) |
| [IA-010235 ↗](#ia-010235) | [MAP-000003 ↗](#map-000003) |
| [IA-010239 ↗](#ia-010239) | [MAP-000003 ↗](#map-000003) |
| [IA-010245 ↗](#ia-010245) | [MAP-000003 ↗](#map-000003) |
| [IA-010251 ↗](#ia-010251) | [MAP-000003 ↗](#map-000003) |
| [IA-010255 ↗](#ia-010255) | [MAP-000003 ↗](#map-000003) |
| [IA-020001 ↗](#ia-020001) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020004 ↗](#ia-020004) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020006 ↗](#ia-020006) | [MAP-000004 ↗](#map-000004) |
| [IA-020007 ↗](#ia-020007) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020008 ↗](#ia-020008) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002)、[MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020009 ↗](#ia-020009) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020010 ↗](#ia-020010) | [MAP-000004 ↗](#map-000004) |
| [IA-020011 ↗](#ia-020011) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020013 ↗](#ia-020013) | [MAP-000004 ↗](#map-000004) |
| [IA-020016 ↗](#ia-020016) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020020 ↗](#ia-020020) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020022 ↗](#ia-020022) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020023 ↗](#ia-020023) | [MAP-000004 ↗](#map-000004) |
| [IA-020024 ↗](#ia-020024) | [MAP-000004 ↗](#map-000004) |
| [IA-020025 ↗](#ia-020025) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020028 ↗](#ia-020028) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020029 ↗](#ia-020029) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020032 ↗](#ia-020032) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020035 ↗](#ia-020035) | [MAP-000004 ↗](#map-000004) |
| [IA-020038 ↗](#ia-020038) | [MAP-000004 ↗](#map-000004) |
| [IA-020041 ↗](#ia-020041) | [MAP-000004 ↗](#map-000004) |
| [IA-020042 ↗](#ia-020042) | [MAP-000004 ↗](#map-000004) |
| [IA-020043 ↗](#ia-020043) | [MAP-000004 ↗](#map-000004) |
| [IA-020044 ↗](#ia-020044) | [MAP-000004 ↗](#map-000004) |
| [IA-020045 ↗](#ia-020045) | [MAP-000004 ↗](#map-000004) |
| [IA-020047 ↗](#ia-020047) | [MAP-000004 ↗](#map-000004) |
| [IA-020049 ↗](#ia-020049) | [MAP-000004 ↗](#map-000004) |
| [IA-020052 ↗](#ia-020052) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020054 ↗](#ia-020054) | [MAP-000004 ↗](#map-000004) |
| [IA-020056 ↗](#ia-020056) | [MAP-000004 ↗](#map-000004) |
| [IA-020058 ↗](#ia-020058) | [MAP-000004 ↗](#map-000004) |
| [IA-020059 ↗](#ia-020059) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020061 ↗](#ia-020061) | [MAP-000004 ↗](#map-000004) |
| [IA-020062 ↗](#ia-020062) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020064 ↗](#ia-020064) | [MAP-000004 ↗](#map-000004) |
| [IA-020067 ↗](#ia-020067) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020068 ↗](#ia-020068) | [MAP-000004 ↗](#map-000004) |
| [IA-020070 ↗](#ia-020070) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020071 ↗](#ia-020071) | [MAP-000004 ↗](#map-000004) |
| [IA-020072 ↗](#ia-020072) | [MAP-000004 ↗](#map-000004) |
| [IA-020073 ↗](#ia-020073) | [MAP-000004 ↗](#map-000004) |
| [IA-020074 ↗](#ia-020074) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020077 ↗](#ia-020077) | [MAP-000004 ↗](#map-000004) |
| [IA-020079 ↗](#ia-020079) | [MAP-000004 ↗](#map-000004) |
| [IA-020080 ↗](#ia-020080) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020083 ↗](#ia-020083) | [MAP-000004 ↗](#map-000004) |
| [IA-020084 ↗](#ia-020084) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020086 ↗](#ia-020086) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020087 ↗](#ia-020087) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020089 ↗](#ia-020089) | [MAP-000004 ↗](#map-000004) |
| [IA-020090 ↗](#ia-020090) | [MAP-000004 ↗](#map-000004) |
| [IA-020093 ↗](#ia-020093) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020094 ↗](#ia-020094) | [MAP-000004 ↗](#map-000004) |
| [IA-020095 ↗](#ia-020095) | [MAP-000004 ↗](#map-000004) |
| [IA-020096 ↗](#ia-020096) | [MAP-000004 ↗](#map-000004) |
| [IA-020097 ↗](#ia-020097) | [MAP-000004 ↗](#map-000004) |
| [IA-020098 ↗](#ia-020098) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [IA-020099 ↗](#ia-020099) | [MAP-000004 ↗](#map-000004) |
| [IA-020102 ↗](#ia-020102) | [MAP-000004 ↗](#map-000004) |
| [IA-020103 ↗](#ia-020103) | [MAP-000004 ↗](#map-000004) |
| [IA-020104 ↗](#ia-020104) | [MAP-000004 ↗](#map-000004) |
| [IA-020105 ↗](#ia-020105) | [MAP-000004 ↗](#map-000004) |
| [IA-020106 ↗](#ia-020106) | [MAP-000004 ↗](#map-000004) |
| [IA-020107 ↗](#ia-020107) | [MAP-000004 ↗](#map-000004) |
| [IA-020108 ↗](#ia-020108) | [MAP-000004 ↗](#map-000004) |
| [IA-020110 ↗](#ia-020110) | [MAP-000004 ↗](#map-000004) |
| [IA-020111 ↗](#ia-020111) | [MAP-000004 ↗](#map-000004) |
| [IA-020113 ↗](#ia-020113) | [MAP-000004 ↗](#map-000004) |
| [IA-020114 ↗](#ia-020114) | [MAP-000004 ↗](#map-000004) |
| [IA-020120 ↗](#ia-020120) | [MAP-000004 ↗](#map-000004) |
| [IA-020123 ↗](#ia-020123) | [MAP-000004 ↗](#map-000004) |
| [IA-020125 ↗](#ia-020125) | [MAP-000004 ↗](#map-000004) |
| [IA-020126 ↗](#ia-020126) | [MAP-000004 ↗](#map-000004) |
| [IA-020128 ↗](#ia-020128) | [MAP-000004 ↗](#map-000004) |
| [IA-020129 ↗](#ia-020129) | [MAP-000004 ↗](#map-000004) |
| [IA-020131 ↗](#ia-020131) | [MAP-000004 ↗](#map-000004) |
| [IA-020134 ↗](#ia-020134) | [MAP-000004 ↗](#map-000004) |
| [IA-020135 ↗](#ia-020135) | [MAP-000004 ↗](#map-000004) |
| [IA-020136 ↗](#ia-020136) | [MAP-000004 ↗](#map-000004) |
| [IA-020137 ↗](#ia-020137) | [MAP-000004 ↗](#map-000004) |
| [IA-020140 ↗](#ia-020140) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-020142 ↗](#ia-020142) | [MAP-000004 ↗](#map-000004) |
| [IA-020143 ↗](#ia-020143) | [MAP-000004 ↗](#map-000004) |
| [IA-020145 ↗](#ia-020145) | [MAP-000004 ↗](#map-000004) |
| [IA-020146 ↗](#ia-020146) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [IA-020149 ↗](#ia-020149) | [MAP-000004 ↗](#map-000004) |
| [IA-020152 ↗](#ia-020152) | [MAP-000004 ↗](#map-000004) |
| [IA-020153 ↗](#ia-020153) | [MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-020154 ↗](#ia-020154) | [MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [IA-020155 ↗](#ia-020155) | [MAP-000004 ↗](#map-000004) |
| [IA-020157 ↗](#ia-020157) | [MAP-000004 ↗](#map-000004) |
| [IA-020158 ↗](#ia-020158) | [MAP-000004 ↗](#map-000004) |
| [IA-020159 ↗](#ia-020159) | [MAP-000004 ↗](#map-000004) |
| [IA-020160 ↗](#ia-020160) | [MAP-000004 ↗](#map-000004) |
| [IA-020161 ↗](#ia-020161) | [MAP-000004 ↗](#map-000004) |
| [IA-020162 ↗](#ia-020162) | [MAP-000004 ↗](#map-000004) |
| [IA-020163 ↗](#ia-020163) | [MAP-000004 ↗](#map-000004) |
| [IA-020164 ↗](#ia-020164) | [MAP-000004 ↗](#map-000004) |
| [IA-020165 ↗](#ia-020165) | [MAP-000004 ↗](#map-000004) |
| [IA-020166 ↗](#ia-020166) | [MAP-000004 ↗](#map-000004) |
| [IA-020167 ↗](#ia-020167) | [MAP-000004 ↗](#map-000004) |
| [IA-020168 ↗](#ia-020168) | [MAP-000004 ↗](#map-000004) |
| [IA-020169 ↗](#ia-020169) | [MAP-000004 ↗](#map-000004) |
| [IA-020170 ↗](#ia-020170) | [MAP-000004 ↗](#map-000004) |
| [LIF-000001 ↗](#lif-000001) | [MAP-000002 ↗](#map-000002) |
| [LIF-000002 ↗](#lif-000002) | [MAP-000001 ↗](#map-000001)、[MAP-000002 ↗](#map-000002) |
| [LIF-000003 ↗](#lif-000003) | [MAP-000003 ↗](#map-000003) |
| [LIF-000004 ↗](#lif-000004) | [MAP-000002 ↗](#map-000002) |
| [LIF-000007 ↗](#lif-000007) | [MAP-000001 ↗](#map-000001) |
| [LIF-000008 ↗](#lif-000008) | [MAP-000004 ↗](#map-000004) |
| [LIF-000009 ↗](#lif-000009) | [MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [LIF-020001 ↗](#lif-020001) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [LIF-020002 ↗](#lif-020002) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [LIF-020005 ↗](#lif-020005) | [MAP-000004 ↗](#map-000004) |
| [LIF-020006 ↗](#lif-020006) | [MAP-000004 ↗](#map-000004) |
| [LIF-020009 ↗](#lif-020009) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [LIF-020010 ↗](#lif-020010) | [MAP-000004 ↗](#map-000004) |
| [LIF-020011 ↗](#lif-020011) | [MAP-000001 ↗](#map-000001)、[MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [LIF-020012 ↗](#lif-020012) | [MAP-000004 ↗](#map-000004) |
| [LIF-020013 ↗](#lif-020013) | [MAP-000004 ↗](#map-000004) |
| [LIF-020014 ↗](#lif-020014) | [MAP-000004 ↗](#map-000004) |
| [LIF-020015 ↗](#lif-020015) | [MAP-000004 ↗](#map-000004) |
| [LIF-020016 ↗](#lif-020016) | [MAP-000004 ↗](#map-000004) |
| [LIF-020017 ↗](#lif-020017) | [MAP-000004 ↗](#map-000004) |
| [LIF-020018 ↗](#lif-020018) | [MAP-000004 ↗](#map-000004) |
| [REL-000001 ↗](#rel-000001) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [REL-000002 ↗](#rel-000002) | [MAP-000004 ↗](#map-000004) |
| [REL-000003 ↗](#rel-000003) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [REL-000004 ↗](#rel-000004) | [MAP-000002 ↗](#map-000002) |
| [REL-000005 ↗](#rel-000005) | [MAP-000002 ↗](#map-000002) |
| [REL-000006 ↗](#rel-000006) | [MAP-000004 ↗](#map-000004) |
| [REL-000007 ↗](#rel-000007) | [MAP-000002 ↗](#map-000002) |
| [REL-000008 ↗](#rel-000008) | [MAP-000002 ↗](#map-000002) |
| [REL-010001 ↗](#rel-010001) | [MAP-000003 ↗](#map-000003) |
| [REL-020001 ↗](#rel-020001) | [MAP-000004 ↗](#map-000004) |
| [REL-020002 ↗](#rel-020002) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [REL-020003 ↗](#rel-020003) | [MAP-000004 ↗](#map-000004) |
| [REL-020004 ↗](#rel-020004) | [MAP-000004 ↗](#map-000004) |
| [REL-020005 ↗](#rel-020005) | [MAP-000004 ↗](#map-000004) |
| [REL-020006 ↗](#rel-020006) | [MAP-000001 ↗](#map-000001)、[MAP-000004 ↗](#map-000004) |
| [REL-020007 ↗](#rel-020007) | [MAP-000004 ↗](#map-000004) |
| [REL-020008 ↗](#rel-020008) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [REL-020009 ↗](#rel-020009) | [MAP-000004 ↗](#map-000004) |
| [REL-020010 ↗](#rel-020010) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [REL-020011 ↗](#rel-020011) | [MAP-000004 ↗](#map-000004) |
| [REL-020012 ↗](#rel-020012) | [MAP-000004 ↗](#map-000004) |
| [REL-020013 ↗](#rel-020013) | [MAP-000004 ↗](#map-000004) |
| [REL-020014 ↗](#rel-020014) | [MAP-000004 ↗](#map-000004) |
| [REL-020015 ↗](#rel-020015) | [MAP-000004 ↗](#map-000004) |
| [REL-020016 ↗](#rel-020016) | [MAP-000004 ↗](#map-000004) |
| [REL-020017 ↗](#rel-020017) | [MAP-000004 ↗](#map-000004) |
| [REL-020018 ↗](#rel-020018) | [MAP-000004 ↗](#map-000004) |
| [REL-020019 ↗](#rel-020019) | [MAP-000004 ↗](#map-000004) |
| [REL-020020 ↗](#rel-020020) | [MAP-000004 ↗](#map-000004) |
| [REL-020021 ↗](#rel-020021) | [MAP-000004 ↗](#map-000004) |
| [REL-020022 ↗](#rel-020022) | [MAP-000004 ↗](#map-000004) |
| [REL-020023 ↗](#rel-020023) | [MAP-000004 ↗](#map-000004) |
| [REL-020024 ↗](#rel-020024) | [MAP-000004 ↗](#map-000004) |
| [REL-020025 ↗](#rel-020025) | [MAP-000004 ↗](#map-000004) |
| [REL-020026 ↗](#rel-020026) | [MAP-000004 ↗](#map-000004) |
| [REL-020027 ↗](#rel-020027) | [MAP-000004 ↗](#map-000004) |
| [REL-020028 ↗](#rel-020028) | [MAP-000004 ↗](#map-000004) |
| [REL-020029 ↗](#rel-020029) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [REL-020030 ↗](#rel-020030) | [MAP-000003 ↗](#map-000003)、[MAP-000004 ↗](#map-000004) |
| [REL-020031 ↗](#rel-020031) | [MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [REL-020032 ↗](#rel-020032) | [MAP-000002 ↗](#map-000002)、[MAP-000004 ↗](#map-000004) |
| [REL-020033 ↗](#rel-020033) | [MAP-000004 ↗](#map-000004) |
| [REL-020034 ↗](#rel-020034) | [MAP-000004 ↗](#map-000004) |
| [REL-020035 ↗](#rel-020035) | [MAP-000004 ↗](#map-000004) |
| [REL-020036 ↗](#rel-020036) | [MAP-000004 ↗](#map-000004) |
| [REL-020037 ↗](#rel-020037) | [MAP-000004 ↗](#map-000004) |

</details>

<details>
<summary>経路未決・未分析・対象外</summary>

- [IA-010018 ↗](#ia-010018) 対象外：例外を認める基準は規則内の判断条件。該当する例外・専門判断を明示した操作がない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010051 ↗](#ia-010051) 対象外：事故への対応基準は規則内の判断条件。該当する例外・専門判断を明示した操作がない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010062 ↗](#ia-010062) 対象外：費用と利用枠の比較は規則内の判断条件。該当する例外・専門判断を明示した操作がない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010063 ↗](#ia-010063) 対象外：支出の許可基準は規則内の判断条件。該当する例外・専門判断を明示した操作がない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010065 ↗](#ia-010065) 対象外：専門知識の再利用基準は規則内の判断条件。該当する例外・専門判断を明示した操作がない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010067 ↗](#ia-010067) 対象外：手法の入出力は規則内の判断条件。該当する例外・専門判断を明示した操作がない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010068 ↗](#ia-010068) 対象外：手法の中断と再開は規則内の判断条件。該当する例外・専門判断を明示した操作がない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010069 ↗](#ia-010069) 対象外：手法の選択基準は規則内の判断条件。該当する例外・専門判断を明示した操作がない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010070 ↗](#ia-010070) 対象外：手法の評価基準は規則内の判断条件。該当する例外・専門判断を明示した操作がない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010113 ↗](#ia-010113) 対象外：移行時の例外は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010118 ↗](#ia-010118) 対象外：要求の分割基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010134 ↗](#ia-010134) 対象外：操作の設計基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010136 ↗](#ia-010136) 対象外：視覚表現の選択基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010137 ↗](#ia-010137) 対象外：表現の共通化基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010142 ↗](#ia-010142) 対象外：設定の適用基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010145 ↗](#ia-010145) 対象外：並行分析の前提は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010147 ↗](#ia-010147) 対象外：直接操作のない振る舞いの照合基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010150 ↗](#ia-010150) 対象外：構成の選定基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010151 ↗](#ia-010151) 対象外：状態管理と依存の基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010152 ↗](#ia-010152) 対象外：境界間の保証基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010153 ↗](#ia-010153) 対象外：障害時の設計基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010154 ↗](#ia-010154) 対象外：移行時の保証基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010155 ↗](#ia-010155) 対象外：実装規約の策定基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010159 ↗](#ia-010159) 対象外：実装規約の適用基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010160 ↗](#ia-010160) 対象外：移行試験の基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010165 ↗](#ia-010165) 対象外：検証後の提言基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010169 ↗](#ia-010169) 対象外：検証条件の変更基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010173 ↗](#ia-010173) 対象外：専門再確認の適用基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010174 ↗](#ia-010174) 対象外：検証設計の確定基準は規則内の判断条件。当該工程での専門判断であり、設計書や検証記録を読むだけでは発生しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010193 ↗](#ia-010193) 対象外：手順化の基準は規則内の判断条件。手順の作成や保守は、既存の案内を読む操作と異なる。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010194 ↗](#ia-010194) 対象外：手順の組み立て基準は規則内の判断条件。手順の作成や保守は、既存の案内を読む操作と異なる。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010195 ↗](#ia-010195) 対象外：手順の結果別の処置は規則内の判断条件。手順の作成や保守は、既存の案内を読む操作と異なる。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010196 ↗](#ia-010196) 対象外：手順を止める条件と再開方法は規則内の判断条件。手順の作成や保守は、既存の案内を読む操作と異なる。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010197 ↗](#ia-010197) 対象外：手順の改廃基準は規則内の判断条件。手順の作成や保守は、既存の案内を読む操作と異なる。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010198 ↗](#ia-010198) 対象外：手順の版の識別基準は規則内の判断条件。手順の作成や保守は、既存の案内を読む操作と異なる。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010208 ↗](#ia-010208) 対象外：不具合の識別基準は規則内の判断条件。個別の変更や提供可否を確定する仕事と、経緯を調べる仕事は別。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010212 ↗](#ia-010212) 対象外：変更の各段階を終える基準は規則内の判断条件。個別の変更や提供可否を確定する仕事と、経緯を調べる仕事は別。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010214 ↗](#ia-010214) 対象外：変更目的の再検討基準は規則内の判断条件。個別の変更や提供可否を確定する仕事と、経緯を調べる仕事は別。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010217 ↗](#ia-010217) 対象外：変更終了の判定基準は規則内の判断条件。個別の変更や提供可否を確定する仕事と、経緯を調べる仕事は別。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010218 ↗](#ia-010218) 対象外：変更の再開基準は規則内の判断条件。個別の変更や提供可否を確定する仕事と、経緯を調べる仕事は別。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010221 ↗](#ia-010221) 対象外：提供準備の判定基準は規則内の判断条件。個別の変更や提供可否を確定する仕事と、経緯を調べる仕事は別。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010222 ↗](#ia-010222) 対象外：提供の決定基準は規則内の判断条件。個別の変更や提供可否を確定する仕事と、経緯を調べる仕事は別。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010223 ↗](#ia-010223) 対象外：提供後の確認基準は規則内の判断条件。個別の変更や提供可否を確定する仕事と、経緯を調べる仕事は別。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010224 ↗](#ia-010224) 対象外：提供停止の判定基準は規則内の判断条件。個別の変更や提供可否を確定する仕事と、経緯を調べる仕事は別。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010227 ↗](#ia-010227) 対象外：市場・採用探索の適用基準は規則内の判断条件。製品情報の掲載だけでは市場調査を開始しない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010242 ↗](#ia-010242) 対象外：導入時の役割設定は規則内の判断条件。導入・改定を検討するだけではこの判断を行わない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010249 ↗](#ia-010249) 対象外：移行の独立確認基準は規則内の判断条件。導入・改定を検討するだけではこの判断を行わない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010252 ↗](#ia-010252) 対象外：標準化の適否は規則内の判断条件。導入・改定を検討するだけではこの判断を行わない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010253 ↗](#ia-010253) 対象外：標準化候補の審査基準は規則内の判断条件。導入・改定を検討するだけではこの判断を行わない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010258 ↗](#ia-010258) 対象外：標準発行の判断基準は規則内の判断条件。導入・改定を検討するだけではこの判断を行わない。独立した適用が必要になればUXで対象操作を確認する。
- [IA-010259 ↗](#ia-010259) 対象外：発行後の訂正基準は規則内の判断条件。導入・改定を検討するだけではこの判断を行わない。独立した適用が必要になればUXで対象操作を確認する。

</details>

## 基本図の処置

| 基本図 | 対象 | 目的 | 処置 | 現行図／一意な参照／理由 | 投影元改訂版 | 現在状態 | 未確認範囲 | 次の処置・再評価契機 |
|---|---|---|---|---|---|---|---|---|
| オブジェクト／関係図 | 3モデル | 領域を横断する共有 | 作成 | [4範囲の情報マップ](05_Information_Map.md) | 同じ改訂版の個別定義 | 候補 | 利用者による再確認 | 定義変更時に照合 |
| 情報階層図 | 情報型 | 包含と共用 | 作成 | [モデル別ツリー](02_Information_Model.md) | 同じ改訂版の情報型 | 候補 | 分類の分かりやすさ | 包含変更時に照合 |
| Navigation図 | 利用目的 | 判断に必要な情報への経路 | 既存参照 | [利用時の関連性](04_Information_Relationships.md)と[マップの点線](05_Information_Map.md#読み方) | 同じ改訂版の関連性 | 候補 | 探し直しの負担 | UIで比較 |
| 可視性／状態概念図 | 状態軸 | 結果と確認時点を区別 | 既存参照 | [状態の判定・遷移](03_Information_Lifecycle.md)と[開示の制約](04_Information_Relationships.md#共通の制約) | 同じ改訂版の状態と関連性 | 候補 | 実際の見分けやすさ | 権限別の反例で確認 |

## 次工程で確認すること

[今回の判断](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)により、UIには現行655件すべてを引き渡す。SPECについては旧版634件の承認履歴を残し、改訂版の正式入力はSPEC検討時に決める。

UC・UX別の照合に加えてCH別の差と反例を引き渡す。UIには承認範囲の4マップを含める。SPECは図を仕様とせず、操作・方式ごとに取得、拒否、取消、再試行の条件を照合する。品質保証では検証義務の出所と対象版、検証方法の版を区別する。

[旧版（6bc8a8375ca8）の移行対象](../99_Roadmap/Changes/CHG-000083/change.md#usage-review)は、UC別73件・UX別23件・CH別8件の分析に基づく情報型566件・状態定義26件・関連性42件と、UIにのみ渡す情報マップ4件。実利用での効果と適合性は未評価。

| 引き渡し先 | 入口と確認すること |
|---|---|
| UI | UCの達成条件とUXの段階から、情報の優先度、利用時に必要な関連情報、見せてはいけない範囲、状態による操作の違い、復帰先を調べる。4つのマップで分野をまたぐ情報配置を検討する |
| SPEC | 同じUCと対象の情報型・状態・関連性から、対象の特定、取得・更新・拒否、照合不能時の振る舞いを定める。図の線から権限や提供経路を推定しない |
| [品質分析](../07_Quality/Analysis/IA/quality_analysis.md) | 各分析の「情報設計への反映」から義務・反例を受け取り、対象版と確認結果を結ぶ。実利用の確認待ちはUC別82件。追加のUC-000077〜082も各分析から品質保証へ引き継ぐ。各分析の未解決事項が確認方法・判断者・戻り先の正本。実測前に効果を保証しない |

例えば[宿題の照合](Analysis/UC-000036/ia_analysis.md#情報設計への反映)では、報告があっても依頼者が確認していない例を使う。両者を見分ける情報が足りなければIA、提示で見分けられなければUI、取得・判定が違えばSPECへ戻す。目的や成立条件が変わる場合はUXへ戻す。

### UIと仕様で照合する条件

[再確認した版](../99_Roadmap/Changes/CHG-000083/channel-review/model-review.md)を使用する。各分析の対象者・場面・優先度・用語と個別定義の制約を共通入力にする。承認された対象に限り、[UI](../25_UI.md)と[振る舞い仕様](../26_Behavior_Specification.md)で次を照合する。

| 場面 | UIで見分けられるようにすること | 仕様で決めること |
|---|---|---|
| 案件・会議・作業の切替 | どの案件の何を選び、どこへ戻るか。閲覧・編集・判断の違い | 同じ対象を扱う接点間で識別子と版を照合し、切替時に対象外の選択を持ち越さない。復帰時は閲覧権限を再確認する |
| 編集中の中断・再開 | 一時的な選択、未確定の変更、保存済みの記録を区別する | 確定した判断・履歴は元の対象と版に結ぶ。未保存分の復元可否と競合時の扱いを決める。復帰だけで再送しない |
| 本人・役割・設定の変更 | 見られる内容と実行できる操作を分け、非開示の対象を推測させない | 本人、決定権限、適用範囲、既定値の継承・上書きを照合する。閲覧から変更・送信の許可を推定しない |
| 取得失敗・応答待ち | 未確認と該当なし、受付と完了を区別し、再確認の手段を示す | 画面を介さない場合も同じ拒否・結果・回復条件を適用する。実行したか不明なら再試行前に元の依頼と照合する |

[共有環境の管理](Analysis/UX-000116/ia_analysis.md)では、一覧の閲覧と変更のそれぞれで、その時点の管理権限と本人の明示確認を求める。ログイン済みでも明示確認がなければ一覧を開示しない。閲覧後に権限が失効すれば変更できない。

[既存の視覚方針](../04_UI/04_Visual_and_Accessibility_Direction.md)の方向案A・公式ロゴ・Noto Sans CJK、日本語の表示例を比較元とする。Workbenchの主要操作・確認・取消・復帰には[標準の参照先](../00_Overview.md)に基づくWCAG 2.2 AAを設計基準とし、キーボード操作、焦点の復帰、拡大・折返し、色や動きだけに頼らない通知を確認する。CLIでは文字と読上げ順、MCP・HTTP APIでは構造化した結果と拒否理由を照合する。これらを一律にWebの適合対象とはしない。この適用範囲と代替操作の義務は移行時にQual-Labが承認した。媒体の追加は含まない。適合の判定は実測後に行う。

[品質戦略](../07_Quality/02_Quality_Strategy.md)の性能効率は数値要求がなく、後続の義務は未定。待ち時間の上限や処理能力を保証せず、応答待ちの識別は維持する。媒体・負荷・外部送信の条件が変わる場合は、互換性、費用、開示範囲と併せて品質担当が計測の要否を再評価する。旧版の実績や採否は引き継がない。[検証設計](../07_Quality/03_Verification_Design.md#ia-verification)で誤認の有無を確かめる。

---

## Checklist

- [x] 正式入力と分析の範囲を照合した
- [x] 各定義の採否と次工程への引き渡しを区別した
