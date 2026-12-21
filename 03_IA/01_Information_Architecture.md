# CRDDの情報アーキテクチャ

承認者: Qual-Lab

> 利用経路とモデル分類を反映したIA改定版は[採用・UIとSPECへの移行承認済み](../99_Roadmap/Changes/CHG-000083/change.md#channel-ia-ui-spec)。情報マップはUIのみの正式入力。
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

## IA台帳

全638件を採用し、UIへ638件、SPECへ634件の通常移行を承認した。前回からの新設はIA-000145〜148、改訂は以下の39件。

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

### 情報マップ

| ID | 名称 | 採否 | 移行先（承認済み） |
|---|---|---|---|
| <a id="map-000001"></a>[MAP-000001](Definitions/MAP-000001/map_definition.md) | CRDD全体の情報体系 | 採用 | UI |
| <a id="map-000002"></a>[MAP-000002](Definitions/MAP-000002/map_definition.md) | 成果物モデル全体 | 採用 | UI |
| <a id="map-000003"></a>[MAP-000003](Definitions/MAP-000003/map_definition.md) | 規則モデル全体 | 採用 | UI |
| <a id="map-000004"></a>[MAP-000004](Definitions/MAP-000004/map_definition.md) | 業務・実行情報モデル全体 | 採用 | UI |

### 利用経路からの分析

[UX改定版の移行承認](../99_Roadmap/Changes/CHG-000083/change.md#channel-ux-ia)に基づき、73 UC・23 UX・8 CHを別々に分析する。要求で手段を限定しなかった39件にも、採用済みの製品方針を適用する。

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

## 基本図の処置

| 基本図 | 対象 | 目的 | 処置 | 現行図／一意な参照／理由 | 投影元改訂版 | 現在状態 | 未確認範囲 | 次の処置・再評価契機 |
|---|---|---|---|---|---|---|---|---|
| オブジェクト／関係図 | 3モデル | 領域を横断する共有 | 作成 | [4範囲の情報マップ](05_Information_Map.md) | 同じ改訂版の個別定義 | 候補 | 利用者による再確認 | 定義変更時に照合 |
| 情報階層図 | 情報型 | 包含と共用 | 作成 | [モデル別ツリー](02_Information_Model.md) | 同じ改訂版の情報型 | 候補 | 分類の分かりやすさ | 包含変更時に照合 |
| Navigation図 | 利用目的 | 判断に必要な情報への経路 | 既存参照 | [利用時の関連性](04_Information_Relationships.md)と[マップの点線](05_Information_Map.md#読み方) | 同じ改訂版の関連性 | 候補 | 探し直しの負担 | UIで比較 |
| 可視性／状態概念図 | 状態軸 | 結果と確認時点を区別 | 既存参照 | [状態の判定・遷移](03_Information_Lifecycle.md)と[開示の制約](04_Information_Relationships.md#共通の制約) | 同じ改訂版の状態と関連性 | 候補 | 実際の見分けやすさ | 権限別の反例で確認 |

## 次工程で確認すること

UC・UX別の照合に加えてCH別の差と反例を引き渡す。UIには承認範囲の4マップを含める。SPECは図を仕様とせず、操作・方式ごとに取得、拒否、取消、再試行の条件を照合する。品質保証では検証義務の出所と対象版、検証方法の版を区別する。

[今回の移行対象](../99_Roadmap/Changes/CHG-000083/change.md#channel-ia-ui-spec)は、UC別73件・UX別23件・CH別8件の分析に基づく情報型566件・状態定義26件・関連性42件と、UIにのみ渡す情報マップ4件。実利用での効果と適合性は未評価。

| 引き渡し先 | 入口と確認すること |
|---|---|
| UI | UCの達成条件とUXの段階から、情報の優先度、利用時に必要な関連情報、見せてはいけない範囲、状態による操作の違い、復帰先を調べる。4つのマップで分野をまたぐ情報配置を検討する |
| SPEC | 同じUCと対象の情報型・状態・関連性から、対象の特定、取得・更新・拒否、照合不能時の振る舞いを定める。図の線から権限や提供経路を推定しない |
| [品質分析](../07_Quality/Analysis/IA/quality_analysis.md) | 各分析の「情報設計への反映」から義務・反例を受け取り、対象版と確認結果を結ぶ。実利用の確認待ちはUC別73件。各分析の未解決事項が確認方法・判断者・戻り先の正本。実測前に効果を保証しない |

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
