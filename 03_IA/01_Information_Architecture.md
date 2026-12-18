# CRDDの情報アーキテクチャ

状態: v0.22.0更新候補（公開済みの基準版: v0.21.0）
担当責任者: Qual-Lab
最終更新日: 2026-12-15
工程規則: [IA](../23_IA.md)

## 1. 何を分かりやすくするか

利用者は、内部のファイル、Process、通信方式を覚えるのではなく、いま扱っている対象、現在状態、根拠、判断が必要な箇所、次の安全な行動を理解する必要がある。
IAは、UXから正式に引き渡された利用者成果を、利用者が見分けてたどれる情報の単位、関係、状態、導線へ変換する。
対象は各分析で示す固定版の範囲に限る。
[UX台帳](../02_UX/01_User_Experience.md#ux台帳)の候補は含めない。

```text
32件のUX定義
      │
      ▼
UXごとのIA分析 ← Discoveryのドメイン理解を参照
      │
      ▼
          IA定義
    （現在有効な意味の正本）
               │
      ┌────────┼────────┐
      ▼        ▼        ▼
  情報構造   Navigation  状態・責任
               │
               ▼
        ┌──────┴────────┐
        ▼               ▼
     UI／SPEC    Quality Analysis / IA
```

図のUX定義は、対象範囲で正式に引き渡された体験の条件を表す。
分析では別に、[Discoveryのドメイン理解](../01_Discovery/02_Domain_Understanding.md)から関係する現状の概念や仕事の流れを照合できる。
現実に存在する概念だからという理由だけで、製品の情報単位にはしない。

画面、API、DB、Class、Folderを先に決めない。現行実装との比較はCanonical IA完成後のReality Auditで行い、IA Candidateを導く正式入力にはしない。

## 2. 入力と網羅状況

| 入力 | 件数 | 現在の処置 |
|---|---:|---|
| UX定義 | 32 | 固定範囲の各成果を`Analysis/UX-*/ia_analysis.md`で個別分析する |
| IA分析 | 32 | 対象、識別、関係、状態、可視性、時間的な意味、優先度、まとまり、見つけ方、責任をUX Definitionから抽出する |
| IA定義 | 20 | 複数UXで共有する意味を統合し、独立して変更・検証できる利用者向け情報単位へIDを発行する |
| Reality Audit参考情報 | 32 | 現行文書・実装との比較候補を正式入力から分離して保持し、Canonical IA完成後に照合する |

個別分析は[Analysis](Analysis/)に、現在有効な意味定義は[Definitions](Definitions/)に置く。個別分析から複数のIA定義が生じる場合も、複数分析を一つのIA定義へまとめる場合もある。

### As-Isの分析入力と、体験の条件

| As-Isから理解すること | UX定義から受け取るべき条件（今回の候補） | IAで改めて考えること |
|---|---|---|
| [計画・作業](../01_Discovery/02_Domain_Understanding.md#planning-and-work)：約束した期限と現在の見込みが違う | [UX-000057](../02_UX/Definitions/UX-000057/ux_definition.md)（未承認、正式入力外）：版と項目の期限を独立に扱い、未評価を問題なしと見せない | 期限の判断・根拠・見込みをどう区別してたどれるようにするか。作業の階層や見積もり手法をそれだけで採用しない |
| [会議・論点](../01_Discovery/02_Domain_Understanding.md#meetings-and-ongoing-issues)：当時の記録、続く論点、宿題が別の時点で変わる | [UX-000048](../02_UX/Definitions/UX-000048/ux_definition.md)・[UX-000049](../02_UX/Definitions/UX-000049/ux_definition.md)を見直す候補：候補の処置と宿題の実行は別、現在の更新で当時を上書きしない | 当時の記録と現在の状況へどちらからでもたどれるようにするには、どの単位と関係が必要か。図の項目を一対一で製品の情報単位にしない |

これは二件のUX分析で入力の違いを具体化した例であり、IAへ正式に渡された変更ではない。
新しいIA分析・IA定義の件数や、既存のレビュー済み範囲には含めない。
利用者の仕事の現状を分析する入力と、既存実装を後から照合するReality Auditも別に扱う。

## 3. IA定義台帳

| IA | 利用者が見分ける情報 | 主な入力UX |
|---|---|---|
| [IA-000001](Definitions/IA-000001/ia_definition.md) | 検査対象・条件・指摘 | `UX-000026` |
| [IA-000002](Definitions/IA-000002/ia_definition.md) | 目的・節目・Task・受入・判断 | `UX-000001`、`UX-000039`、`UX-000037` |
| [IA-000003](Definitions/IA-000003/ia_definition.md) | 実行・失敗・外部作用・回復 | `UX-000039`、`UX-000036`、`UX-000040`、`UX-000033` |
| [IA-000004](Definitions/IA-000004/ia_definition.md) | 実行事実・観測・評価 | `UX-000042` |
| [IA-000006](Definitions/IA-000006/ia_definition.md) | Project・Repository・Binding・Projection | `UX-000044`、`UX-000046`、`UX-000050`、`UX-000056` |
| [IA-000007](Definitions/IA-000007/ia_definition.md) | 手元の情報源と横断情報源 | `UX-000047`、`UX-000056` |
| [IA-000008](Definitions/IA-000008/ia_definition.md) | 公開受付・通信方式・結果 | `UX-000054` |
| [IA-000009](Definitions/IA-000009/ia_definition.md) | 利用者・管理ロール・外部主体の紐付け・登録対象・管理者復旧 | `UX-000058`、`UX-000059` |
| [IA-000010](Definitions/IA-000010/ia_definition.md) | Meeting・Topic・候補・採否 | `UX-000048`、`UX-000049` |
| [IA-000011](Definitions/IA-000011/ia_definition.md) | Tool能力・利用可否・配布根拠 | `UX-000053` |
| [IA-000012](Definitions/IA-000012/ia_definition.md) | 実行時データ・保持・清掃 | `UX-000045`、`UX-000033` |
| [IA-000013](Definitions/IA-000013/ia_definition.md) | AIモデル構成・選択・再選定 | `UX-000051` |
| [IA-000014](Definitions/IA-000014/ia_definition.md) | 受け渡す情報・Task・結果・帰還 | `UX-000052`、`UX-000040`、`UX-000030`、`UX-000031` |
| [IA-000016](Definitions/IA-000016/ia_definition.md) | 変更・指摘・是正・試験・品質 | `UX-000023`、`UX-000041`、`UX-000009` |
| [IA-000017](Definitions/IA-000017/ia_definition.md) | 外部送信先・目的・分類・許可・候補 | `UX-000030`、`UX-000031` |
| [IA-000018](Definitions/IA-000018/ia_definition.md) | 物語・構造・図・引き渡す意図 | `UX-000020`、`UX-000007` |
| [IA-000020](Definitions/IA-000020/ia_definition.md) | 実行基盤の故障箇所と利用可能範囲 | `UX-000055` |
| [IA-000021](Definitions/IA-000021/ia_definition.md) | 過去の判断と現在有効な意図 | `UX-000038` |
| [IA-000022](Definitions/IA-000022/ia_definition.md) | 実行記録の作成・公開状態 | `UX-000043` |
| [IA-000023](Definitions/IA-000023/ia_definition.md) | 標準Project Context・現在事実・共有分析・五場面 | `UX-000044`、`UX-000054`、`UX-000056` |

## 4. 全体の情報構造

```text
[O: 利用者の仕事]
   │ --目的を定める-->
   ▼
[O: Project／変更／実行]
   │
   ├─ --対象を特定--> [O: Repository／Binding／改訂版]
   ├─ --状態を示す--> [O: 現在状態／不足／競合／観測時点]
   ├─ --根拠へ戻る--> [O: 情報源／試験／Evidence]
   ├─ --判断を求める--> [O: 選択肢／決定権限／次の行動]
   └─ --失敗後に戻る--> [O: 結果／残存物／回復対象]

入口
├ [N: Repository内の文書・CLI]
├ [N: MCP]
└ [N: Workbench]
       │
       └─ 入口は違っても同じ対象・状態・根拠・判断へ到達する
```

詳細は[情報オブジェクトと関係](02_Object_and_Relation_Model.md)、[情報のまとまりと導線](03_Information_Structure_and_Navigation.md)、[状態・可視性・責任](04_State_Visibility_and_Responsibility.md)に投影する。

## 5. 基本図の処置

| 基本図 | 処置 | 現行図 | 未確認範囲 |
|---|---|---|---|
| オブジェクト／関係図 | 作成 | [情報オブジェクトと関係](02_Object_and_Relation_Model.md) | 実利用者が同じ単位で対象を見分けるか |
| 情報階層図 | 作成 | [情報のまとまり](03_Information_Structure_and_Navigation.md#2-情報のまとまり) | Workbenchの具体的な表示量 |
| Navigation図 | 作成 | [入口から根拠・次の行動まで](03_Information_Structure_and_Navigation.md#3-入口から根拠次の行動まで) | Prototypeでの到達しやすさ |
| 可視性／状態概念図 | 作成 | [状態と可視性](04_State_Visibility_and_Responsibility.md) | 支援技術、端末差、認知負荷 |

## 6. 現在状態と次工程

IAは32件のUX定義を対象として、対象・識別・関係・状態・可視性・導線・責任を20件のIA定義に統合している。
標準Project ContextはIA-000023、会議と論点の維持はIA-000010、Project情報と作業差分の接続はIA-000006／007／023で扱う。

[IA-000009の現行範囲](Definitions/IA-000009/ia_definition.md#v022の現行範囲)は、承認済みの共有アクセス、初回設定、通常管理、既存管理者の回復の情報上の条件に限る。
旧接続鍵・同鍵での初回確認・ロール別公開の方式は[旧方式の記録](Definitions/IA-000009/ia_definition.md#提示と初回接続確認の責任導線)に分離した。
旧方式の限定レビューは現行の画面・振る舞い仕様・実装・品質の成立を証明しない。
Workbench固有の情報正本は作らず、画面・API・保存形式はこの工程で決めない。

工程完了には、全35分析と23定義の独立再レビュー、UXだけからの再導出結果と現行文書・実装からの照合結果の分離、基本図の意味確認が必要である。IA-000020とIA-000021への分割は、人間の決定権限者が2026-09-15に採用した。

正式な後続接続は、UX DefinitionとIA Definitionの双方を入力とするUI／SPEC、およびIA工程に伴走するQuality Analysis / IAである。ArchitectureやSourceへ直接引き渡さない。

## 7. 補足分析

なし。工程全体の正本、横断投影、現在状態および次工程との関係は前節までに保持する。

## Checklist

- [x] 全UX DefinitionをIA Analysisへ一件ずつ対応付けた
- [x] 全IA AnalysisをIA Definitionへ処置した
- [x] IA台帳とAnalysis／Definitionsの関係が一致する
- [x] 全体の情報構造を個別定義の第二の正本にしていない
- [x] 基本図を作成・既存参照・非該当・作成不能のいずれかへ処置した
- [x] 未確認事項、人間判断、IAへ戻す条件を明示した
- [x] UI／SPECとQuality Analysis / IAへの接続を区別した
- [x] Architecture／Sourceへの直接Handoffを作っていない
- [x] 補足分析へ必須情報を退避していない
