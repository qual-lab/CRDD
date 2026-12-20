# 05 情報マップ｜代表3件の切替案

> 本文は検討当時の仮番号。定義へのリンクは[再編対応](../ia-cutover.md)に基づき、現行の意味の行き先を示す。

[レビュー入口](README.md) ／ [関連性の候補](relations.md) ／ [現行の図](../../../../03_IA/05_Information_Map.md)

候補・未発行。実線は図ごとに示した情報の伝播または構造上の参照。点線は判断時に一緒に確かめたい情報。点線は画面遷移・権限付与・新規データ項目を指さない。リンクは照合に使った現行版。反例の版記号は架空。

<a id="map-000002"></a>

## MAP-000002　開発成果物と識別子の伝播

**検証した実装がどの設計に基づき、どの版のどの条件を確かめたかまで戻れるか。**

[旧REL-000002](../../../../03_IA/Definitions/MAP-000002/map_definition.md) の主図・補助図を維持。実線は渡す向き。利用時の比較を新たに決めないので、RELなし。

### 要求から実装まで

```mermaid
flowchart TD
 E["探索記録"] -->|EXP-ID| R["要求"]
 R -->|REQ-ID と条件キー| A["要求別の分析"]
 A --> C["ユースケース<br/>UC-ID"]
 C -->|段階で再利用| U["利用体験 UX-ID"]
 U --> M["体験マップ"]
 C --> X["UC別の情報分析"]
 U -->|UX-ID と段階キー| J["UX別の情報分析"]
 X --> I["情報の設計"]
 J --> I
 I --> T["情報型 IA-ID"]
 I --> L["状態 LIF-ID"]
 I --> D["関連性 REL-ID"]
 T --> F["承認済みの条件"]
 L --> F
 D --> F
 C --> F
 U --> F
 F --> V["操作と表現 UI-ID"]
 F --> S["振る舞い SPEC-ID"]
 V --> B["基本設計 ARCH-ID"]
 S --> B
 B -->|設計の改訂版を固定| P["実装と設定の版"]
```

### 同じ実装版の何を確かめたか

```mermaid
flowchart TD
 R["要求の成立条件"] --> Q["出所別の検証義務"]
 U["UCの達成・UXの品質"] --> Q
 I["情報の整合・関連情報の照合条件"] --> Q
 V["操作と表現"] --> Q
 S["振る舞いの<br/>受入条件"] --> Q
 B["設計上の保証"] --> Q
 Q -->|出所の版と箇所| D["検証設計"]
 D -->|QA-ID と定義の版| T["検証結果"]
 P["実装と設定の版"] -->|検証対象| T
 T --> W["義務ごとの評価"]
 Q -->|未計画も含む| N["検証の進み具合"]
 W -->|評価があれば参照| N
```

| どこから戻るか | 照合先 |
|---|---|
| 条件と段階 | [IA-000142](../../../../03_IA/Definitions/IA-000041/ia_definition.md)/K018 → [IA-000207](../../../../03_IA/Definitions/IA-000043/ia_definition.md)/K002・K003、[IA-000229](../../../../03_IA/Definitions/IA-000054/ia_definition.md)/K008。新しい型名と入力は[情報モデル差分](model.md)を使用。 |
| 実装の基準 | [IA-000208](../../../../03_IA/Definitions/IA-000003/ia_definition.md)/K004 → [IA-000109](../../../../03_IA/Definitions/IA-000002/ia_definition.md)。改訂は[IA-000109](../../../../03_IA/Definitions/IA-000002/ia_definition.md)/K002、設計IDは[IA-000109](../../../../03_IA/Definitions/IA-000002/ia_definition.md)/K001 → [IA-000108](../../../../03_IA/Definitions/IA-000001/ia_definition.md)/K001から読み、[IA-000208](../../../../03_IA/Definitions/IA-000003/ia_definition.md)/K001と照合。同じARCH-IDにつき基準版は一つ。 |
| 検証対象・検証設計 | [IA-000240](../../../../03_IA/Definitions/IA-000088/ia_definition.md)/K001の実装版を、K002からたどる[IA-000157](../../../../03_IA/Definitions/IA-000102/ia_definition.md)/K005と照合。QA-ID・定義版は[IA-000157](../../../../03_IA/Definitions/IA-000102/ia_definition.md)/K003・K004。[IA-000156](../../../../03_IA/Definitions/IA-000096/ia_definition.md)/K001 → [IA-000244](../../../../03_IA/Definitions/IA-000097/ia_definition.md)/K002 → [IA-000113](../../../../03_IA/Definitions/IA-000007/ia_definition.md)/K001・K002で出所に戻る。 |
| 確認範囲 | [IA-000248](../../../../03_IA/Definitions/IA-000103/ia_definition.md)/K007、[IA-000251](../../../../03_IA/Definitions/IA-000106/ia_definition.md)/K007、[IA-000254](../../../../03_IA/Definitions/IA-000110/ia_definition.md)/K004。[検証の進行](../../../../03_IA/Definitions/LIF-000004/lif_definition.md#lif-000004-k002)と[根拠の有効性](../../../../03_IA/Definitions/LIF-000004/lif_definition.md#lif-000004-k003)は別。 |

**照合結果。** 設計に改訂1〜3があっても実装Aの基準は改訂2、検証はQA定義版4、義務の出所は要求版1/K003と区別できる。実装Bは対象に登録しただけでは未実施。Aの観測をBの確認実績にしない。QA-IDのない未計画の義務も出所から数える。評価のない義務を評価済みとせず、進行と合否を分ける。図中の情報設計・承認条件は複数入力のまとめで、MAPを仕様として渡さない。

<a id="map-000005"></a>

## MAP-000005　AIへの委任と業務実行

**届いた結果を、元の依頼と実行時の委任条件に照らして受け入れられるか。**

[旧REL-000005](../../../../03_IA/Definitions/MAP-000004/map_definition.md) ／ [UX-910014/K007の分析元](../../../../03_IA/Analysis/UX-000114/ia_analysis.md) ／ [REL-910002](relations.md#rel-910002)

### 目標と作業、試行の関係

実線は参照する側から参照先へ。依頼と作業は内容・受付を介した関係をまとめた。委任条件は試行の実施記録からたどる。

```mermaid
classDiagram
 class Request["作業の依頼"]
 class Goal["目標"]
 class Task["作業"]
 class Attempt["試行"]
 class Scope["当時の委任条件"]
 Request "0..*" --> "0..*" Goal : 指定・合意
 Request --> "0..*" Task : 受付後の作業
 Task "0..*" --> "0..*" Goal : 達成に貢献
 Attempt "0..*" --> "1" Task : 実行対象
 Attempt --> "0..1" Request : 元の依頼
 Attempt --> "0..1" Scope : 適用
 Scope --> Request : 委任の対象
```

### 届いた結果を確かめる

実線は確認に使う情報の流れ。試行を伴う経路を示す。点線は受け取った側が元の条件に戻って照合する向き。

```mermaid
flowchart TD
 A["今回の試行"] --> B["個々の操作"]
 A --> D["当時の委任条件"]
 B --> X["実際に起きた変化"]
 B --> H["依頼者側に届いた作業結果"]
 H -.->|REL-910002| E["必要な範囲・版・指定した試行"]
 H --> C["必要な結果が<br/>そろったか"]
 E --> C
 X --> F["完了条件ごとの<br/>達成状況"]
 C --> F
 D --> F
 F --> G["完了報告"]
 G --> J["権限のある人が<br/>受入可否を判断"]
```

| 何を区別するか | 照合先 |
|---|---|
| 依頼と分解 | [IA-000179](../../../../03_IA/Definitions/IA-020080/ia_definition.md)/K001 → [IA-000332](../../../../03_IA/Definitions/IA-020082/ia_definition.md)/K007 → [IA-000177](../../../../03_IA/Definitions/IA-020074/ia_definition.md)。[IA-000179](../../../../03_IA/Definitions/IA-020080/ia_definition.md)/K002の受付 → [IA-000333](../../../../03_IA/Definitions/IA-020083/ia_definition.md)/K006 → [IA-000180](../../../../03_IA/Definitions/IA-020084/ia_definition.md)/K005。目標が決まっても作業は0件でよい。 |
| 何回目か・当時の委任 | [IA-000181](../../../../03_IA/Definitions/IA-020087/ia_definition.md)/K003・K004・K005、[IA-000336](../../../../03_IA/Definitions/IA-020088/ia_definition.md)/K001で実行回、K006 → [IA-000105](../../../../03_IA/Definitions/IA-020001/ia_definition.md)/K003・K004。[同じ試行の再開と別の試行](../../../../03_IA/Definitions/LIF-020011/lif_definition.md#lif-020011-k004)を区別。 |
| 実際の影響と受領 | [IA-000340](../../../../03_IA/Definitions/IA-020094/ia_definition.md)/K008〜K010・K013、[IA-000342](../../../../03_IA/Definitions/IA-020097/ia_definition.md)/K001・K003・K006・K007、[IA-000615](../../../../03_IA/Definitions/IA-020096/ia_definition.md)/K002・K003・K004・K006、[IA-000341](../../../../03_IA/Definitions/IA-020095/ia_definition.md)/K003。[受領状況](../../../../03_IA/Definitions/LIF-020010/lif_definition.md#lif-020010-k002)と達成は別。 |
| 条件と受入 | [IA-000187](../../../../03_IA/Definitions/IA-000127/ia_definition.md)/K001 → [IA-000266](../../../../03_IA/Definitions/IA-000128/ia_definition.md)。条件は[IA-000266](../../../../03_IA/Definitions/IA-000128/ia_definition.md)/K004 → [IA-000268](../../../../03_IA/Definitions/IA-000130/ia_definition.md)/K003・K008・K009、委任は[IA-000266](../../../../03_IA/Definitions/IA-000128/ia_definition.md)/K007 → [IA-000105](../../../../03_IA/Definitions/IA-020001/ia_definition.md)、結果は[IA-000266](../../../../03_IA/Definitions/IA-000128/ia_definition.md)/K008 → [IA-000183](../../../../03_IA/Definitions/IA-020093/ia_definition.md)/K002 → [IA-000341](../../../../03_IA/Definitions/IA-020095/ia_definition.md)。受入判断は[IA-000187](../../../../03_IA/Definitions/IA-000127/ia_definition.md)/K003 → [IA-000107](../../../../03_IA/Definitions/IA-020008/ia_definition.md)。 |

**照合結果。** 目標だけ合意した段階も表せる。第2回の版Bが必要なら、第1回の版Aが遅れて届いても、第1回が同じ版Bでも代用できない。第2回の結果が一部なら残りを未受領として扱う。全件一致後に届いた旧版は履歴に残し、受領を取り消さない。操作の影響や人の受入は別に確認する。

<a id="map-010022"></a>

## MAP-010022　発信と反応

**反応から、当時その媒体に実際に載った主張と、その根拠だけに戻れるか。**

[旧REL-010022](../../../../03_IA/Definitions/MAP-000002/map_definition.md) ／ [UX-910022/K007〜K010の分析元](../../../../03_IA/Analysis/UX-000122/ia_analysis.md) ／ [REL-910003](relations.md#rel-910003)

実線は情報が使われる向き。点線は反応を調べる人が根拠を確かめる向き。訂正前後の掲載記録は別々に残す。

```mermaid
flowchart TD
 E["探索記録"] --> C["発信用の原稿"]
 V["紹介する製品の<br/>バージョン"] --> C
 C --> A["主張と根拠<br/>適用条件"]
 A --> M["媒体ごとの主張と<br/>掲載・省略の記録"]
 C --> M
 M --> J["公開するかの判断"]
 J -->|承認の範囲| P["その媒体に<br/>実際に載った内容"]
 M --> P
 P -->|反応の対象を特定| O["公開後に確認した反応"]
 O -.->|REL-910003| M
 O -->|掲載版を特定できたら| I["反応の解釈"]
 I --> Q["次に確かめる問い"]
 Q -->|再探索| E
 Q -->|表現の見直し| C
```

| どこまでたどるか | 照合先 |
|---|---|
| 一つの発信から複数の媒体へ | [IA-000196](../../../../03_IA/Definitions/IA-000138/ia_definition.md)/K001が主張、K004が原稿版。[IA-000196](../../../../03_IA/Definitions/IA-000138/ia_definition.md)/K022 → [IA-000272](../../../../03_IA/Definitions/IA-000142/ia_definition.md)/K004〜K006・K009〜K011。[訂正後の公開](../../../../03_IA/Definitions/LIF-000009/lif_definition.md#lif-000009-k001)で過去を置換しない。 |
| 反応から主張へ | [IA-000380](../../../../03_IA/Definitions/IA-020153/ia_definition.md)/K005・K015・K016で元の観測日時・集計期間・特定状況を確認。[IA-000380](../../../../03_IA/Definitions/IA-020153/ia_definition.md)/K001 → [IA-000272](../../../../03_IA/Definitions/IA-000142/ia_definition.md)/K011 → [IA-000614](../../../../03_IA/Definitions/IA-000143/ia_definition.md)。K002〜K006で掲載事実を確認し、[IA-000614](../../../../03_IA/Definitions/IA-000143/ia_definition.md)/K001 → [IA-000610](../../../../03_IA/Definitions/IA-000140/ia_definition.md)/K002・K003で根拠と条件に戻る。 |
| 解釈と再調査 | [IA-000381](../../../../03_IA/Definitions/IA-020154/ia_definition.md)/K001を逆引きして一つの反応に対する複数の解釈を比べる。K004・K006・K008から次の問い、探索・原稿へ。 |

**照合結果。** 長文にA・B、短文にAのみを掲載。短文を後日訂正してBを追加しても、訂正前の短文への反応は旧掲載のAだけに照合する。条件の省略も確認する。訂正をまたぐ集計で版を一つに特定できなければ[掲載版の特定待ち](../../../../03_IA/Definitions/LIF-000009/lif_definition.md#lif-000009-k002)。原因を断定しない。
