# UI-000023 導入・運用・保守CLI

成果物種別: UI定義

- UI ID: `UI-000023`
- 状態: 候補（G1 ベース設計）
- 設計の根拠: [CH-000005](../../Analysis/CH-000005/ui_analysis.md) ／ [承認版と範囲](../../01_User_Interface.md#environments)
- 試行と選定: 未実施。端末の入出力例と比較条件は人の方向確認後に具体化。
- 判断記録: 提供範囲・利用条件を前提とし、第3章以降は仮設計。旧契約を置換せず、個別設計・工程移行は未承認。

## 操作環境の目的と提供範囲

稼働環境を指定し、導入・維持・診断・停止・回復の結果まで照合する。ホストOS管理、常時監視、自動復旧、業務権限の取得を含めない。

| 経路・区分 | 引き受ける場面 | 境界の根拠 |
|---|---|---|
| CH-000005/K002 | 13目的・21場面。下記の操作・主体に限定 | [CH-000005](../../Analysis/CH-000005/ui_analysis.md) の統合・分割判断 |

## 利用者と利用条件

権限のある導入・設定・運用・回復担当者。通常サービスが停止中でも対象を特定する。ホスト操作権限と製品内権限を分離し、本人の確認が必要な操作は無人処理へ委ねない。

## 機能領域の構成

| キー | 領域 | 中心となる対象 | まとまりと境界 |
|---|---|---|---|
| K001 | 管理の入口 | 共有環境・管理者本人 | 初回設定と既存管理者本人の回復を区別。別人の承認・任命を含めない。 |
| K002 | 構成と更新 | 環境・構成・適用版 | 試用、適用、復旧を分ける。ローカルの役別設定は実効値と対照。 |
| K003 | 稼働管理 | サーバー・受付・影響範囲 | 通常起動、独立した稼働確認、停止前の判断、実施と結果照会を分離。切替前後も対象を明示。 |
| K004 | 障害と回復 | 障害境界・残存物・実行データ | 診断と回復、保持と清掃を識別。許された回復後に同じ仕事へ返す。 |

## 操作環境の全体構成

入口は対象環境と処置を明示。照会・試行を先に案内し、変更前の状態と適用先を再掲する。影響が多い場合は件数・状態別の内訳を先に示し、許可された範囲で再照会できる単位に分ける。

~~~text
導入・運用・保守CLI
  K001 管理の入口 → 初回設定／本人回復
  K002 構成と更新 → 候補版評価・適用版照会／ローカル設定／切り戻し
  K003 稼働管理 → 起動／稼働照会／停止影響確認／停止と結果照会／切替照合
  K004 障害と回復 → 外部診断／回復照会／残存物の清掃／保持データ確認と清掃
~~~

## ナビゲーションと操作の流れ

~~~text
環境指定 → K001 初回／本人回復 → K003 起動・照会 → 通常利用へ
K002 設定・更新 → 実効確認 → 不一致なら戻す版を確認
K003 影響確認 → 見送り／停止 → 結果・残存照会 → 必要なら起動
応答なし → K004 外部診断 → 回復 → K003 再照会
~~~

## 共通の操作と表現

停止前に実行中・受付済み未着手・新規受付の扱い、中断・継続・取消、経過と結果の保全、再開可能性、残存を本文なしで確認。実施後は一部停止・失敗・確認不能を停止済みと分け、再照会を先に示す。再起動は停止と起動の組合せ。待機方式は未決。

## デザインシステムの適用と差分

単体ツールと対象・処置・結果の読み順を共用。環境、変更前状態、影響、回復先の再提示は運用固有。色なし・狭い端末・読み上げ順は実出力で再確認する。 基準版：[UI工程の入力](../../01_User_Interface.md#environments)。

## 個別設計の構成と導出

画面・コマンドは未採番の候補。キーはこの定義内でのみ使う。

| キー | 領域 | 個別設計の候補 | 維持する範囲・分割理由 |
|---|---|---|---|
| K005 | K001 | 初回設定／本人回復 | 登録状態不明なら照会へ。本人が異なる回復と初回の再設定は許さない |
| K006 | K002 | 候補版評価・適用版照会／ローカル設定／切り戻し | 切替先と復帰点を保ち、候補の検査で稼働中の版を置き換えない |
| K007 | K003 | 起動／稼働照会／停止影響確認／停止と結果照会／切替照合 | 診断目的の照会で起動・停止しない。切替は移送機能にしない |
| K008 | K004 | 外部診断／回復照会／残存物の清掃／保持データ確認と清掃 | 影響先と使用中の資源を再確認。診断と破壊的処置を同時に走らせない |

## 他の操作環境との接続

試用した版と実効版を単体ツール側と照合。通常利用の入口はサービス応答を確認して案内し、本人の実行可否はWorkbenchで再確認。別人への再確立は画面へ。接続不能なら運用照会に留める。 関連する環境：[Workbench](../UI-000021/ui_definition.md)、[単体ツールCLI](../UI-000022/ui_definition.md)。

## 検証意図と下流への引き渡し

候補の照合用。上流の条件を緩めない。状態の定義は情報設計、振る舞いは仕様、採用・移行は人の判断に残す。

| 領域 | 確かめる反例 | 詳細で決めること |
|---|---|---|
| K001 | 既存の管理者本人を特定して回復前後を照会。別人の任命やホスト運用者による自己昇格を入口に含めない。 | 端末での確認と失敗時の出力順。実測は未了 |
| K002 | 復帰先の版と残る不整合を明示。処理終了後も元の機能を確かめるまで復旧と表示しない。 | 端末での確認と失敗時の出力順。実測は未了 |
| K003 | 移行元と先の対応・未完了・再開可能範囲を確認。運用側の件数確認を移送や業務引渡し完了としない。 | 端末での確認と失敗時の出力順。実測は未了 |
| K004 | 保持対象と清掃対象を分け、必要な記録を残す。使用量の低下だけで対象が消えたとは示さない。 | 端末での確認と失敗時の出力順。実測は未了 |

### 試行と展開の判定

| 段階 | 判定 | 根拠と次の確認 |
|---|---|---|
| G1 全体構成 | OPEN | この版の領域・候補・下記対応を提示。対象境界と例外を人が確認するまで仮設計 |
| G2 共通の評価課題 | OPEN | 初回設定・通常時の状態確認・一部停止からの回復を比べる。代表性は未承認 |
| G3 実表示比較 | OPEN | 未実施。端末の入出力例と比較条件は人の方向確認後に具体化。 |
| G4 人の選定 | OPEN | 未選定。組合せ時も再比較が必要 |
| G5 展開 | OPEN | 別場面での実測・個別設計・引き渡しは保留 |

### 操作条件と根拠

組の提供条件はUC、段階間の引き継ぎはUX、情報の用途・項目と適用条件は[情報利用索引](../../../03_IA/01_Information_Architecture.md#情報利用索引)の同じ組で照合する。情報の参照は全面表示の指定ではない。

| 領域 | 仕事・組 | 利用段階 | 主体・方式 | 対象操作 |
|---|---|---|---|---|
| K004 | [UC-000048](../../Analysis/UC-000048/ui_analysis.md) 組C | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K009 | 復旧担当者／指定なし | 許可された回復後に同じ仕事の再開可否を確認する |
| K004 | [UC-000048](../../Analysis/UC-000048/ui_analysis.md) 組C | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K010 | 復旧担当者／指定なし | 許可された回復後に同じ仕事の再開可否を確認する |
| K001 | [UC-000051](../../Analysis/UC-000051/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K003 | ホスト運用者／ホスト端末 | 最初の管理者を設定する |
| K001 | [UC-000053](../../Analysis/UC-000053/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K005 | 回復権限を持つホスト運用者・既存管理者／ホスト端末 | 管理を再開する |
| K002 | [UC-000056](../../Analysis/UC-000056/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K003 | 更新担当者／指定なし | 候補を試し、現在有効な版と区別する |
| K002 | [UC-000056](../../Analysis/UC-000056/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K006 | 更新担当者／指定なし | 候補を試し、現在有効な版と区別する |
| K002 | [UC-000057](../../Analysis/UC-000057/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K003 | ローカル設定者／指定なし | 単体で手元の構成候補と実際の選択を照合する |
| K002 | [UC-000057](../../Analysis/UC-000057/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K006 | ローカル設定者／指定なし | 単体で手元の構成候補と実際の選択を照合する |
| K002 | [UC-000058](../../Analysis/UC-000058/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K005 | 更新担当者／指定なし | 以前の構成に戻し、復旧結果を確認する |
| K002 | [UC-000058](../../Analysis/UC-000058/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K006 | 更新担当者／指定なし | 以前の構成に戻し、復旧結果を確認する |
| K004 | [UC-000059](../../Analysis/UC-000059/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K007 | 許可された運用者／指定なし | 通常の入口を使わずに故障箇所を調べる |
| K004 | [UC-000059](../../Analysis/UC-000059/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K008 | 許可された運用者／指定なし | 通常の入口を使わずに故障箇所を調べる |
| K004 | [UC-000060](../../Analysis/UC-000060/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K009 | 復旧担当者／指定なし | 対象を再確認して回復・清掃し、残存を確かめる |
| K004 | [UC-000060](../../Analysis/UC-000060/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K013 | 復旧担当者／指定なし | 対象を再確認して回復・清掃し、残存を確かめる |
| K004 | [UC-000060](../../Analysis/UC-000060/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K014 | 復旧担当者／指定なし | 対象を再確認して回復・清掃し、残存を確かめる |
| K004 | [UC-000061](../../Analysis/UC-000061/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K013 | 実行環境の管理者／指定なし | 使用状況を確認し、許可されたデータだけ手動で清掃する |
| K003 | [UC-000074](../../Analysis/UC-000074/ui_analysis.md) 組A | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K015 | ホスト運用者／指定なし | 設定済みの共有環境を起動して利用開始を判断する |
| K003 | [UC-000075](../../Analysis/UC-000075/ui_analysis.md) 組A | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K016 | ホスト運用者／指定なし | 担当サーバーの稼働と必要なサービスの応答を確認する |
| K003 | [UC-000076](../../Analysis/UC-000076/ui_analysis.md) 組A | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K017 | ホスト運用者／指定なし | 仕事と受付への影響から停止するか決める |
| K003 | [UC-000076](../../Analysis/UC-000076/ui_analysis.md) 組D | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K018 | ホスト運用者／指定なし | 停止を実施して結果と残る処置を確認する |
| K003 | [UC-000081](../../Analysis/UC-000081/ui_analysis.md) 組B | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K014 | ホスト運用者／指定なし | 切替前後の稼働と未完了件数を確認する |

<details>
<summary>この環境で照合した情報と制約（分析への索引）</summary>

情報型：[IA-000095](../../Analysis/IA-000095/ui_analysis.md)、[IA-000130](../../Analysis/IA-000130/ui_analysis.md)、[IA-010003](../../Analysis/IA-010003/ui_analysis.md)、[IA-010010](../../Analysis/IA-010010/ui_analysis.md)、[IA-010037](../../Analysis/IA-010037/ui_analysis.md)、[IA-010038](../../Analysis/IA-010038/ui_analysis.md)、[IA-010039](../../Analysis/IA-010039/ui_analysis.md)、[IA-010040](../../Analysis/IA-010040/ui_analysis.md)、[IA-010041](../../Analysis/IA-010041/ui_analysis.md)、[IA-010049](../../Analysis/IA-010049/ui_analysis.md)、[IA-010050](../../Analysis/IA-010050/ui_analysis.md)、[IA-010058](../../Analysis/IA-010058/ui_analysis.md)、[IA-010129](../../Analysis/IA-010129/ui_analysis.md)、[IA-010245](../../Analysis/IA-010245/ui_analysis.md)、[IA-010246](../../Analysis/IA-010246/ui_analysis.md)、[IA-010247](../../Analysis/IA-010247/ui_analysis.md)、[IA-010248](../../Analysis/IA-010248/ui_analysis.md)、[IA-010250](../../Analysis/IA-010250/ui_analysis.md)、[IA-020008](../../Analysis/IA-020008/ui_analysis.md)、[IA-020025](../../Analysis/IA-020025/ui_analysis.md)、[IA-020080](../../Analysis/IA-020080/ui_analysis.md)、[IA-020083](../../Analysis/IA-020083/ui_analysis.md)、[IA-020084](../../Analysis/IA-020084/ui_analysis.md)、[IA-020087](../../Analysis/IA-020087/ui_analysis.md)、[IA-020088](../../Analysis/IA-020088/ui_analysis.md)、[IA-020094](../../Analysis/IA-020094/ui_analysis.md)、[IA-020095](../../Analysis/IA-020095/ui_analysis.md)、[IA-020105](../../Analysis/IA-020105/ui_analysis.md)、[IA-020106](../../Analysis/IA-020106/ui_analysis.md)、[IA-020107](../../Analysis/IA-020107/ui_analysis.md)、[IA-020108](../../Analysis/IA-020108/ui_analysis.md)、[IA-020109](../../Analysis/IA-020109/ui_analysis.md)、[IA-020110](../../Analysis/IA-020110/ui_analysis.md)、[IA-020111](../../Analysis/IA-020111/ui_analysis.md)、[IA-020112](../../Analysis/IA-020112/ui_analysis.md)、[IA-020113](../../Analysis/IA-020113/ui_analysis.md)、[IA-020114](../../Analysis/IA-020114/ui_analysis.md)、[IA-020115](../../Analysis/IA-020115/ui_analysis.md)、[IA-020116](../../Analysis/IA-020116/ui_analysis.md)、[IA-020117](../../Analysis/IA-020117/ui_analysis.md)、[IA-020118](../../Analysis/IA-020118/ui_analysis.md)、[IA-020119](../../Analysis/IA-020119/ui_analysis.md)、[IA-020120](../../Analysis/IA-020120/ui_analysis.md)、[IA-020121](../../Analysis/IA-020121/ui_analysis.md)、[IA-020122](../../Analysis/IA-020122/ui_analysis.md)、[IA-020124](../../Analysis/IA-020124/ui_analysis.md)、[IA-020125](../../Analysis/IA-020125/ui_analysis.md)、[IA-020126](../../Analysis/IA-020126/ui_analysis.md)、[IA-020127](../../Analysis/IA-020127/ui_analysis.md)、[IA-020130](../../Analysis/IA-020130/ui_analysis.md)、[IA-020134](../../Analysis/IA-020134/ui_analysis.md)、[IA-020135](../../Analysis/IA-020135/ui_analysis.md)、[IA-020136](../../Analysis/IA-020136/ui_analysis.md)、[IA-020137](../../Analysis/IA-020137/ui_analysis.md)、[IA-020139](../../Analysis/IA-020139/ui_analysis.md)、[IA-020143](../../Analysis/IA-020143/ui_analysis.md)、[IA-020144](../../Analysis/IA-020144/ui_analysis.md)、[IA-020145](../../Analysis/IA-020145/ui_analysis.md)、[IA-020146](../../Analysis/IA-020146/ui_analysis.md)、[IA-020148](../../Analysis/IA-020148/ui_analysis.md)、[IA-020160](../../Analysis/IA-020160/ui_analysis.md)、[IA-020161](../../Analysis/IA-020161/ui_analysis.md)、[IA-020163](../../Analysis/IA-020163/ui_analysis.md)、[IA-020164](../../Analysis/IA-020164/ui_analysis.md)、[IA-020165](../../Analysis/IA-020165/ui_analysis.md)、[IA-020169](../../Analysis/IA-020169/ui_analysis.md)

状態：[LIF-020006](../../Analysis/LIF-020006/ui_analysis.md)、[LIF-020010](../../Analysis/LIF-020010/ui_analysis.md)、[LIF-020016](../../Analysis/LIF-020016/ui_analysis.md)、[LIF-000005](../../Analysis/LIF-000005/ui_analysis.md)、[LIF-020015](../../Analysis/LIF-020015/ui_analysis.md)、[LIF-020003](../../Analysis/LIF-020003/ui_analysis.md)、[LIF-020008](../../Analysis/LIF-020008/ui_analysis.md)、[LIF-020002](../../Analysis/LIF-020002/ui_analysis.md)、[LIF-020004](../../Analysis/LIF-020004/ui_analysis.md)、[LIF-020017](../../Analysis/LIF-020017/ui_analysis.md)

関連性：[REL-020022](../../Analysis/REL-020022/ui_analysis.md)、[REL-020023](../../Analysis/REL-020023/ui_analysis.md)、[REL-020024](../../Analysis/REL-020024/ui_analysis.md)、[REL-020025](../../Analysis/REL-020025/ui_analysis.md)、[REL-020034](../../Analysis/REL-020034/ui_analysis.md)、[REL-020035](../../Analysis/REL-020035/ui_analysis.md)

横断確認：[MAP-000001](../../Analysis/MAP-000001/ui_analysis.md)、[MAP-000002](../../Analysis/MAP-000002/ui_analysis.md)、[MAP-000003](../../Analysis/MAP-000003/ui_analysis.md)、[MAP-000004](../../Analysis/MAP-000004/ui_analysis.md)

</details>

## Checklist

- [x] 入口・失敗・復帰・件数増加と操作条件を候補に対応付けた
- [ ] 全体比較と人による選定を経て各章を再照合した
- [ ] 別場面で共通化と例外を検証し、詳細設計への引き渡し範囲を確認した
