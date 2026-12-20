# 情報モデルの改定差分｜02で何を変えるか

> 本文は検討当時の仮番号。定義へのリンクは[再編対応](../ia-cutover.md)に基づき、現行の意味の行き先を示す。

[レビュー入口](README.md) ／ [現行の情報モデル](../../../../03_IA/02_Information_Model.md) ／ [04の記入例](relations.md)

左は現行の意味を調べるための参照。右は改定後の情報項目案。情報型の同一性を失う場合は既存IDの意味を上書きせず、採番判断に戻す。新しい型名・項目は未発行。キーは現行のものだけ示す。

## 変更する項目

| 現行の型・キー | 改定後に保持する情報と制約 |
|---|---|
| [IA-000110](../../../../03_IA/Definitions/IA-000004/ia_definition.md)/K001〜K004・K006〜K008、[IA-000111](../../../../03_IA/Definitions/IA-000005/ia_definition.md) | 共通10種、IA固有LIF・REL・MAPを規則案に合わせる。旧JRNは旧版専用。旧新の対応は範囲・版込みで変更記録へ。番号の再利用や別工程の識別子の削除はしない。 |
| [IA-000142](../../../../03_IA/Definitions/IA-000041/ia_definition.md)/K001・K018、[IA-000207](../../../../03_IA/Definitions/IA-000043/ia_definition.md)/K002・K003・K006 | REQ別UC分析。元の要求の改訂版、移行範囲・判断を参照。条件キーは当該要求内だけ。1件の処置につきUC-IDは0..1。分割は対応行を増やす。保留・非該当には理由と移管先または判断者が必要。 |
| [IA-000143](../../../../03_IA/Definitions/IA-000047/ia_definition.md)/K001・K005〜K009・K013・K019 | UC定義。UC-ID、利用者・状況、契機、やり取り、成果・独立の達成条件、確認方法。応答の組は[IA-000147](../../../../03_IA/Definitions/IA-000058/ia_definition.md)を参照。反例・回復・引き渡しを維持。 |
| [IA-000144](../../../../03_IA/Definitions/IA-000050/ia_definition.md)/K009・K010、[IA-000145](../../../../03_IA/Definitions/IA-000051/ia_definition.md)/K006 | UC台帳とUX台帳はそれぞれUCとUXの定義を参照。体験マップはUXを横断し、段階の順序を再決定しない。 |
| [IA-000228](../../../../03_IA/Definitions/IA-000052/ia_definition.md)/K007・K004・K006、[IA-000229](../../../../03_IA/Definitions/IA-000054/ia_definition.md)/K007・K008 | UX-IDは体験、親UX内のキーは段階。品質は個別条件または共通品質の参照。段階のUC-IDは0..N。K006は重複を除いた導出値。段階には任意の負担の記録（事実／仮説／目標、内容、根拠または観察方法）を追加。 |
| [IA-000598](../../../../03_IA/Definitions/IA-000053/ia_definition.md)、[IA-000605](../../../../03_IA/Definitions/IA-000055/ia_definition.md) | 利用場面ごとの開始・前提、起点ごとの条件・移動先または終了理由、復帰先、引き継ぐ対象。段階は親UXとキーで特定。 |
| [IA-000148](../../../../03_IA/Definitions/IA-000059/ia_definition.md)/K001・K016、[IA-000231](../../../../03_IA/Definitions/IA-000060/ia_definition.md)、[IA-000599](../../../../03_IA/Definitions/IA-000063/ia_definition.md)/K001 | UC別はUC-IDから必要性と識別・誤認・責任を、UX別はUX-IDから段階別の連続性を導く。 |
| [IA-000600](../../../../03_IA/Definitions/IA-000064/ia_definition.md)、[IA-000601](../../../../03_IA/Definitions/IA-000066/ia_definition.md)、[IA-000602](../../../../03_IA/Definitions/IA-000067/ia_definition.md)、[IA-000604](../../../../03_IA/Definitions/IA-000065/ia_definition.md) | UX/Kごとに情報の利用・更新、段階間の引き継ぎ、分岐時の欠落と再確認、初回・途中開始の前提を対応付ける。 |
| [IA-000603](../../../../03_IA/Definitions/IA-000061/ia_definition.md)/K002〜K008 | 反映先ごとに1件。K005はMAP参照に移管、REL参照は別項目（0..1）。型・軸・関連性・図を区別し、該当する一種類だけを指す。未採番・不要なら問いまたは目的と理由を保持。 |
| [IA-000149](../../../../03_IA/Definitions/IA-000068/ia_definition.md)/K012・K018 | 直接の根拠UCとUXの段階を分ける。包含元からの根拠は再掲しない。旧「関連する体験」は意味を調べ、段階・成果・両方・未決に振り分ける。 |
| [IA-000152](../../../../03_IA/Definitions/IA-000078/ia_definition.md)/K011・[IA-000276](../../../../03_IA/Definitions/IA-000079/ia_definition.md) | 型ごとの行を維持し、LIF・REL・MAPも種別別の台帳で定義先・判断記録を引く。提案の検討状況と発行後の採否は別。 |
| [IA-000273](../../../../03_IA/Definitions/IA-000074/ia_definition.md)/K001〜K005 | MAP-ID、独立した問い1件、図1..N、関連するUXと段階は各0..N。凡例、検討した反例、結果、戻し先を追加。 |
| [IA-000150](../../../../03_IA/Definitions/IA-000072/ia_definition.md)/K001・K003・K005 | MAP上の線。包含・参照・伝播・利用目的の区分と読み方を追加。利用目的の線だけがRELを1件参照する。構造線は項目を参照し、伝播は出所と利用先を示す。 |
| [IA-000153](../../../../03_IA/Definitions/IA-000080/ia_definition.md)/K004、[IA-000154](../../../../03_IA/Definitions/IA-000085/ia_definition.md)/K004、[IA-000274](../../../../03_IA/Definitions/IA-000015/ia_definition.md)、[IA-000244](../../../../03_IA/Definitions/IA-000097/ia_definition.md)/K002 | UC、UX段階、RELの必要な組を版・範囲込みで引き渡す。UI・SPEC・QA別に対応先か対象外理由を残す。義務の出所は[IA-000113](../../../../03_IA/Definitions/IA-000007/ia_definition.md)で固定する。 |
| [IA-000220](../../../../03_IA/Definitions/IA-000037/ia_definition.md)/K008、[IA-000484](../../../../03_IA/Definitions/IA-010122/ia_definition.md)/K004、[IA-000032](../../../../03_IA/Definitions/IA-010126/ia_definition.md)/K004、[IA-000492](../../../../03_IA/Definitions/IA-010131/ia_definition.md) | 手段の根拠はUCと必要なUX段階で示す。段階別UCの照合、基本経路と利用目的の区別、未対応の関連性を戻す条件を規則モデルにも反映。 |

## 新しい情報型案：利用時に必要な関連性の定義

型の例であって個々の導線へのIA採番ではない。候補の項目名でレビューし、型の採否が決まってからIA-ID・K番号を発行する。

| 情報名 | 情報型 | 多重度 |
|---|---|---|
| 関連性の識別子 | REL-ID | 1 |
| 判断の目的 | テキスト | 1 |
| 利用場面と判断者 | UC・UX段階・利用者の組 | 1..N |
| 起点 | [IA-000232](../../../../03_IA/Definitions/IA-000062/ia_definition.md) | 1 |
| 併せて確認する対象 | 項目指定・特定条件・必要な版・経由項目の組 | 1..N |
| 基本経路だけで生じる負担・誤認 | テキスト | 1..N |
| 到達に影響する状態 | [IA-000234](../../../../03_IA/Definitions/IA-000070/ia_definition.md) | 0..N |
| 成立条件・例外と復帰 | 条件・処置・接点の組 | 1..N |
| 反例と確認方法 | 誤認・操作・期待結果の組 | 1..N |
| 判断記録 | 判断への参照 | 0..N |
| 工程別の扱い | [IA-000274](../../../../03_IA/Definitions/IA-000015/ia_definition.md) | 0..N |

段階に独立成果がないときはUCを省ける。採用時は判断記録と引き渡し処置を要する。各組の型と項目キー、[IA-000209](../../../../03_IA/Definitions/IA-000008/ia_definition.md)で工程固有IDと段階を版込みで指定できるかは、採番前の確認事項。
