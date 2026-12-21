# CRDDの情報モデル

> [改訂版の判断記録](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)：Qual-Labが採用し、UIへ全範囲の移行を承認。今回のSPECへの移行範囲はSPEC検討時に判断する。

承認者: Qual-Lab

> 旧版の履歴：[利用範囲を含む改訂版 6bc8a8375ca8](../99_Roadmap/Changes/CHG-000083/change.md#usage-review)：Qual-Labが採用し、UI・SPECへの通常移行を承認。情報マップはUIのみに渡す。
工程規則: [23_IA.md](../23_IA.md)

## 情報モデルの導出

[利用チャネル](Definitions/IA-000036/ia_definition.md#ia-000036-k016)の区分を、[利用手段の必要性](Definitions/IA-000037/ia_definition.md#ia-000037-k018)から同じ経路の中で指定する。情報型の所属や同一性は変わらない。

CRDDでは、情報の役割で三つのモデルに分けた。[標準の改定](Analysis/UX-000105/ia_analysis.md)という一つの仕事でも、次の三つは別々に変わる。

| 情報モデル | 何をまとめるか | 標準を改定する例 |
|---|---|---|
| [規則モデル](#規則モデル) | 仕事に適用する手順や判断の基準 | [改定と発行の基準](Definitions/IA-010255/ia_definition.md)から、誰の承認が必要かを調べる |
| [成果物モデル](#成果物モデル) | 作成し、評価や引き渡しの対象とするもの | [変更記録](Definitions/IA-000131/ia_definition.md)から、何をなぜ変え、何を維持するかを読む |
| [業務・実行情報モデル](#業務・実行情報モデル) | 個々の仕事と、実際に起きたこと | [標準の改定](Definitions/IA-020149/ia_definition.md)から、同じ変更IDで対象版・影響先・発行実績を追う |

変更記録があっても発行済みとは限らない。仕事別にまとめるだけでは、判断の基準と実績を見分けにくい。また、[規則を適用するAI](Analysis/CH-000001/ia_analysis.md)と[改定案を読む人](Analysis/CH-000002/ia_analysis.md)は同じ規則を参照する。適用中の版と改定案は区別し、経路ごとに正本を作らない。

[現実の仕事](../01_Discovery/02_Domain_Understanding.md#ドメイン全体像)に沿う分類はモデル内の小分類に生かし、経路は利用条件として扱う。例えば[完了報告](Analysis/UC-000047/ia_analysis.md)は、[実行結果](Definitions/IA-020093/ia_definition.md)を参照し、[報告時点で何を達成できたか](Definitions/IA-000128/ia_definition.md)を伝える成果物である。[モデルをまたぐ関係](Definitions/MAP-000001/map_definition.md)は情報マップで確認できる。

規則と各情報の成立条件は、該当する情報を扱うどのチャネルにも適用する。
[利用チャネルの全体像](../02_UX/03_Journey_Map.md#利用チャネルの全体像)に沿い、特定の手段を指定するのは体験の成立に必要な範囲に限る。
「限定なし」は手段を固定しないことを表し、全経路での提供や操作の許可を意味しない。
MCPとHTTP APIは連携方式であり、利用者が直接使う手段とは区別する。

---

## 成果物モデル

```text
成果物モデル
├─ 成果物と識別
│   ├─ IA-000001：成果物
│   ├─ IA-000002：成果物の版
│   │   └─ IA-000003：実装と設定を再現するための情報
│   ├─ IA-000004：安定コンテキストID
│   └─ IA-000005：工程固有の識別子
├─ 全体の案内と工程の引き渡し
│   ├─ IA-000010：用語
│   ├─ IA-000011：案内と参照先
│   │   └─ IA-000007：成果物への参照
│   │       ├─ IA-000008：参照する成果物と箇所
│   │       │   └─ IA-000006：ローカルキー（ローカルID）
│   │       └─ IA-000009：どの改訂版を参照するか
│   ├─ IA-000012：工程の成果物一覧
│   │   ├─ IA-000007：成果物への参照（共用）
│   │   └─ IA-000013：成果物の案内
│   │       └─ IA-000007：成果物への参照（共用）
│   └─ IA-000014：次の工程への引き渡し記録
├─ Discovery
│   ├─ IA-000016：探索記録
│   │   ├─ IA-000017：問題認識の確認
│   │   └─ IA-000018：解決方針の候補
│   ├─ IA-000019：ドメイン理解
│   │   ├─ IA-000024：立場・職種
│   │   ├─ IA-000025：業務ロール
│   │   ├─ IA-000026：業務概念
│   │   │   └─ IA-000027：業務概念の結び付き
│   │   ├─ IA-000020：現在の活動
│   │   │   └─ IA-000023：業務上の受け渡し
│   │   ├─ IA-000021：業務理解の根拠
│   │   └─ IA-000022：立場と業務ロールの対応
│   ├─ IA-000028：要求
│   │   ├─ IA-000029：要求条件
│   │   └─ IA-000015：他工程への引き渡し条件
│   │       └─ IA-000007：成果物への参照（共用）
│   ├─ IA-000030：探索台帳
│   ├─ IA-000031：要求台帳
│   └─ IA-000032：将来検討する候補
│       └─ IA-000007：成果物への参照（共用）
├─ UX
│   ├─ IA-000033：目指す利用体験
│   ├─ IA-000034：利用者像
│   │   └─ IA-000007：成果物への参照（共用）
│   ├─ IA-000035：利用場面
│   │   └─ IA-000037：利用手段の必要性
│   ├─ IA-000036：利用チャネル
│   ├─ IA-000038：接点
│   │   ├─ IA-000039：接点での行為
│   │   └─ IA-000040：接点間の引き継ぎと結果確認
│   ├─ IA-000041：UX分析
│   │   ├─ IA-000044：場面ごとの分析
│   │   ├─ IA-000045：要求で後の工程に委ねた問いの検討
│   │   ├─ IA-000046：未解決事項
│   │   ├─ IA-000042：体験候補
│   │   └─ IA-000043：要求条件と利用者が得る成果の対応
│   ├─ IA-000047：UC定義
│   │   ├─ IA-000048：体験の分岐
│   │   ├─ IA-000049：失敗からの回復
│   │   ├─ IA-000058：提供する支援
│   │   ├─ IA-000046：未解決事項（共用）
│   │   └─ IA-000015：他工程への引き渡し条件（共用）
│   ├─ IA-000050：UC・UX・CHの台帳
│   ├─ IA-000051：体験マップ
│   │   └─ IA-000056：体験品質
│   │       └─ IA-000057：品質の優先判断
│   └─ IA-000052：利用の流れ
│       ├─ IA-000053：利用場面と開始段階の対応
│       ├─ IA-000054：利用の流れを構成する一段階
│       │   └─ IA-000055：段階からの分岐と接続
│       └─ IA-000056：体験品質（共用）
├─ IA
│   ├─ IA-000059：UC別IA分析
│   │   ├─ IA-000046：未解決事項（共用）
│   │   ├─ IA-000060：成果に必要な情報
│   │   └─ IA-000061：分析から設計への反映
│   │       ├─ IA-000062：情報項目の指定
│   │       └─ IA-000070：状態の指定（共用）
│   ├─ IA-000063：UX別IA分析
│   │   ├─ IA-000064：各段階で使う情報
│   │   │   └─ IA-000065：利用場面ごとに開始時に確かめる情報
│   │   ├─ IA-000066：段階間の引き継ぎ
│   │   ├─ IA-000067：分岐・復帰時の情報
│   │   ├─ IA-000046：未解決事項（共用）
│   │   └─ IA-000061：分析から設計への反映（共用）
│   ├─ IA-000145：CH別IA分析
│   │   ├─ IA-000146：利用経路ごとに比較する仕事
│   │   ├─ IA-000147：経路で共通にする情報と相違点
│   │   ├─ IA-000148：経路の切替時に照合する情報
│   │   ├─ IA-000061：分析から設計への反映（共用）
│   │   └─ IA-000046：未解決事項（共用）
│   ├─ IA-000068：情報型の定義
│   │   ├─ IA-000069：情報型の構成項目
│   │   │   ├─ IA-000062：情報項目の指定（共用）
│   │   │   └─ IA-000070：状態の指定（共用）
│   │   ├─ IA-000071：情報型の制約
│   │   └─ IA-000015：他工程への引き渡し条件（共用）
│   ├─ IA-000073：利用時に必要な情報の関連性
│   │   ├─ IA-000062：情報項目の指定（起点・共用）
│   │   ├─ IA-000062：情報項目の指定（併せて知る情報・共用）
│   │   └─ IA-000070：状態の指定（共用）
│   ├─ IA-000074：情報マップ
│   │   └─ IA-000072：情報同士の関係
│   │       ├─ IA-000062：情報項目の指定（起点・共用）
│   │       └─ IA-000062：情報項目の指定（終点・共用）
│   ├─ IA-000075：状態定義
│   │   ├─ IA-000062：情報項目の指定（共用）
│   │   ├─ IA-000076：状態の意味
│   │   └─ IA-000077：状態の遷移
│   └─ IA-000078：IA台帳
│       └─ IA-000079：個別定義の台帳項目
├─ 操作・振る舞い・基本設計
│   ├─ IA-000080：操作と表現の定義
│   │   ├─ IA-000081：接点別の表現
│   │   │   ├─ IA-000062：情報項目の指定（共用）
│   │   │   ├─ IA-000083：操作と結果の伝達
│   │   │   └─ IA-000082：見本の比較
│   │   ├─ IA-000015：他工程への引き渡し条件（共用）
│   │   └─ IA-000084：操作と振る舞いの対応
│   ├─ IA-000085：振る舞いの定義
│   │   ├─ IA-000086：個別の振る舞い
│   │   └─ IA-000015：他工程への引き渡し条件（共用）
│   └─ IA-000087：基本設計
│       ├─ IA-000007：成果物への参照（依存先・共用）
│       ├─ IA-000007：成果物への参照（詳細設計領域・共用）
│       ├─ IA-000088：検証した実装と設定
│       └─ IA-000015：他工程への引き渡し条件（共用）
├─ レビューと品質保証
│   ├─ IA-000089：確認結果
│   │   ├─ IA-000092：確認の前提
│   │   │   └─ IA-000007：成果物への参照（共用）
│   │   ├─ IA-000093：確認結果の判定
│   │   │   ├─ IA-000007：成果物への参照（共用）
│   │   │   └─ IA-000094：指摘と再確認
│   │   │       └─ IA-000007：成果物への参照（共用）
│   │   ├─ IA-000091：観点別の評価
│   │   └─ IA-000090：是正方針の調整
│   ├─ IA-000095：準拠表明
│   ├─ IA-000096：品質保証の定義
│   │   ├─ IA-000097：検証義務
│   │   │   └─ IA-000007：成果物への参照（共用）
│   │   └─ IA-000098：検証の設計
│   │       ├─ IA-000099：検証項目
│   │       │   ├─ IA-000007：成果物への参照（共用）
│   │       │   └─ IA-000101：検証手順
│   │       └─ IA-000100：義務別の評価計画
│   ├─ IA-000102：検証結果
│   │   ├─ IA-000103：検証項目の観測
│   │   │   └─ IA-000007：成果物への参照（共用）
│   │   └─ IA-000104：検証の評価
│   │       ├─ IA-000105：検証項目の判定
│   │       └─ IA-000106：検証義務の評価
│   └─ IA-000107：現在の品質状態
│       ├─ IA-000108：品質の評価
│       │   ├─ IA-000110：検証義務ごとの進み具合
│       │   │   ├─ IA-000007：成果物への参照（共用）
│       │   │   └─ IA-000112：検証で確認した範囲
│       │   └─ IA-000111：品質指標の算出根拠
│       └─ IA-000109：根拠の有効性
├─ 計画・手順・報告
│   ├─ IA-000113：ロードマップ
│   │   └─ IA-000114：ロードマップ上の目標
│   ├─ IA-000115：計画
│   │   ├─ IA-000116：計画の構成
│   │   │   └─ IA-000118：計画上の作業項目
│   │   └─ IA-000117：目標達成の見通し
│   │       └─ IA-000007：成果物への参照（共用）
│   ├─ IA-000119：プロジェクトの現在地
│   │   ├─ IA-000120：案件の現況
│   │   │   └─ IA-000007：成果物への参照（共用）
│   │   ├─ IA-000121：次の判断材料
│   │   │   └─ IA-000007：成果物への参照（共用）
│   │   └─ IA-000122：案件間の比較
│   │       └─ IA-000123：比較対象の案件
│   ├─ IA-000124：作業手順
│   │   └─ IA-000125：手順の一段階
│   ├─ IA-000126：再利用する手法
│   └─ IA-000127：完了報告
│       ├─ IA-000128：依頼した範囲と実際の結果の照合
│       │   └─ IA-000130：完了条件ごとの達成状況
│       │       └─ IA-000007：成果物への参照（共用）
│       └─ IA-000129：完了時に残った課題
├─ 変更記録と影響分析
│   └─ IA-000131：変更
│       ├─ IA-000133：変更対象
│       │   ├─ IA-000007：成果物への参照（共用）
│       │   └─ IA-000134：変更の反映先
│       │       └─ IA-000007：成果物への参照（共用）
│       ├─ IA-000135：影響分析
│       │   └─ IA-000137：変更対象ごとの調査
│       │       └─ IA-000136：依存先と利用側への影響
│       │           ├─ IA-000007：成果物への参照（依存先・共用）
│       │           └─ IA-000007：成果物への参照（利用側・共用）
│       └─ IA-000132：変更経路の選択と実績
└─ 発信と利用条件
    ├─ IA-000138：発信内容
    │   ├─ IA-000140：発信する主張とその根拠
    │   │   └─ IA-000007：成果物への参照（共用）
    │   ├─ IA-000141：行動を促す場合の案内
    │   ├─ IA-000142：媒体ごとの公開
    │   │   └─ IA-000143：媒体ごとの主張と掲載内容の対応
    │   │   └─ IA-000007：成果物への参照（共用）
    │   └─ IA-000139：発信前の探索判断
    └─ IA-000144：利用条件の案内
        └─ IA-000007：成果物への参照（共用）
```

<a id="group-108"></a>

### 成果物と識別

IDは発行元が管理し、参照する側が対象と必要な版を示す。
- [IA-000001：成果物](Definitions/IA-000001/ia_definition.md)
- [IA-000002：成果物の版](Definitions/IA-000002/ia_definition.md)
- [IA-000003：実装と設定を再現するための情報](Definitions/IA-000003/ia_definition.md)
- [IA-000004：安定コンテキストID](Definitions/IA-000004/ia_definition.md)
- [IA-000005：工程固有の識別子](Definitions/IA-000005/ia_definition.md)
- [IA-000006：ローカルキー（ローカルID）](Definitions/IA-000006/ia_definition.md)
- [IA-000007：成果物への参照](Definitions/IA-000007/ia_definition.md)
- [IA-000008：参照する成果物と箇所](Definitions/IA-000008/ia_definition.md)
- [IA-000009：どの改訂版を参照するか](Definitions/IA-000009/ia_definition.md)

<a id="group-115"></a>

### 全体の案内と工程の引き渡し

[成果物の版](Definitions/IA-000002/ia_definition.md)と範囲を次工程の正式な入力にするかは、成果物の採否とは別に移行の決定者が判断する。
- [IA-000010：用語](Definitions/IA-000010/ia_definition.md)
- [IA-000011：案内と参照先](Definitions/IA-000011/ia_definition.md)
- [IA-000012：工程の成果物一覧](Definitions/IA-000012/ia_definition.md)
- [IA-000013：成果物の案内](Definitions/IA-000013/ia_definition.md)
- [IA-000014：次の工程への引き渡し記録](Definitions/IA-000014/ia_definition.md)
- [IA-000015：他工程への引き渡し条件](Definitions/IA-000015/ia_definition.md)

<a id="group-128"></a>

### Discovery

探索担当は当事者と現在の仕事を確かめ、要求担当は解決する範囲をまとめる。
検討の手段は限定しない。
[UX分析](Definitions/IA-000041/ia_definition.md)の対象は、[要求台帳](Definitions/IA-000031/ia_definition.md)で採用となった要求のうち移行が承認された範囲に限る。
品質分析では要求の成立条件と検証意図を受け取る。
- [IA-000016：探索記録](Definitions/IA-000016/ia_definition.md)
- [IA-000017：問題認識の確認](Definitions/IA-000017/ia_definition.md)
- [IA-000018：解決方針の候補](Definitions/IA-000018/ia_definition.md)
- [IA-000019：ドメイン理解](Definitions/IA-000019/ia_definition.md)
- [IA-000020：現在の活動](Definitions/IA-000020/ia_definition.md)
- [IA-000021：業務理解の根拠](Definitions/IA-000021/ia_definition.md)
- [IA-000022：立場と業務ロールの対応](Definitions/IA-000022/ia_definition.md)
- [IA-000023：業務上の受け渡し](Definitions/IA-000023/ia_definition.md)
- [IA-000024：立場・職種](Definitions/IA-000024/ia_definition.md)
- [IA-000025：業務ロール](Definitions/IA-000025/ia_definition.md)
- [IA-000026：業務概念](Definitions/IA-000026/ia_definition.md)
- [IA-000027：業務概念の結び付き](Definitions/IA-000027/ia_definition.md)
- [IA-000028：要求](Definitions/IA-000028/ia_definition.md)
- [IA-000029：要求条件](Definitions/IA-000029/ia_definition.md)
- [IA-000030：探索台帳](Definitions/IA-000030/ia_definition.md)
- [IA-000031：要求台帳](Definitions/IA-000031/ia_definition.md)
- [IA-000032：将来検討する候補](Definitions/IA-000032/ia_definition.md)

<a id="group-137"></a>

### UX

UX担当は[要求定義](Definitions/IA-000028/ia_definition.md)を基に利用者・提供側と体験を確かめる。
関係する現在の仕事や役割は[ドメイン理解](Definitions/IA-000019/ia_definition.md)と照合する。
[体験マップ](Definitions/IA-000051/ia_definition.md)に製品全体のつながりと共通の品質を、[利用の流れ（Journey）](Definitions/IA-000052/ia_definition.md)の個別定義に段階とその流れに固有の品質を示す。
[UC別IA分析](Definitions/IA-000059/ia_definition.md)には成果の条件、[UX別IA分析](Definitions/IA-000063/ia_definition.md)には仕事の流れと各段階で守る成果の条件を移行承認の範囲で渡す。[CH別IA分析](Definitions/IA-000145/ia_definition.md)では、同じ経路を使う仕事の提供条件と、経路間で引き継ぐ情報を比較する。品質分析には成立条件と反例を渡す。
品質条件が競合する場合は、判断者が優先する条件を決める。
- [IA-000033：目指す利用体験](Definitions/IA-000033/ia_definition.md)
- [IA-000034：利用者像](Definitions/IA-000034/ia_definition.md)
- [IA-000035：利用場面](Definitions/IA-000035/ia_definition.md)
- [IA-000036：利用チャネル](Definitions/IA-000036/ia_definition.md)
- [IA-000037：利用手段の必要性](Definitions/IA-000037/ia_definition.md)
- [IA-000038：接点](Definitions/IA-000038/ia_definition.md)
- [IA-000039：接点での行為](Definitions/IA-000039/ia_definition.md)
- [IA-000040：接点間の引き継ぎと結果確認](Definitions/IA-000040/ia_definition.md)
- [IA-000041：UX分析](Definitions/IA-000041/ia_definition.md)
- [IA-000042：体験候補](Definitions/IA-000042/ia_definition.md)
- [IA-000043：要求条件と利用者が得る成果の対応](Definitions/IA-000043/ia_definition.md)
- [IA-000044：場面ごとの分析](Definitions/IA-000044/ia_definition.md)
- [IA-000045：要求で後の工程に委ねた問いの検討](Definitions/IA-000045/ia_definition.md)
- [IA-000046：未解決事項](Definitions/IA-000046/ia_definition.md)
- [IA-000047：UC定義](Definitions/IA-000047/ia_definition.md)
- [IA-000048：体験の分岐](Definitions/IA-000048/ia_definition.md)
- [IA-000049：失敗からの回復](Definitions/IA-000049/ia_definition.md)
- [IA-000050：UC・UX・CHの台帳](Definitions/IA-000050/ia_definition.md)
- [IA-000051：体験マップ](Definitions/IA-000051/ia_definition.md)
- [IA-000052：利用の流れ](Definitions/IA-000052/ia_definition.md)
- [IA-000053：利用場面と開始段階の対応](Definitions/IA-000053/ia_definition.md)
- [IA-000054：利用の流れを構成する一段階](Definitions/IA-000054/ia_definition.md)
- [IA-000055：段階からの分岐と接続](Definitions/IA-000055/ia_definition.md)
- [IA-000056：体験品質](Definitions/IA-000056/ia_definition.md)
- [IA-000057：品質の優先判断](Definitions/IA-000057/ia_definition.md)
- [IA-000058：提供する支援](Definitions/IA-000058/ia_definition.md)

<a id="group-148"></a>

### IA

情報設計担当は体験を決めた側と必要な情報を照合し、品質分析ではその見分け方・見つけ方を扱う。
IA完了後、移行を承認した範囲の[UC定義](Definitions/IA-000047/ia_definition.md)と[情報のまとまり](Definitions/IA-000068/ia_definition.md)を組にしてUI・SPECへ渡す。
- [IA-000059：UC別IA分析](Definitions/IA-000059/ia_definition.md)
- [IA-000060：成果に必要な情報](Definitions/IA-000060/ia_definition.md)
- [IA-000061：分析から設計への反映](Definitions/IA-000061/ia_definition.md)
- [IA-000062：情報項目の指定](Definitions/IA-000062/ia_definition.md)
- [IA-000063：UX別IA分析](Definitions/IA-000063/ia_definition.md)
- [IA-000064：各段階で使う情報](Definitions/IA-000064/ia_definition.md)
- [IA-000065：利用場面ごとに開始時に確かめる情報](Definitions/IA-000065/ia_definition.md)
- [IA-000066：段階間の引き継ぎ](Definitions/IA-000066/ia_definition.md)
- [IA-000067：分岐・復帰時の情報](Definitions/IA-000067/ia_definition.md)
- [IA-000145：CH別IA分析](Definitions/IA-000145/ia_definition.md)
- [IA-000146：利用経路ごとに比較する仕事](Definitions/IA-000146/ia_definition.md)
- [IA-000147：経路で共通にする情報と相違点](Definitions/IA-000147/ia_definition.md)
- [IA-000148：経路の切替時に照合する情報](Definitions/IA-000148/ia_definition.md)
- [IA-000068：情報型の定義](Definitions/IA-000068/ia_definition.md)
- [IA-000069：情報型の構成項目](Definitions/IA-000069/ia_definition.md)
- [IA-000070：状態の指定](Definitions/IA-000070/ia_definition.md)
- [IA-000071：情報型の制約](Definitions/IA-000071/ia_definition.md)
- [IA-000072：情報同士の関係](Definitions/IA-000072/ia_definition.md)
- [IA-000073：利用時に必要な情報の関連性](Definitions/IA-000073/ia_definition.md)
- [IA-000074：情報マップ](Definitions/IA-000074/ia_definition.md)
- [IA-000075：状態定義](Definitions/IA-000075/ia_definition.md)
- [IA-000076：状態の意味](Definitions/IA-000076/ia_definition.md)
- [IA-000077：状態の遷移](Definitions/IA-000077/ia_definition.md)
- [IA-000078：IA台帳](Definitions/IA-000078/ia_definition.md)
- [IA-000079：個別定義の台帳項目](Definitions/IA-000079/ia_definition.md)

<a id="group-153"></a>

### 操作・振る舞い・基本設計

UI担当と仕様担当は[操作と表現の定義](Definitions/IA-000080/ia_definition.md)と[振る舞いの定義](Definitions/IA-000085/ia_definition.md)を照合する。
設計担当は画面を介さない処置も含め、実装・検証と移行時に守る条件を[基本設計](Definitions/IA-000087/ia_definition.md)に示す。

- [IA-000080：操作と表現の定義](Definitions/IA-000080/ia_definition.md)
- [IA-000081：接点別の表現](Definitions/IA-000081/ia_definition.md)
- [IA-000082：見本の比較](Definitions/IA-000082/ia_definition.md)
- [IA-000083：操作と結果の伝達](Definitions/IA-000083/ia_definition.md)
- [IA-000084：操作と振る舞いの対応](Definitions/IA-000084/ia_definition.md)
- [IA-000085：振る舞いの定義](Definitions/IA-000085/ia_definition.md)
- [IA-000086：個別の振る舞い](Definitions/IA-000086/ia_definition.md)
- [IA-000087：基本設計](Definitions/IA-000087/ia_definition.md)
- [IA-000088：検証した実装と設定](Definitions/IA-000088/ia_definition.md)

<a id="group-123"></a>

### レビューと品質保証

確認者が記録した結果は、是正や[工程の引き渡し](Definitions/IA-000014/ia_definition.md)を判断する根拠になる。
品質担当が各工程の検証義務をまとめ、検証者が実施結果を記録し、評価者が義務ごとの達成を判定する。
[確認結果](Definitions/IA-000089/ia_definition.md)・準拠表明の根拠・検証記録・[現在の品質状態](Definitions/IA-000107/ia_definition.md)と残るリスクは、外部ツールなしで確認できる。
- [IA-000089：確認結果](Definitions/IA-000089/ia_definition.md)
- [IA-000090：是正方針の調整](Definitions/IA-000090/ia_definition.md)
- [IA-000091：観点別の評価](Definitions/IA-000091/ia_definition.md)
- [IA-000092：確認の前提](Definitions/IA-000092/ia_definition.md)
- [IA-000093：確認結果の判定](Definitions/IA-000093/ia_definition.md)
- [IA-000094：指摘と再確認](Definitions/IA-000094/ia_definition.md)
- [IA-000095：準拠表明](Definitions/IA-000095/ia_definition.md)
- [IA-000096：品質保証の定義](Definitions/IA-000096/ia_definition.md)
- [IA-000097：検証義務](Definitions/IA-000097/ia_definition.md)
- [IA-000098：検証の設計](Definitions/IA-000098/ia_definition.md)
- [IA-000099：検証項目](Definitions/IA-000099/ia_definition.md)
- [IA-000100：義務別の評価計画](Definitions/IA-000100/ia_definition.md)
- [IA-000101：検証手順](Definitions/IA-000101/ia_definition.md)
- [IA-000102：検証結果](Definitions/IA-000102/ia_definition.md)
- [IA-000103：検証項目の観測](Definitions/IA-000103/ia_definition.md)
- [IA-000104：検証の評価](Definitions/IA-000104/ia_definition.md)
- [IA-000105：検証項目の判定](Definitions/IA-000105/ia_definition.md)
- [IA-000106：検証義務の評価](Definitions/IA-000106/ia_definition.md)
- [IA-000107：現在の品質状態](Definitions/IA-000107/ia_definition.md)
- [IA-000108：品質の評価](Definitions/IA-000108/ia_definition.md)
- [IA-000109：根拠の有効性](Definitions/IA-000109/ia_definition.md)
- [IA-000110：検証義務ごとの進み具合](Definitions/IA-000110/ia_definition.md)
- [IA-000111：品質指標の算出根拠](Definitions/IA-000111/ia_definition.md)
- [IA-000112：検証で確認した範囲](Definitions/IA-000112/ia_definition.md)

<a id="group-161"></a>

### 計画・手順・報告

企画担当が構想を示し、プロジェクトの運営者が[計画](Definitions/IA-000115/ia_definition.md)と進捗を管理する。
ロードマップと計画を扱う手段は限定しない。
- [IA-000113：ロードマップ](Definitions/IA-000113/ia_definition.md)
- [IA-000114：ロードマップ上の目標](Definitions/IA-000114/ia_definition.md)
- [IA-000115：計画](Definitions/IA-000115/ia_definition.md)
- [IA-000116：計画の構成](Definitions/IA-000116/ia_definition.md)
- [IA-000117：目標達成の見通し](Definitions/IA-000117/ia_definition.md)
- [IA-000118：計画上の作業項目](Definitions/IA-000118/ia_definition.md)
- [IA-000119：プロジェクトの現在地](Definitions/IA-000119/ia_definition.md)
- [IA-000120：案件の現況](Definitions/IA-000120/ia_definition.md)
- [IA-000121：次の判断材料](Definitions/IA-000121/ia_definition.md)
- [IA-000122：案件間の比較](Definitions/IA-000122/ia_definition.md)
- [IA-000123：比較対象の案件](Definitions/IA-000123/ia_definition.md)
- [IA-000124：作業手順](Definitions/IA-000124/ia_definition.md)
- [IA-000125：手順の一段階](Definitions/IA-000125/ia_definition.md)
- [IA-000126：再利用する手法](Definitions/IA-000126/ia_definition.md)
- [IA-000127：完了報告](Definitions/IA-000127/ia_definition.md)
- [IA-000128：依頼した範囲と実際の結果の照合](Definitions/IA-000128/ia_definition.md)
- [IA-000129：完了時に残った課題](Definitions/IA-000129/ia_definition.md)
- [IA-000130：完了条件ごとの達成状況](Definitions/IA-000130/ia_definition.md)

<a id="group-166"></a>

### 変更記録と影響分析

変更担当が対象の責任者と影響先を確かめ、判断者が採否を決める。
変更記録は直接読めるほか、判断の根拠と残件をAIに引き継げる。
- [IA-000131：変更](Definitions/IA-000131/ia_definition.md)
- [IA-000132：変更経路の選択と実績](Definitions/IA-000132/ia_definition.md)
- [IA-000133：変更対象](Definitions/IA-000133/ia_definition.md)
- [IA-000134：変更の反映先](Definitions/IA-000134/ia_definition.md)
- [IA-000135：影響分析](Definitions/IA-000135/ia_definition.md)
- [IA-000136：依存先と利用側への影響](Definitions/IA-000136/ia_definition.md)
- [IA-000137：変更対象ごとの調査](Definitions/IA-000137/ia_definition.md)

<a id="group-196"></a>

### 発信と利用条件

発信内容の作成者が根拠と制約を示し、公開の判断者が媒体ごとの公開範囲を決める。
発信手段は限定しない。
- [IA-000138：発信内容](Definitions/IA-000138/ia_definition.md)
- [IA-000139：発信前の探索判断](Definitions/IA-000139/ia_definition.md)
- [IA-000140：発信する主張とその根拠](Definitions/IA-000140/ia_definition.md)
- [IA-000141：行動を促す場合の案内](Definitions/IA-000141/ia_definition.md)
- [IA-000142：媒体ごとの公開](Definitions/IA-000142/ia_definition.md)
- [IA-000143：媒体ごとの主張と掲載内容の対応](Definitions/IA-000143/ia_definition.md)
- [IA-000144：利用条件の案内](Definitions/IA-000144/ia_definition.md)

<a id="規則の全体像"></a>

## 規則モデル

具体的な条件や判断の内容は[各規則](../00_Overview.md#3-crdd標準文書の構成)に示す。

```text
規則モデル
├─ 基本原則
│   ├─ IA-010001：基本理念
│   │   ├─ IA-010002：人間とAIの関係
│   │   ├─ IA-010003：決定権限
│   │   └─ IA-010004：信頼と検証
│   ├─ IA-010005：行動原則
│   │   ├─ IA-010006：委任の基準
│   │   ├─ IA-010007：再委任の基準
│   │   ├─ IA-010008：作業継続の基準
│   │   ├─ IA-010009：自己点検と報告の基準
│   │   ├─ IA-010010：中断後の確認基準
│   │   ├─ IA-010011：引き継ぎの基準
│   │   ├─ IA-010012：提案前の調査範囲
│   │   ├─ IA-010013：代替案の比較基準
│   │   ├─ IA-010014：提案の再検討基準
│   │   └─ IA-010015：自律性の変更基準
│   └─ IA-010016：規則の運用原則
│       ├─ IA-010017：規範の効力
│       ├─ IA-010018：例外を認める基準
│       ├─ IA-010019：適用の判定基準
│       └─ IA-010020：規則の併用と競合
├─ コンテキスト管理
│   ├─ IA-010021：成果物の構成と記述
│   │   ├─ IA-010022：用語と出所の記載基準
│   │   ├─ IA-010023：判断の管理場所
│   │   ├─ IA-010024：成果物の構成基準
│   │   ├─ IA-010025：記述の評価基準
│   │   └─ IA-010026：ひな型の整合基準
│   ├─ IA-010027：成果物の識別と履歴
│   │   ├─ IA-010028：識別体系の基準
│   │   ├─ IA-010029：識別体系の変更基準
│   │   ├─ IA-010030：採否の管理基準
│   │   └─ IA-010031：改定中の参照基準
│   ├─ IA-010032：判断の継承
│   │   ├─ IA-010033：規則と個別判断の区別
│   │   ├─ IA-010034：判断の記録基準
│   │   ├─ IA-010035：判断の再利用条件
│   │   └─ IA-010036：判断の参照先
│   └─ IA-010037：依存関係の管理
│       ├─ IA-010038：個別に管理する依存関係の選び方
│       ├─ IA-010039：依存先の版の選択
│       ├─ IA-010040：依存先の更新基準
│       └─ IA-010041：適用状況の追跡基準
├─ 情報管理ポリシー
│   ├─ IA-010042：情報の取得と利用
│   │   ├─ IA-010043：取得範囲の選定基準
│   │   ├─ IA-010044：情報源の評価基準
│   │   ├─ IA-010045：同意の要否
│   │   └─ IA-010046：本人の選択の保障
│   ├─ IA-010047：情報の保護
│   │   ├─ IA-010048：保護区分ごとの条件
│   │   ├─ IA-010049：アクセスの判定基準
│   │   ├─ IA-010050：保持と削除の基準
│   │   └─ IA-010051：事故への対応基準
│   └─ IA-010052：外部への送信
│       ├─ IA-010053：送信範囲の選定基準
│       ├─ IA-010054：送信許可の判定
│       └─ IA-010055：送信許可の再確認
├─ AI協働
│   ├─ IA-010056：エージェント（Agent）による分担
│   │   ├─ IA-010057：分担に必要な能力
│   │   ├─ IA-010058：担当の選定基準
│   │   ├─ IA-010059：分担の設計基準
│   │   ├─ IA-010060：並行作業の調整基準
│   │   ├─ IA-010061：成果の統合基準
│   │   ├─ IA-010062：費用と利用枠の比較
│   │   └─ IA-010063：支出の許可基準
│   └─ IA-010064：スキル（Skill）の再利用
│       ├─ IA-010065：専門知識の再利用基準
│       ├─ IA-010066：手法の適用範囲
│       ├─ IA-010067：手法の入出力
│       ├─ IA-010068：手法の中断と再開
│       ├─ IA-010069：手法の選択基準
│       └─ IA-010070：手法の評価基準
├─ レビュー・監査
│   ├─ IA-010071：レビュー・監査の共通原則
│   │   ├─ IA-010072：レビューや監査の選び方
│   │   ├─ IA-010073：自己点検の基準
│   │   ├─ IA-010074：確認者の適格性
│   │   ├─ IA-010075：作業中の独立確認
│   │   ├─ IA-010076：対象と版の固定基準
│   │   └─ IA-010077：監査の例外と停止
│   ├─ IA-010078：工程レビュー
│   │   ├─ IA-010079：工程レビューの対象
│   │   ├─ IA-010080：工程ごとの目的を満たしたかの確認
│   │   ├─ IA-010081：網羅性の評価
│   │   └─ IA-010082：引き渡しの照合
│   ├─ IA-010083：文書監査
│   │   ├─ IA-010084：構造の監査基準
│   │   ├─ IA-010085：用語の監査基準
│   │   ├─ IA-010086：参照先と変更の反映を調べる基準
│   │   ├─ IA-010087：責務の監査基準
│   │   └─ IA-010088：確認できなかった範囲の扱い
│   ├─ IA-010089：準拠監査
│   │   ├─ IA-010090：準拠の必須条件
│   │   ├─ IA-010091：準拠の評価基準
│   │   └─ IA-010092：準拠表明の基準
│   ├─ IA-010093：不足・影響監査
│   │   ├─ IA-010094：不足の探索基準
│   │   ├─ IA-010095：影響の調査基準
│   │   ├─ IA-010096：変更が利用先に伝わったかの確認基準
│   │   └─ IA-010097：影響先ごとの対応の確認
│   └─ IA-010098：指摘管理
│       ├─ IA-010099：指摘の分析基準
│       ├─ IA-010100：是正方針の統合
│       └─ IA-010101：是正後の再確認
├─ 開発プロセス
│   ├─ IA-010102：工程共通の開始条件と成果の定義
│   │   ├─ IA-010103：工程の入力基準
│   │   ├─ IA-010104：分析と選択の記録基準
│   │   ├─ IA-010105：工程別の成果物要件
│   │   ├─ IA-010106：工程別の評価基準
│   │   └─ IA-010107：工程成果の採否
│   ├─ IA-010108：工程共通の移行判断
│   │   ├─ IA-010109：工程間の引き継ぎ基準
│   │   ├─ IA-010110：通常の移行基準
│   │   ├─ IA-010111：移行の決定基準
│   │   ├─ IA-010112：部分移行の基準
│   │   └─ IA-010113：移行時の例外
│   ├─ IA-010114：課題探索・要求形成（Discovery）
│   │   ├─ IA-010115：課題の絞り込み
│   │   ├─ IA-010116：調査の適用限界
│   │   ├─ IA-010117：要求範囲の決定基準
│   │   └─ IA-010118：要求の分割基準
│   ├─ IA-010119：利用体験（UX）
│   │   ├─ IA-010120：利用者像と場面の抽出基準
│   │   ├─ IA-010121：体験の選択基準
│   │   ├─ IA-010122：利用の流れの確認範囲
│   │   ├─ IA-010123：利用者とサービスの分担基準
│   │   ├─ IA-010124：体験品質の判断基準
│   │   └─ IA-010125：体験条件の引き渡し基準
│   ├─ IA-010126：情報設計（IA）
│   │   ├─ IA-010127：情報の構造化基準
│   │   ├─ IA-010128：情報の可視性の判断基準
│   │   ├─ IA-010129：設定の継承基準
│   │   ├─ IA-010130：情報の探索基準
│   │   └─ IA-010131：情報設計の引き渡し基準
│   ├─ IA-010132：操作と表現（UI）
│   │   ├─ IA-010133：表示の判別基準
│   │   ├─ IA-010134：操作の設計基準
│   │   ├─ IA-010135：見本との比較基準
│   │   ├─ IA-010136：視覚表現の選択基準
│   │   └─ IA-010137：表現の共通化基準
│   ├─ IA-010138：振る舞い仕様（SPEC）
│   │   ├─ IA-010139：操作の受付基準
│   │   ├─ IA-010140：状態変化の記述基準
│   │   ├─ IA-010141：回復仕様の決定基準
│   │   ├─ IA-010142：設定の適用基準
│   │   └─ IA-010143：受入条件の策定基準
│   ├─ IA-010144：UIとSPECの対応
│   │   ├─ IA-010145：並行分析の前提
│   │   ├─ IA-010146：操作と振る舞いの照合基準
│   │   ├─ IA-010147：直接操作のない振る舞いの照合基準
│   │   └─ IA-010148：操作と振る舞いが合わない場合の対応基準
│   ├─ IA-010149：アーキテクチャ
│   │   ├─ IA-010150：構成の選定基準
│   │   ├─ IA-010151：状態管理と依存の基準
│   │   ├─ IA-010152：境界間の保証基準
│   │   ├─ IA-010153：障害時の設計基準
│   │   ├─ IA-010154：移行時の保証基準
│   │   └─ IA-010155：実装規約の策定基準
│   ├─ IA-010156：実装
│   │   ├─ IA-010157：開発者試験の範囲
│   │   ├─ IA-010158：実行の再現基準
│   │   ├─ IA-010159：実装規約の適用基準
│   │   └─ IA-010160：移行試験の基準
│   ├─ IA-010161：検証
│   │   ├─ IA-010162：検証実施の前提
│   │   ├─ IA-010163：検証結果の判定基準
│   │   ├─ IA-010164：再検証の選定基準
│   │   └─ IA-010165：検証後の提言基準
│   ├─ IA-010166：品質保証の戦略と分析
│   │   ├─ IA-010167：検証の重点化基準
│   │   ├─ IA-010168：検証義務の設定基準
│   │   └─ IA-010169：検証条件の変更基準
│   ├─ IA-010170：品質保証の検証設計
│   │   ├─ IA-010171：検証手段の設計基準
│   │   ├─ IA-010172：検証判定の設計基準
│   │   ├─ IA-010173：専門再確認の適用基準
│   │   └─ IA-010174：検証設計の確定基準
│   └─ IA-010175：品質保証の結果と現在の品質状態
│       ├─ IA-010176：検証記録の対応基準
│       ├─ IA-010177：品質状態の集計基準
│       └─ IA-010178：検証根拠の有効性基準
├─ プロジェクト管理
│   ├─ IA-010179：ロードマップ管理
│   │   ├─ IA-010180：ロードマップの構成基準
│   │   └─ IA-010181：優先順位の設定基準
│   ├─ IA-010182：未完了事項の追跡
│   │   ├─ IA-010183：未完了事項の登録基準
│   │   ├─ IA-010184：採否と進行の区別
│   │   ├─ IA-010185：対応の引き継ぎ基準
│   │   └─ IA-010186：未完了事項の終了基準
│   ├─ IA-010187：計画管理
│   │   ├─ IA-010188：計画範囲の選定基準
│   │   ├─ IA-010189：節目の設定基準
│   │   ├─ IA-010190：期限設定の基準
│   │   └─ IA-010191：提供を約束したとみなす条件
│   ├─ IA-010192：作業手順の管理
│   │   ├─ IA-010193：手順化の基準
│   │   ├─ IA-010194：手順の組み立て基準
│   │   ├─ IA-010195：手順の結果別の処置
│   │   ├─ IA-010196：手順を止める条件と再開方法
│   │   ├─ IA-010197：手順の改廃基準
│   │   └─ IA-010198：手順の版の識別基準
│   ├─ IA-010199：進捗とリスクの管理
│   │   ├─ IA-010200：進捗指標の算出基準
│   │   ├─ IA-010201：作業の停滞を見分ける基準
│   │   ├─ IA-010202：日程見通しの評価基準
│   │   ├─ IA-010203：計画の見直し基準
│   │   └─ IA-010204：進捗指標の利用限界
│   ├─ IA-010205：変更管理
│   │   ├─ IA-010206：変更の追跡基準
│   │   ├─ IA-010207：変更目的の特定基準
│   │   ├─ IA-010208：不具合の識別基準
│   │   ├─ IA-010209：変更単位の選定基準
│   │   ├─ IA-010210：変更経路の選定基準
│   │   ├─ IA-010211：変更経緯の追跡基準
│   │   ├─ IA-010212：変更の各段階を終える基準
│   │   ├─ IA-010213：変更範囲の再評価基準
│   │   ├─ IA-010214：変更目的の再検討基準
│   │   ├─ IA-010215：変更実績の照合基準
│   │   ├─ IA-010216：反映完了の確認基準
│   │   ├─ IA-010217：変更終了の判定基準
│   │   └─ IA-010218：変更の再開基準
│   └─ IA-010219：リリース管理
│       ├─ IA-010220：提供対象の識別基準
│       ├─ IA-010221：提供準備の判定基準
│       ├─ IA-010222：提供の決定基準
│       ├─ IA-010223：提供後の確認基準
│       └─ IA-010224：提供停止の判定基準
├─ 外部コミュニケーション
│   ├─ IA-010225：発信の目的と内容
│   │   ├─ IA-010226：発信目的の分析基準
│   │   ├─ IA-010227：市場・採用探索の適用基準
│   │   ├─ IA-010228：主張の裏付け基準
│   │   └─ IA-010229：発信表現の選定基準
│   ├─ IA-010230：公開と訂正
│   │   ├─ IA-010231：公開範囲の確認基準
│   │   ├─ IA-010232：発信に応じて提供できる範囲の確認基準
│   │   ├─ IA-010233：公開の決定基準
│   │   └─ IA-010234：公開内容の訂正基準
│   └─ IA-010235：発信の効果測定と次の検討への活用
│       ├─ IA-010236：測定の設計基準
│       ├─ IA-010237：反応の評価基準
│       └─ IA-010238：発信で分かったことを次の検討に渡す基準
├─ 導入・運用
│   ├─ IA-010239：標準の導入
│   │   ├─ IA-010240：導入範囲の設定基準
│   │   ├─ IA-010241：初期構築の評価基準
│   │   ├─ IA-010242：導入時の役割設定
│   │   ├─ IA-010243：標準と補足の識別基準
│   │   └─ IA-010244：導入開始の判定基準
│   └─ IA-010245：適用中の標準の管理と切替
│       ├─ IA-010246：適用版の識別基準
│       ├─ IA-010247：移行範囲の選定基準
│       ├─ IA-010248：切替手順の成立基準
│       ├─ IA-010249：移行の独立確認基準
│       └─ IA-010250：適用版の切替判断
└─ 標準の保守
    ├─ IA-010251：標準化の判断
    │   ├─ IA-010252：標準化の適否
    │   ├─ IA-010253：標準化候補の審査基準
    │   └─ IA-010254：外部報告の受付基準
    └─ IA-010255：標準の改定と発行
        ├─ IA-010256：標準改定の影響確認基準
        ├─ IA-010257：標準の改定に必要な承認の選び方
        ├─ IA-010258：標準発行の判断基準
        └─ IA-010259：発行後の訂正基準
```

<a id="area-48"></a>

<a id="group-48"></a>

### 基本原則

関連する情報：[委任範囲](Definitions/IA-020001/ia_definition.md)、[判断事項](Definitions/IA-020004/ia_definition.md)、[判断（Decision）](Definitions/IA-020008/ia_definition.md)
- [IA-010001：基本理念](Definitions/IA-010001/ia_definition.md)
- [IA-010002：人間とAIの関係](Definitions/IA-010002/ia_definition.md)
- [IA-010003：決定権限](Definitions/IA-010003/ia_definition.md)
- [IA-010004：信頼と検証](Definitions/IA-010004/ia_definition.md)
- [IA-010005：行動原則](Definitions/IA-010005/ia_definition.md)
- [IA-010006：委任の基準](Definitions/IA-010006/ia_definition.md)
- [IA-010007：再委任の基準](Definitions/IA-010007/ia_definition.md)
- [IA-010008：作業継続の基準](Definitions/IA-010008/ia_definition.md)
- [IA-010009：自己点検と報告の基準](Definitions/IA-010009/ia_definition.md)
- [IA-010010：中断後の確認基準](Definitions/IA-010010/ia_definition.md)
- [IA-010011：引き継ぎの基準](Definitions/IA-010011/ia_definition.md)
- [IA-010012：提案前の調査範囲](Definitions/IA-010012/ia_definition.md)
- [IA-010013：代替案の比較基準](Definitions/IA-010013/ia_definition.md)
- [IA-010014：提案の再検討基準](Definitions/IA-010014/ia_definition.md)
- [IA-010015：自律性の変更基準](Definitions/IA-010015/ia_definition.md)
- [IA-010016：規則の運用原則](Definitions/IA-010016/ia_definition.md)
- [IA-010017：規範の効力](Definitions/IA-010017/ia_definition.md)
- [IA-010018：例外を認める基準](Definitions/IA-010018/ia_definition.md)
- [IA-010019：適用の判定基準](Definitions/IA-010019/ia_definition.md)
- [IA-010020：規則の併用と競合](Definitions/IA-010020/ia_definition.md)

<a id="area-60"></a>

<a id="group-60"></a>

### コンテキスト管理

関連する情報：[成果物と識別](#group-108)、[用語](Definitions/IA-000010/ia_definition.md)、[プロジェクトの現在地](Definitions/IA-000119/ia_definition.md)、[案内と参照先](Definitions/IA-000011/ia_definition.md)、[依存先](Definitions/IA-020143/ia_definition.md)、[共有分析](Definitions/IA-020038/ia_definition.md)
- [IA-010021：成果物の構成と記述](Definitions/IA-010021/ia_definition.md)
- [IA-010022：用語と出所の記載基準](Definitions/IA-010022/ia_definition.md)
- [IA-010023：判断の管理場所](Definitions/IA-010023/ia_definition.md)
- [IA-010024：成果物の構成基準](Definitions/IA-010024/ia_definition.md)
- [IA-010025：記述の評価基準](Definitions/IA-010025/ia_definition.md)
- [IA-010026：ひな型の整合基準](Definitions/IA-010026/ia_definition.md)
- [IA-010027：成果物の識別と履歴](Definitions/IA-010027/ia_definition.md)
- [IA-010028：識別体系の基準](Definitions/IA-010028/ia_definition.md)
- [IA-010029：識別体系の変更基準](Definitions/IA-010029/ia_definition.md)
- [IA-010030：採否の管理基準](Definitions/IA-010030/ia_definition.md)
- [IA-010031：改定中の参照基準](Definitions/IA-010031/ia_definition.md)
- [IA-010032：判断の継承](Definitions/IA-010032/ia_definition.md)
- [IA-010033：規則と個別判断の区別](Definitions/IA-010033/ia_definition.md)
- [IA-010034：判断の記録基準](Definitions/IA-010034/ia_definition.md)
- [IA-010035：判断の再利用条件](Definitions/IA-010035/ia_definition.md)
- [IA-010036：判断の参照先](Definitions/IA-010036/ia_definition.md)
- [IA-010037：依存関係の管理](Definitions/IA-010037/ia_definition.md)
- [IA-010038：個別に管理する依存関係の選び方](Definitions/IA-010038/ia_definition.md)
- [IA-010039：依存先の版の選択](Definitions/IA-010039/ia_definition.md)
- [IA-010040：依存先の更新基準](Definitions/IA-010040/ia_definition.md)
- [IA-010041：適用状況の追跡基準](Definitions/IA-010041/ia_definition.md)

<a id="area-64"></a>

<a id="group-64"></a>

### 情報管理ポリシー

関連する情報：[同意・許可・情報の受け渡し](#group-118)
- [IA-010042：情報の取得と利用](Definitions/IA-010042/ia_definition.md)
- [IA-010043：取得範囲の選定基準](Definitions/IA-010043/ia_definition.md)
- [IA-010044：情報源の評価基準](Definitions/IA-010044/ia_definition.md)
- [IA-010045：同意の要否](Definitions/IA-010045/ia_definition.md)
- [IA-010046：本人の選択の保障](Definitions/IA-010046/ia_definition.md)
- [IA-010047：情報の保護](Definitions/IA-010047/ia_definition.md)
- [IA-010048：保護区分ごとの条件](Definitions/IA-010048/ia_definition.md)
- [IA-010049：アクセスの判定基準](Definitions/IA-010049/ia_definition.md)
- [IA-010050：保持と削除の基準](Definitions/IA-010050/ia_definition.md)
- [IA-010051：事故への対応基準](Definitions/IA-010051/ia_definition.md)
- [IA-010052：外部への送信](Definitions/IA-010052/ia_definition.md)
- [IA-010053：送信範囲の選定基準](Definitions/IA-010053/ia_definition.md)
- [IA-010054：送信許可の判定](Definitions/IA-010054/ia_definition.md)
- [IA-010055：送信許可の再確認](Definitions/IA-010055/ia_definition.md)

<a id="area-55"></a>

<a id="group-55"></a>

### AI協働

関連する情報：[分担](Definitions/IA-020013/ia_definition.md)、[再利用する手法](Definitions/IA-000126/ia_definition.md)
- [IA-010056：エージェント（Agent）による分担](Definitions/IA-010056/ia_definition.md)
- [IA-010057：分担に必要な能力](Definitions/IA-010057/ia_definition.md)
- [IA-010058：担当の選定基準](Definitions/IA-010058/ia_definition.md)
- [IA-010059：分担の設計基準](Definitions/IA-010059/ia_definition.md)
- [IA-010060：並行作業の調整基準](Definitions/IA-010060/ia_definition.md)
- [IA-010061：成果の統合基準](Definitions/IA-010061/ia_definition.md)
- [IA-010062：費用と利用枠の比較](Definitions/IA-010062/ia_definition.md)
- [IA-010063：支出の許可基準](Definitions/IA-010063/ia_definition.md)
- [IA-010064：スキル（Skill）の再利用](Definitions/IA-010064/ia_definition.md)
- [IA-010065：専門知識の再利用基準](Definitions/IA-010065/ia_definition.md)
- [IA-010066：手法の適用範囲](Definitions/IA-010066/ia_definition.md)
- [IA-010067：手法の入出力](Definitions/IA-010067/ia_definition.md)
- [IA-010068：手法の中断と再開](Definitions/IA-010068/ia_definition.md)
- [IA-010069：手法の選択基準](Definitions/IA-010069/ia_definition.md)
- [IA-010070：手法の評価基準](Definitions/IA-010070/ia_definition.md)

<a id="area-51"></a>

<a id="group-51"></a>

### レビュー・監査

関連する情報：[レビューと品質保証](#group-123)、[指摘](Definitions/IA-020016/ia_definition.md)
- [IA-010071：レビュー・監査の共通原則](Definitions/IA-010071/ia_definition.md)
- [IA-010072：レビューや監査の選び方](Definitions/IA-010072/ia_definition.md)
- [IA-010073：自己点検の基準](Definitions/IA-010073/ia_definition.md)
- [IA-010074：確認者の適格性](Definitions/IA-010074/ia_definition.md)
- [IA-010075：作業中の独立確認](Definitions/IA-010075/ia_definition.md)
- [IA-010076：対象と版の固定基準](Definitions/IA-010076/ia_definition.md)
- [IA-010077：監査の例外と停止](Definitions/IA-010077/ia_definition.md)
- [IA-010078：工程レビュー](Definitions/IA-010078/ia_definition.md)
- [IA-010079：工程レビューの対象](Definitions/IA-010079/ia_definition.md)
- [IA-010080：工程ごとの目的を満たしたかの確認](Definitions/IA-010080/ia_definition.md)
- [IA-010081：網羅性の評価](Definitions/IA-010081/ia_definition.md)
- [IA-010082：引き渡しの照合](Definitions/IA-010082/ia_definition.md)
- [IA-010083：文書監査](Definitions/IA-010083/ia_definition.md)
- [IA-010084：構造の監査基準](Definitions/IA-010084/ia_definition.md)
- [IA-010085：用語の監査基準](Definitions/IA-010085/ia_definition.md)
- [IA-010086：参照先と変更の反映を調べる基準](Definitions/IA-010086/ia_definition.md)
- [IA-010087：責務の監査基準](Definitions/IA-010087/ia_definition.md)
- [IA-010088：確認できなかった範囲の扱い](Definitions/IA-010088/ia_definition.md)
- [IA-010089：準拠監査](Definitions/IA-010089/ia_definition.md)
- [IA-010090：準拠の必須条件](Definitions/IA-010090/ia_definition.md)
- [IA-010091：準拠の評価基準](Definitions/IA-010091/ia_definition.md)
- [IA-010092：準拠表明の基準](Definitions/IA-010092/ia_definition.md)
- [IA-010093：不足・影響監査](Definitions/IA-010093/ia_definition.md)
- [IA-010094：不足の探索基準](Definitions/IA-010094/ia_definition.md)
- [IA-010095：影響の調査基準](Definitions/IA-010095/ia_definition.md)
- [IA-010096：変更が利用先に伝わったかの確認基準](Definitions/IA-010096/ia_definition.md)
- [IA-010097：影響先ごとの対応の確認](Definitions/IA-010097/ia_definition.md)
- [IA-010098：指摘管理](Definitions/IA-010098/ia_definition.md)
- [IA-010099：指摘の分析基準](Definitions/IA-010099/ia_definition.md)
- [IA-010100：是正方針の統合](Definitions/IA-010100/ia_definition.md)
- [IA-010101：是正後の再確認](Definitions/IA-010101/ia_definition.md)

<a id="area-67"></a>

<a id="group-67"></a>

### 開発プロセス

関連する情報：[工程の成果物一覧](Definitions/IA-000012/ia_definition.md)、[工程の引き渡し](Definitions/IA-000014/ia_definition.md)
- [IA-010102：工程共通の開始条件と成果の定義](Definitions/IA-010102/ia_definition.md)
- [IA-010103：工程の入力基準](Definitions/IA-010103/ia_definition.md)
- [IA-010104：分析と選択の記録基準](Definitions/IA-010104/ia_definition.md)
- [IA-010105：工程別の成果物要件](Definitions/IA-010105/ia_definition.md)
- [IA-010106：工程別の評価基準](Definitions/IA-010106/ia_definition.md)
- [IA-010107：工程成果の採否](Definitions/IA-010107/ia_definition.md)
- [IA-010108：工程共通の移行判断](Definitions/IA-010108/ia_definition.md)
- [IA-010109：工程間の引き継ぎ基準](Definitions/IA-010109/ia_definition.md)
- [IA-010110：通常の移行基準](Definitions/IA-010110/ia_definition.md)
- [IA-010111：移行の決定基準](Definitions/IA-010111/ia_definition.md)
- [IA-010112：部分移行の基準](Definitions/IA-010112/ia_definition.md)
- [IA-010113：移行時の例外](Definitions/IA-010113/ia_definition.md)

<a id="area-30"></a>
- [IA-010114：課題探索・要求形成（Discovery）](Definitions/IA-010114/ia_definition.md)
- [IA-010115：課題の絞り込み](Definitions/IA-010115/ia_definition.md)
- [IA-010116：調査の適用限界](Definitions/IA-010116/ia_definition.md)
- [IA-010117：要求範囲の決定基準](Definitions/IA-010117/ia_definition.md)
- [IA-010118：要求の分割基準](Definitions/IA-010118/ia_definition.md)

<a id="area-31"></a>
- [IA-010119：利用体験（UX）](Definitions/IA-010119/ia_definition.md)
- [IA-010120：利用者像と場面の抽出基準](Definitions/IA-010120/ia_definition.md)
- [IA-010121：体験の選択基準](Definitions/IA-010121/ia_definition.md)
- [IA-010122：利用の流れの確認範囲](Definitions/IA-010122/ia_definition.md)
- [IA-010123：利用者とサービスの分担基準](Definitions/IA-010123/ia_definition.md)
- [IA-010124：体験品質の判断基準](Definitions/IA-010124/ia_definition.md)
- [IA-010125：体験条件の引き渡し基準](Definitions/IA-010125/ia_definition.md)

<a id="area-32"></a>
- [IA-010126：情報設計（IA）](Definitions/IA-010126/ia_definition.md)
- [IA-010127：情報の構造化基準](Definitions/IA-010127/ia_definition.md)
- [IA-010128：情報の可視性の判断基準](Definitions/IA-010128/ia_definition.md)
- [IA-010129：設定の継承基準](Definitions/IA-010129/ia_definition.md)
- [IA-010130：情報の探索基準](Definitions/IA-010130/ia_definition.md)
- [IA-010131：情報設計の引き渡し基準](Definitions/IA-010131/ia_definition.md)

<a id="area-33"></a>

- [IA-010132：操作と表現（UI）](Definitions/IA-010132/ia_definition.md)
- [IA-010133：表示の判別基準](Definitions/IA-010133/ia_definition.md)
- [IA-010134：操作の設計基準](Definitions/IA-010134/ia_definition.md)
- [IA-010135：見本との比較基準](Definitions/IA-010135/ia_definition.md)
- [IA-010136：視覚表現の選択基準](Definitions/IA-010136/ia_definition.md)
- [IA-010137：表現の共通化基準](Definitions/IA-010137/ia_definition.md)
- [IA-010138：振る舞い仕様（SPEC）](Definitions/IA-010138/ia_definition.md)
- [IA-010139：操作の受付基準](Definitions/IA-010139/ia_definition.md)
- [IA-010140：状態変化の記述基準](Definitions/IA-010140/ia_definition.md)
- [IA-010141：回復仕様の決定基準](Definitions/IA-010141/ia_definition.md)
- [IA-010142：設定の適用基準](Definitions/IA-010142/ia_definition.md)
- [IA-010143：受入条件の策定基準](Definitions/IA-010143/ia_definition.md)
- [IA-010144：UIとSPECの対応](Definitions/IA-010144/ia_definition.md)
- [IA-010145：並行分析の前提](Definitions/IA-010145/ia_definition.md)
- [IA-010146：操作と振る舞いの照合基準](Definitions/IA-010146/ia_definition.md)
- [IA-010147：直接操作のない振る舞いの照合基準](Definitions/IA-010147/ia_definition.md)
- [IA-010148：操作と振る舞いが合わない場合の対応基準](Definitions/IA-010148/ia_definition.md)
- [IA-010149：アーキテクチャ](Definitions/IA-010149/ia_definition.md)
- [IA-010150：構成の選定基準](Definitions/IA-010150/ia_definition.md)
- [IA-010151：状態管理と依存の基準](Definitions/IA-010151/ia_definition.md)
- [IA-010152：境界間の保証基準](Definitions/IA-010152/ia_definition.md)
- [IA-010153：障害時の設計基準](Definitions/IA-010153/ia_definition.md)
- [IA-010154：移行時の保証基準](Definitions/IA-010154/ia_definition.md)
- [IA-010155：実装規約の策定基準](Definitions/IA-010155/ia_definition.md)
- [IA-010156：実装](Definitions/IA-010156/ia_definition.md)
- [IA-010157：開発者試験の範囲](Definitions/IA-010157/ia_definition.md)
- [IA-010158：実行の再現基準](Definitions/IA-010158/ia_definition.md)
- [IA-010159：実装規約の適用基準](Definitions/IA-010159/ia_definition.md)
- [IA-010160：移行試験の基準](Definitions/IA-010160/ia_definition.md)
- [IA-010161：検証](Definitions/IA-010161/ia_definition.md)
- [IA-010162：検証実施の前提](Definitions/IA-010162/ia_definition.md)
- [IA-010163：検証結果の判定基準](Definitions/IA-010163/ia_definition.md)
- [IA-010164：再検証の選定基準](Definitions/IA-010164/ia_definition.md)
- [IA-010165：検証後の提言基準](Definitions/IA-010165/ia_definition.md)

<a id="area-70"></a>
- [IA-010166：品質保証の戦略と分析](Definitions/IA-010166/ia_definition.md)
- [IA-010167：検証の重点化基準](Definitions/IA-010167/ia_definition.md)
- [IA-010168：検証義務の設定基準](Definitions/IA-010168/ia_definition.md)
- [IA-010169：検証条件の変更基準](Definitions/IA-010169/ia_definition.md)
- [IA-010170：品質保証の検証設計](Definitions/IA-010170/ia_definition.md)
- [IA-010171：検証手段の設計基準](Definitions/IA-010171/ia_definition.md)
- [IA-010172：検証判定の設計基準](Definitions/IA-010172/ia_definition.md)
- [IA-010173：専門再確認の適用基準](Definitions/IA-010173/ia_definition.md)
- [IA-010174：検証設計の確定基準](Definitions/IA-010174/ia_definition.md)
- [IA-010175：品質保証の結果と現在の品質状態](Definitions/IA-010175/ia_definition.md)
- [IA-010176：検証記録の対応基準](Definitions/IA-010176/ia_definition.md)
- [IA-010177：品質状態の集計基準](Definitions/IA-010177/ia_definition.md)
- [IA-010178：検証根拠の有効性基準](Definitions/IA-010178/ia_definition.md)

<a id="area-73"></a>

<a id="group-73"></a>

### プロジェクト管理

関連する情報：[計画・手順・報告](#group-161)、[案件と進行](#group-159)
- [IA-010179：ロードマップ管理](Definitions/IA-010179/ia_definition.md)
- [IA-010180：ロードマップの構成基準](Definitions/IA-010180/ia_definition.md)
- [IA-010181：優先順位の設定基準](Definitions/IA-010181/ia_definition.md)
- [IA-010182：未完了事項の追跡](Definitions/IA-010182/ia_definition.md)
- [IA-010183：未完了事項の登録基準](Definitions/IA-010183/ia_definition.md)
- [IA-010184：採否と進行の区別](Definitions/IA-010184/ia_definition.md)
- [IA-010185：対応の引き継ぎ基準](Definitions/IA-010185/ia_definition.md)
- [IA-010186：未完了事項の終了基準](Definitions/IA-010186/ia_definition.md)
- [IA-010187：計画管理](Definitions/IA-010187/ia_definition.md)
- [IA-010188：計画範囲の選定基準](Definitions/IA-010188/ia_definition.md)
- [IA-010189：節目の設定基準](Definitions/IA-010189/ia_definition.md)
- [IA-010190：期限設定の基準](Definitions/IA-010190/ia_definition.md)
- [IA-010191：提供を約束したとみなす条件](Definitions/IA-010191/ia_definition.md)
- [IA-010192：作業手順の管理](Definitions/IA-010192/ia_definition.md)
- [IA-010193：手順化の基準](Definitions/IA-010193/ia_definition.md)
- [IA-010194：手順の組み立て基準](Definitions/IA-010194/ia_definition.md)
- [IA-010195：手順の結果別の処置](Definitions/IA-010195/ia_definition.md)
- [IA-010196：手順を止める条件と再開方法](Definitions/IA-010196/ia_definition.md)
- [IA-010197：手順の改廃基準](Definitions/IA-010197/ia_definition.md)
- [IA-010198：手順の版の識別基準](Definitions/IA-010198/ia_definition.md)
- [IA-010199：進捗とリスクの管理](Definitions/IA-010199/ia_definition.md)
- [IA-010200：進捗指標の算出基準](Definitions/IA-010200/ia_definition.md)
- [IA-010201：作業の停滞を見分ける基準](Definitions/IA-010201/ia_definition.md)
- [IA-010202：日程見通しの評価基準](Definitions/IA-010202/ia_definition.md)
- [IA-010203：計画の見直し基準](Definitions/IA-010203/ia_definition.md)
- [IA-010204：進捗指標の利用限界](Definitions/IA-010204/ia_definition.md)

<a id="area-43"></a>
- [IA-010205：変更管理](Definitions/IA-010205/ia_definition.md)
- [IA-010206：変更の追跡基準](Definitions/IA-010206/ia_definition.md)
- [IA-010207：変更目的の特定基準](Definitions/IA-010207/ia_definition.md)
- [IA-010208：不具合の識別基準](Definitions/IA-010208/ia_definition.md)
- [IA-010209：変更単位の選定基準](Definitions/IA-010209/ia_definition.md)
- [IA-010210：変更経路の選定基準](Definitions/IA-010210/ia_definition.md)
- [IA-010211：変更経緯の追跡基準](Definitions/IA-010211/ia_definition.md)
- [IA-010212：変更の各段階を終える基準](Definitions/IA-010212/ia_definition.md)
- [IA-010213：変更範囲の再評価基準](Definitions/IA-010213/ia_definition.md)
- [IA-010214：変更目的の再検討基準](Definitions/IA-010214/ia_definition.md)
- [IA-010215：変更実績の照合基準](Definitions/IA-010215/ia_definition.md)
- [IA-010216：反映完了の確認基準](Definitions/IA-010216/ia_definition.md)
- [IA-010217：変更終了の判定基準](Definitions/IA-010217/ia_definition.md)
- [IA-010218：変更の再開基準](Definitions/IA-010218/ia_definition.md)
- [IA-010219：リリース管理](Definitions/IA-010219/ia_definition.md)
- [IA-010220：提供対象の識別基準](Definitions/IA-010220/ia_definition.md)
- [IA-010221：提供準備の判定基準](Definitions/IA-010221/ia_definition.md)
- [IA-010222：提供の決定基準](Definitions/IA-010222/ia_definition.md)
- [IA-010223：提供後の確認基準](Definitions/IA-010223/ia_definition.md)
- [IA-010224：提供停止の判定基準](Definitions/IA-010224/ia_definition.md)

<a id="area-75"></a>

<a id="group-75"></a>

### 外部コミュニケーション

関連する情報：[発信内容](Definitions/IA-000138/ia_definition.md)、[外部の反応と報告](#group-197)
- [IA-010225：発信の目的と内容](Definitions/IA-010225/ia_definition.md)
- [IA-010226：発信目的の分析基準](Definitions/IA-010226/ia_definition.md)
- [IA-010227：市場・採用探索の適用基準](Definitions/IA-010227/ia_definition.md)
- [IA-010228：主張の裏付け基準](Definitions/IA-010228/ia_definition.md)
- [IA-010229：発信表現の選定基準](Definitions/IA-010229/ia_definition.md)
- [IA-010230：公開と訂正](Definitions/IA-010230/ia_definition.md)
- [IA-010231：公開範囲の確認基準](Definitions/IA-010231/ia_definition.md)
- [IA-010232：発信に応じて提供できる範囲の確認基準](Definitions/IA-010232/ia_definition.md)
- [IA-010233：公開の決定基準](Definitions/IA-010233/ia_definition.md)
- [IA-010234：公開内容の訂正基準](Definitions/IA-010234/ia_definition.md)
- [IA-010235：発信の効果測定と次の検討への活用](Definitions/IA-010235/ia_definition.md)
- [IA-010236：測定の設計基準](Definitions/IA-010236/ia_definition.md)
- [IA-010237：反応の評価基準](Definitions/IA-010237/ia_definition.md)
- [IA-010238：発信で分かったことを次の検討に渡す基準](Definitions/IA-010238/ia_definition.md)

<a id="area-78"></a>

<a id="group-78"></a>

### 導入・運用

関連する情報：[標準の適用](Definitions/IA-020146/ia_definition.md)、[利用条件の案内](Definitions/IA-000144/ia_definition.md)
- [IA-010239：標準の導入](Definitions/IA-010239/ia_definition.md)
- [IA-010240：導入範囲の設定基準](Definitions/IA-010240/ia_definition.md)
- [IA-010241：初期構築の評価基準](Definitions/IA-010241/ia_definition.md)
- [IA-010242：導入時の役割設定](Definitions/IA-010242/ia_definition.md)
- [IA-010243：標準と補足の識別基準](Definitions/IA-010243/ia_definition.md)
- [IA-010244：導入開始の判定基準](Definitions/IA-010244/ia_definition.md)
- [IA-010245：適用中の標準の管理と切替](Definitions/IA-010245/ia_definition.md)
- [IA-010246：適用版の識別基準](Definitions/IA-010246/ia_definition.md)
- [IA-010247：移行範囲の選定基準](Definitions/IA-010247/ia_definition.md)
- [IA-010248：切替手順の成立基準](Definitions/IA-010248/ia_definition.md)
- [IA-010249：移行の独立確認基準](Definitions/IA-010249/ia_definition.md)
- [IA-010250：適用版の切替判断](Definitions/IA-010250/ia_definition.md)

<a id="area-80"></a>

<a id="group-80"></a>

### 標準の保守

関連する情報：[標準の改定](Definitions/IA-020149/ia_definition.md)
- [IA-010251：標準化の判断](Definitions/IA-010251/ia_definition.md)
- [IA-010252：標準化の適否](Definitions/IA-010252/ia_definition.md)
- [IA-010253：標準化候補の審査基準](Definitions/IA-010253/ia_definition.md)
- [IA-010254：外部報告の受付基準](Definitions/IA-010254/ia_definition.md)
- [IA-010255：標準の改定と発行](Definitions/IA-010255/ia_definition.md)
- [IA-010256：標準改定の影響確認基準](Definitions/IA-010256/ia_definition.md)
- [IA-010257：標準の改定に必要な承認の選び方](Definitions/IA-010257/ia_definition.md)
- [IA-010258：標準発行の判断基準](Definitions/IA-010258/ia_definition.md)
- [IA-010259：発行後の訂正基準](Definitions/IA-010259/ia_definition.md)

<a id="ツールの情報モデル"></a>

<a id="業務・実行情報モデル"></a>

## 業務・実行情報モデル

```text
業務・実行情報モデル
├─ 委任・判断・分担
│   ├─ IA-020001：委任範囲
│   │   ├─ IA-020002：仕事ごとの委任
│   │   └─ IA-020003：委任の限界
│   ├─ IA-020004：判断事項
│   │   ├─ IA-020005：判断の前提
│   │   ├─ IA-020006：判断の選択肢
│   │   └─ IA-020007：回答を待つ範囲
│   ├─ IA-020008：判断（Decision）
│   │   ├─ IA-020009：判断の根拠と適用範囲
│   │   │   └─ IA-020010：選択肢ごとの判断
│   │   └─ IA-020011：判断の有効性と反映
│   │       └─ IA-020012：判断の反映先
│   ├─ IA-020013：分担
│   │   ├─ IA-020014：担当の割り当て
│   │   └─ IA-020015：分担した成果の受け渡し
│   └─ IA-020016：指摘
│       ├─ IA-020017：指摘の根拠
│       │   └─ IA-020019：指摘の影響箇所
│       └─ IA-020018：箇所ごとの是正
├─ 同意・許可・情報の受け渡し
│   ├─ IA-020020：本人の同意
│   │   ├─ IA-020021：同意を求める条件
│   │   └─ IA-020022：意思表示
│   ├─ IA-020023：本人からの訂正・削除依頼
│   │   ├─ IA-020024：訂正・削除を求めた箇所
│   │   │   └─ IA-020036：記録の出所
│   │   ├─ IA-020083：依頼の受付
│   │   └─ IA-020081：依頼の照会
│   ├─ IA-020025：操作の許可
│   │   ├─ IA-020026：操作を認める範囲
│   │   └─ IA-020027：操作の許可根拠
│   └─ IA-020028：情報の受け渡し
│       ├─ IA-020029：送受信の判断
│       └─ IA-020030：受け渡した範囲
│           └─ IA-020031：取得した情報の評価
├─ 案件と進行
│   ├─ IA-020032：プロジェクト
│   │   ├─ IA-020033：案件の基本情報
│   │   └─ IA-020034：案件の参照先
│   ├─ IA-020035：情報源
│   │   ├─ IA-020036：記録の出所（共用）
│   │   └─ IA-020037：参照の限界
│   ├─ IA-020038：共有分析
│   │   ├─ IA-020039：共有する解釈
│   │   └─ IA-020040：解釈の訂正と移管
│   ├─ IA-020041：期限
│   │   ├─ IA-020042：期限の設定履歴
│   │   └─ IA-020043：日程の評価
│   └─ IA-020044：未完了事項
│       ├─ IA-020045：未完了事項の由来
│       └─ IA-020046：未完了事項への対応
├─ リポジトリと変更の共有
│   ├─ IA-020047：リポジトリ
│   │   └─ IA-020048：履歴の比較
│   ├─ IA-020049：作業領域
│   │   ├─ IA-020050：作業の基点
│   │   └─ IA-020051：切り替え前の仕事と再開に必要な情報
│   ├─ IA-020052：差分
│   │   ├─ IA-020053：変更部分
│   │   ├─ IA-020054：変更部分の反映
│   │   └─ IA-020055：差分の破棄判断
│   └─ IA-020056：共有先への送信
│       ├─ IA-020057：送信する履歴
│       └─ IA-020058：送信結果の照合
├─ 会議と論点
│   ├─ IA-020059：会議記録
│   │   ├─ IA-020060：会議で扱った内容
│   │   │   └─ IA-020063：議題ごとの記録
│   │   ├─ IA-020061：会議の終了確認
│   │   └─ IA-020062：記録の訂正と削除
│   ├─ IA-020064：会議で挙がった検討候補
│   │   ├─ IA-020065：候補の出所
│   │   └─ IA-020066：候補の振り分け
│   ├─ IA-020067：論点
│   │   ├─ IA-020068：論点の経緯
│   │   ├─ IA-020069：論点の検討状況
│   │   └─ IA-020062：記録の訂正と削除（共用）
│   └─ IA-020070：宿題
│       ├─ IA-020071：宿題の約束
│       ├─ IA-020072：宿題の進捗
│       │   └─ IA-020073：進捗報告に対する依頼者の確認
│       └─ IA-020062：記録の訂正と削除（共用）
├─ 目標と作業
│   ├─ IA-020074：目標（Objective）
│   │   ├─ IA-020075：達成したいこと
│   │   └─ IA-020076：目標の達成評価
│   ├─ IA-020077：節目
│   │   ├─ IA-020078：到達点の条件
│   │   └─ IA-020079：節目の受入
│   ├─ IA-020080：作業の依頼（Request）
│   │   ├─ IA-020082：依頼の内容
│   │   ├─ IA-020083：依頼の受付（共用）
│   │   └─ IA-020081：依頼の照会（共用）
│   ├─ IA-020084：作業（Task）
│   │   ├─ IA-020085：作業の目的と条件
│   │   └─ IA-020086：作業の進行
│   ├─ IA-020087：試行（Attempt）
│   │   ├─ IA-020088：試行の実施
│   │   │   └─ IA-020118：AIの構成
│   │   │       └─ IA-020119：推論設定
│   │   └─ IA-020089：試行の経過
│   ├─ IA-020090：取消しの依頼
│   │   ├─ IA-020091：取り消したい範囲
│   │   └─ IA-020092：取消しの結果の確認
│   └─ IA-020093：仕事全体の実行結果（Result）
│       ├─ IA-020094：操作ごとの実行状況と影響
│       └─ IA-020095：必要な結果がそろったかの確認
│           ├─ IA-020096：受け取る結果の照合条件
│           └─ IA-020097：依頼者側に届いた作業結果
├─ 実行の観測と回復
│   ├─ IA-020098：実行状況の観測記録
│   │   ├─ IA-020100：指標ごとの観測
│   │   ├─ IA-020101：観測の出所
│   │   └─ IA-020099：観測に基づく改善案
│   ├─ IA-020102：実行記録の保存操作
│   │   ├─ IA-020103：記録の由来
│   │   └─ IA-020104：実行記録の保存結果
│   ├─ IA-020105：作業で生じた残存物
│   │   ├─ IA-020106：残存物の発生元と管理者
│   │   └─ IA-020107：残存物の保管条件
│   └─ IA-020108：回復
│       ├─ IA-020109：回復対象
│       └─ IA-020110：回復の経過
├─ 実行環境とAI
│   ├─ IA-020111：実行環境
│   │   ├─ IA-020112：実行環境の構成
│   │   └─ IA-020113：機能の確認
│   ├─ IA-020114：AIの選定
│   │   ├─ IA-020115：AIの候補
│   │   │   └─ IA-020118：AIの構成（共用）
│   │   └─ IA-020116：AIの適用判断
│   │       ├─ IA-020117：設定項目の指定
│   │       ├─ IA-020118：AIの構成（既定の構成・共用）
│   │       └─ IA-020118：AIの構成（実効構成・共用）
│   └─ IA-020120：障害の影響
│       ├─ IA-020121：障害の発生点
│       └─ IA-020122：仕事別の障害影響
├─ 共有環境の運用
│   ├─ IA-020160：共有サーバーの稼働確認
│   ├─ IA-020161：サービスと仕事の利用可否
│   ├─ IA-020162：接続できないときの利用案内
│   ├─ IA-020163：受付済みの実行予定
│   ├─ IA-020164：共有環境の停止判断と結果
│   └─ IA-020165：停止による仕事への影響
├─ 管理の継続と引き渡し
│   ├─ IA-020166：再確立の事前指定
│   ├─ IA-020167：管理責任の変更
│   ├─ IA-020168：利用終了
│   ├─ IA-020169：共有環境の移行
│   └─ IA-020170：共有環境の廃止
├─ 利用者・権限管理
│   ├─ IA-020123：利用者
│   │   ├─ IA-020124：本人の登録
│   │   │   └─ IA-020126：外部の本人確認先
│   │   └─ IA-020125：共有環境の役割
│   │       └─ IA-020127：管理操作の確認
│   ├─ IA-020128：共有対象
│   │   ├─ IA-020129：共有先への登録
│   │   └─ IA-020130：本人ごとの利用範囲
│   ├─ IA-020131：招待
│   │   ├─ IA-020132：招待の宛先
│   │   └─ IA-020133：招待の効力
│   ├─ IA-020134：共有環境の管理状態
│   │   ├─ IA-020135：初期設定の確認
│   │   └─ IA-020136：管理者と本人確認先の再設定
│   └─ IA-020137：利用資格
│       ├─ IA-020138：接点での本人確認
│       └─ IA-020139：資格の有効範囲
├─ 提供と標準の利用
│   ├─ IA-020140：リリース
│   │   ├─ IA-020141：提供する範囲
│   │   └─ IA-020142：提供結果
│   ├─ IA-020143：依存先
│   │   ├─ IA-020144：依存関係
│   │   └─ IA-020145：適用版の切替
│   ├─ IA-020146：標準の適用
│   │   ├─ IA-020147：標準の利用条件
│   │   └─ IA-020148：適用先での差異
│   └─ IA-020149：標準の改定
│       ├─ IA-020150：標準改定の根拠
│       └─ IA-020151：標準改定の影響
└─ 外部の反応と報告
    ├─ IA-020152：外部の反応
    │   ├─ IA-020153：公開後に確認した反応
    │   └─ IA-020154：反応の解釈
    └─ IA-020155：外部からの報告
        ├─ IA-020156：報告の内容
        ├─ IA-020157：報告への応答
        ├─ IA-020158：報告を受けて決めた対応
        └─ IA-020159：報告に追加した材料
```

<a id="group-105"></a>

### 委任・判断・分担
- [IA-020001：委任範囲](Definitions/IA-020001/ia_definition.md)
- [IA-020002：仕事ごとの委任](Definitions/IA-020002/ia_definition.md)
- [IA-020003：委任の限界](Definitions/IA-020003/ia_definition.md)
- [IA-020004：判断事項](Definitions/IA-020004/ia_definition.md)
- [IA-020005：判断の前提](Definitions/IA-020005/ia_definition.md)
- [IA-020006：判断の選択肢](Definitions/IA-020006/ia_definition.md)
- [IA-020007：回答を待つ範囲](Definitions/IA-020007/ia_definition.md)
- [IA-020008：判断（Decision）](Definitions/IA-020008/ia_definition.md)
- [IA-020009：判断の根拠と適用範囲](Definitions/IA-020009/ia_definition.md)
- [IA-020010：選択肢ごとの判断](Definitions/IA-020010/ia_definition.md)
- [IA-020011：判断の有効性と反映](Definitions/IA-020011/ia_definition.md)
- [IA-020012：判断の反映先](Definitions/IA-020012/ia_definition.md)
- [IA-020013：分担](Definitions/IA-020013/ia_definition.md)
- [IA-020014：担当の割り当て](Definitions/IA-020014/ia_definition.md)
- [IA-020015：分担した成果の受け渡し](Definitions/IA-020015/ia_definition.md)
- [IA-020016：指摘](Definitions/IA-020016/ia_definition.md)
- [IA-020017：指摘の根拠](Definitions/IA-020017/ia_definition.md)
- [IA-020018：箇所ごとの是正](Definitions/IA-020018/ia_definition.md)
- [IA-020019：指摘の影響箇所](Definitions/IA-020019/ia_definition.md)

<a id="group-118"></a>

### 同意・許可・情報の受け渡し
- [IA-020020：本人の同意](Definitions/IA-020020/ia_definition.md)
- [IA-020021：同意を求める条件](Definitions/IA-020021/ia_definition.md)
- [IA-020022：意思表示](Definitions/IA-020022/ia_definition.md)
- [IA-020023：本人からの訂正・削除依頼](Definitions/IA-020023/ia_definition.md)
- [IA-020024：訂正・削除を求めた箇所](Definitions/IA-020024/ia_definition.md)
- [IA-020025：操作の許可](Definitions/IA-020025/ia_definition.md)
- [IA-020026：操作を認める範囲](Definitions/IA-020026/ia_definition.md)
- [IA-020027：操作の許可根拠](Definitions/IA-020027/ia_definition.md)
- [IA-020028：情報の受け渡し](Definitions/IA-020028/ia_definition.md)
- [IA-020029：送受信の判断](Definitions/IA-020029/ia_definition.md)
- [IA-020030：受け渡した範囲](Definitions/IA-020030/ia_definition.md)
- [IA-020031：取得した情報の評価](Definitions/IA-020031/ia_definition.md)

<a id="group-159"></a>

### 案件と進行
- [IA-020032：プロジェクト](Definitions/IA-020032/ia_definition.md)
- [IA-020033：案件の基本情報](Definitions/IA-020033/ia_definition.md)
- [IA-020034：案件の参照先](Definitions/IA-020034/ia_definition.md)
- [IA-020035：情報源](Definitions/IA-020035/ia_definition.md)
- [IA-020036：記録の出所](Definitions/IA-020036/ia_definition.md)
- [IA-020037：参照の限界](Definitions/IA-020037/ia_definition.md)
- [IA-020038：共有分析](Definitions/IA-020038/ia_definition.md)
- [IA-020039：共有する解釈](Definitions/IA-020039/ia_definition.md)
- [IA-020040：解釈の訂正と移管](Definitions/IA-020040/ia_definition.md)
- [IA-020041：期限](Definitions/IA-020041/ia_definition.md)
- [IA-020042：期限の設定履歴](Definitions/IA-020042/ia_definition.md)
- [IA-020043：日程の評価](Definitions/IA-020043/ia_definition.md)
- [IA-020044：未完了事項](Definitions/IA-020044/ia_definition.md)
- [IA-020045：未完了事項の由来](Definitions/IA-020045/ia_definition.md)
- [IA-020046：未完了事項への対応](Definitions/IA-020046/ia_definition.md)

<a id="group-170"></a>

### リポジトリと変更の共有
- [IA-020047：リポジトリ](Definitions/IA-020047/ia_definition.md)
- [IA-020048：履歴の比較](Definitions/IA-020048/ia_definition.md)
- [IA-020049：作業領域](Definitions/IA-020049/ia_definition.md)
- [IA-020050：作業の基点](Definitions/IA-020050/ia_definition.md)
- [IA-020051：切り替え前の仕事と再開に必要な情報](Definitions/IA-020051/ia_definition.md)
- [IA-020052：差分](Definitions/IA-020052/ia_definition.md)
- [IA-020053：変更部分](Definitions/IA-020053/ia_definition.md)
- [IA-020054：変更部分の反映](Definitions/IA-020054/ia_definition.md)
- [IA-020055：差分の破棄判断](Definitions/IA-020055/ia_definition.md)
- [IA-020056：共有先への送信](Definitions/IA-020056/ia_definition.md)
- [IA-020057：送信する履歴](Definitions/IA-020057/ia_definition.md)
- [IA-020058：送信結果の照合](Definitions/IA-020058/ia_definition.md)

<a id="area-86"></a>

<a id="group-173"></a>

### 会議と論点
- [IA-020059：会議記録](Definitions/IA-020059/ia_definition.md)
- [IA-020060：会議で扱った内容](Definitions/IA-020060/ia_definition.md)
- [IA-020061：会議の終了確認](Definitions/IA-020061/ia_definition.md)
- [IA-020062：記録の訂正と削除](Definitions/IA-020062/ia_definition.md)
- [IA-020063：議題ごとの記録](Definitions/IA-020063/ia_definition.md)
- [IA-020064：会議で挙がった検討候補](Definitions/IA-020064/ia_definition.md)
- [IA-020065：候補の出所](Definitions/IA-020065/ia_definition.md)
- [IA-020066：候補の振り分け](Definitions/IA-020066/ia_definition.md)
- [IA-020067：論点](Definitions/IA-020067/ia_definition.md)
- [IA-020068：論点の経緯](Definitions/IA-020068/ia_definition.md)
- [IA-020069：論点の検討状況](Definitions/IA-020069/ia_definition.md)
- [IA-020070：宿題](Definitions/IA-020070/ia_definition.md)
- [IA-020071：宿題の約束](Definitions/IA-020071/ia_definition.md)
- [IA-020072：宿題の進捗](Definitions/IA-020072/ia_definition.md)
- [IA-020073：進捗報告に対する依頼者の確認](Definitions/IA-020073/ia_definition.md)

<a id="area-88"></a>

<a id="group-177"></a>

### 目標と作業

関連する情報：[実行の観測と回復](#group-184)、[完了報告](Definitions/IA-000127/ia_definition.md)
- [IA-020074：目標（Objective）](Definitions/IA-020074/ia_definition.md)
- [IA-020075：達成したいこと](Definitions/IA-020075/ia_definition.md)
- [IA-020076：目標の達成評価](Definitions/IA-020076/ia_definition.md)
- [IA-020077：節目](Definitions/IA-020077/ia_definition.md)
- [IA-020078：到達点の条件](Definitions/IA-020078/ia_definition.md)
- [IA-020079：節目の受入](Definitions/IA-020079/ia_definition.md)
- [IA-020080：作業の依頼（Request）](Definitions/IA-020080/ia_definition.md)
- [IA-020081：依頼の照会](Definitions/IA-020081/ia_definition.md)
- [IA-020082：依頼の内容](Definitions/IA-020082/ia_definition.md)
- [IA-020083：依頼の受付](Definitions/IA-020083/ia_definition.md)
- [IA-020084：作業（Task）](Definitions/IA-020084/ia_definition.md)
- [IA-020085：作業の目的と条件](Definitions/IA-020085/ia_definition.md)
- [IA-020086：作業の進行](Definitions/IA-020086/ia_definition.md)
- [IA-020087：試行（Attempt）](Definitions/IA-020087/ia_definition.md)
- [IA-020088：試行の実施](Definitions/IA-020088/ia_definition.md)
- [IA-020089：試行の経過](Definitions/IA-020089/ia_definition.md)
- [IA-020090：取消しの依頼](Definitions/IA-020090/ia_definition.md)
- [IA-020091：取り消したい範囲](Definitions/IA-020091/ia_definition.md)
- [IA-020092：取消しの結果の確認](Definitions/IA-020092/ia_definition.md)
- [IA-020093：仕事全体の実行結果（Result）](Definitions/IA-020093/ia_definition.md)
- [IA-020094：操作ごとの実行状況と影響](Definitions/IA-020094/ia_definition.md)
- [IA-020095：必要な結果がそろったかの確認](Definitions/IA-020095/ia_definition.md)
- [IA-020096：受け取る結果の照合条件](Definitions/IA-020096/ia_definition.md)
- [IA-020097：依頼者側に届いた作業結果](Definitions/IA-020097/ia_definition.md)

<a id="group-184"></a>

### 実行の観測と回復
- [IA-020098：実行状況の観測記録](Definitions/IA-020098/ia_definition.md)
- [IA-020099：観測に基づく改善案](Definitions/IA-020099/ia_definition.md)
- [IA-020100：指標ごとの観測](Definitions/IA-020100/ia_definition.md)
- [IA-020101：観測の出所](Definitions/IA-020101/ia_definition.md)
- [IA-020102：実行記録の保存操作](Definitions/IA-020102/ia_definition.md)
- [IA-020103：記録の由来](Definitions/IA-020103/ia_definition.md)
- [IA-020104：実行記録の保存結果](Definitions/IA-020104/ia_definition.md)
- [IA-020105：作業で生じた残存物](Definitions/IA-020105/ia_definition.md)
- [IA-020106：残存物の発生元と管理者](Definitions/IA-020106/ia_definition.md)
- [IA-020107：残存物の保管条件](Definitions/IA-020107/ia_definition.md)
- [IA-020108：回復](Definitions/IA-020108/ia_definition.md)
- [IA-020109：回復対象](Definitions/IA-020109/ia_definition.md)
- [IA-020110：回復の経過](Definitions/IA-020110/ia_definition.md)

<a id="area-98"></a>

<a id="group-188"></a>

### 実行環境とAI
- [IA-020111：実行環境](Definitions/IA-020111/ia_definition.md)
- [IA-020112：実行環境の構成](Definitions/IA-020112/ia_definition.md)
- [IA-020113：機能の確認](Definitions/IA-020113/ia_definition.md)
- [IA-020114：AIの選定](Definitions/IA-020114/ia_definition.md)
- [IA-020115：AIの候補](Definitions/IA-020115/ia_definition.md)
- [IA-020116：AIの適用判断](Definitions/IA-020116/ia_definition.md)
- [IA-020117：設定項目の指定](Definitions/IA-020117/ia_definition.md)
- [IA-020118：AIの構成](Definitions/IA-020118/ia_definition.md)
- [IA-020119：推論設定](Definitions/IA-020119/ia_definition.md)
- [IA-020120：障害の影響](Definitions/IA-020120/ia_definition.md)
- [IA-020121：障害の発生点](Definitions/IA-020121/ia_definition.md)
- [IA-020122：仕事別の障害影響](Definitions/IA-020122/ia_definition.md)

<a id="area-101"></a>

<a id="group-191"></a>

### 共有環境の運用
- [IA-020160：共有サーバーの稼働確認](Definitions/IA-020160/ia_definition.md)
- [IA-020161：サービスと仕事の利用可否](Definitions/IA-020161/ia_definition.md)
- [IA-020162：接続できないときの利用案内](Definitions/IA-020162/ia_definition.md)
- [IA-020163：受付済みの実行予定](Definitions/IA-020163/ia_definition.md)
- [IA-020164：共有環境の停止判断と結果](Definitions/IA-020164/ia_definition.md)
- [IA-020165：停止による仕事への影響](Definitions/IA-020165/ia_definition.md)
- [IA-020166：再確立の事前指定](Definitions/IA-020166/ia_definition.md)
- [IA-020167：管理責任の変更](Definitions/IA-020167/ia_definition.md)
- [IA-020168：利用終了](Definitions/IA-020168/ia_definition.md)
- [IA-020169：共有環境の移行](Definitions/IA-020169/ia_definition.md)
- [IA-020170：共有環境の廃止](Definitions/IA-020170/ia_definition.md)

### 利用者・権限管理
- [IA-020123：利用者](Definitions/IA-020123/ia_definition.md)
- [IA-020124：本人の登録](Definitions/IA-020124/ia_definition.md)
- [IA-020125：共有環境の役割](Definitions/IA-020125/ia_definition.md)
- [IA-020126：外部の本人確認先](Definitions/IA-020126/ia_definition.md)
- [IA-020127：管理操作の確認](Definitions/IA-020127/ia_definition.md)
- [IA-020128：共有対象](Definitions/IA-020128/ia_definition.md)
- [IA-020129：共有先への登録](Definitions/IA-020129/ia_definition.md)
- [IA-020130：本人ごとの利用範囲](Definitions/IA-020130/ia_definition.md)
- [IA-020131：招待](Definitions/IA-020131/ia_definition.md)
- [IA-020132：招待の宛先](Definitions/IA-020132/ia_definition.md)
- [IA-020133：招待の効力](Definitions/IA-020133/ia_definition.md)
- [IA-020134：共有環境の管理状態](Definitions/IA-020134/ia_definition.md)
- [IA-020135：初期設定の確認](Definitions/IA-020135/ia_definition.md)
- [IA-020136：管理者と本人確認先の再設定](Definitions/IA-020136/ia_definition.md)
- [IA-020137：利用資格](Definitions/IA-020137/ia_definition.md)
- [IA-020138：接点での本人確認](Definitions/IA-020138/ia_definition.md)
- [IA-020139：資格の有効範囲](Definitions/IA-020139/ia_definition.md)

<a id="group-169"></a>

### 提供と標準の利用
- [IA-020140：リリース](Definitions/IA-020140/ia_definition.md)
- [IA-020141：提供する範囲](Definitions/IA-020141/ia_definition.md)
- [IA-020142：提供結果](Definitions/IA-020142/ia_definition.md)
- [IA-020143：依存先](Definitions/IA-020143/ia_definition.md)
- [IA-020144：依存関係](Definitions/IA-020144/ia_definition.md)
- [IA-020145：適用版の切替](Definitions/IA-020145/ia_definition.md)
- [IA-020146：標準の適用](Definitions/IA-020146/ia_definition.md)
- [IA-020147：標準の利用条件](Definitions/IA-020147/ia_definition.md)
- [IA-020148：適用先での差異](Definitions/IA-020148/ia_definition.md)
- [IA-020149：標準の改定](Definitions/IA-020149/ia_definition.md)
- [IA-020150：標準改定の根拠](Definitions/IA-020150/ia_definition.md)
- [IA-020151：標準改定の影響](Definitions/IA-020151/ia_definition.md)

<a id="group-197"></a>

### 外部の反応と報告
- [IA-020152：外部の反応](Definitions/IA-020152/ia_definition.md)
- [IA-020153：公開後に確認した反応](Definitions/IA-020153/ia_definition.md)
- [IA-020154：反応の解釈](Definitions/IA-020154/ia_definition.md)
- [IA-020155：外部からの報告](Definitions/IA-020155/ia_definition.md)
- [IA-020156：報告の内容](Definitions/IA-020156/ia_definition.md)
- [IA-020157：報告への応答](Definitions/IA-020157/ia_definition.md)
- [IA-020158：報告を受けて決めた対応](Definitions/IA-020158/ia_definition.md)
- [IA-020159：報告に追加した材料](Definitions/IA-020159/ia_definition.md)

---

## Checklist

- [x] 分類案を比較し、所属とモデル間の受け渡しを情報マップで確かめた
- [x] 情報型の分類と包含元を照合した
- [x] 参照先と識別条件を個別定義からたどれる
