# 情報アーキテクチャ（Information Architecture）

状態: [分析中／レビュー中／引き渡し可能]
担当責任者: [owner]
最終更新日: YYYY-MM-DD
工程規則: [IA](../../23_IA.md)

## 1. 何を分かりやすくするか

[利用者が何を見分け、どの判断や行動へ進める必要があるかを、画面・DB・APIより先に説明する。]

```text
UC定義（UC-*）            UX定義（UX-*）                 CH定義（CH-*）
    ↓ 必要な情報と理由          ↓ 段階間の引き継ぎと復帰      ↓ 経路をまたぐ条件
UC別IA分析       ← 照合 →    UX別IA分析      ← 照合 →    CH別IA分析
    ↓
 IA定義 ─┬→ UI／SPEC
         └→ Quality Analysis / IA
```

[Discoveryのドメイン理解](../01_Discovery/02_Domain_Understanding.md)は、承認された体験条件と現在の仕事を照合するために参照する。
利用者像と[体験マップ](../02_UX/03_Journey_Map.md)は照合資料とし、各定義の不足を補わない。

## 2. 入力と網羅状況

| 入力 | 件数 | 現在の処置 |
|---|---:|---|
| UC定義 | [n] | [全件分析済み／不足あり] |
| UC別IA分析 | [n] | [成果ごとの情報需要] |
| UX定義 | [n] | [全件分析済み／不足あり] |
| UX別IA分析 | [n] | [段階・接続・復帰の網羅状況] |
| CH定義 | [n] | [採用と移行範囲・除外] |
| CH別IA分析 | [n] | [経路で共有する条件・違い・引き継ぎ] |
| IA定義 | [n] | [定義候補／採用後に現在有効な意味] |

## 3. IA定義台帳

| ID | 名称 | 採否 | 移行先（承認済み） |
|---|---|---|---|
| <a id="ia-xxxxxx"></a>[IA-XXXXXX](Definitions/IA-XXXXXX/ia_definition.md) | [名称] | 候補 | — |
| <a id="lif-xxxxxx"></a>[LIF-XXXXXX](Definitions/LIF-XXXXXX/lif_definition.md) | [名称] | 候補 | — |
| <a id="rel-xxxxxx"></a>[REL-XXXXXX](Definitions/REL-XXXXXX/rel_definition.md) | [名称] | 候補 | — |
| <a id="map-xxxxxx"></a>[MAP-XXXXXX](Definitions/MAP-XXXXXX/map_definition.md) | [名称] | 候補 | — |

## 4. 全体の情報構造

- [02_Information_Model.md](02_Information_Model.md)
- [03_Information_Lifecycle.md](03_Information_Lifecycle.md)
- [04_Information_Relationships.md](04_Information_Relationships.md)
- [05_Information_Map.md](05_Information_Map.md)

[利用者の判断を助ける関連性（REL-ID）と、複数の体験・問いを重ねる情報マップ（MAP-ID）を区別して案内する。UI分析に渡すマップの版と承認範囲を示す。]

## 5. 基本図の処置

処置は`作成`、`既存参照`、`非該当`、`作成不能`のいずれかとする。

| 基本図 | 対象 | 目的 | 処置 | 現行図／一意な参照／理由 | 投影元改訂版 | 現在状態 | 未確認範囲 | 次の処置・再評価契機 |
|---|---|---|---|---|---|---|---|---|
| オブジェクト／関係図 | [対象] | [目的] |  | [link/reason] | [revision] | [state] | [scope] | [next] |
| 情報階層図 | [対象] | [目的] |  | [link/reason] | [revision] | [state] | [scope] | [next] |
| Navigation図 | [対象] | [目的] |  | [link/reason] | [revision] | [state] | [scope] | [next] |
| 可視性／状態概念図 | [対象] | [目的] |  | [link/reason] | [revision] | [state] | [scope] | [next] |

## 6. 現在状態と次工程

[確定事項、未確認事項、人間判断、UI／SPECへ渡す意味、Quality Analysis / IAへ伴走入力する検証義務を記す。ArchitectureやSourceへ直接引き渡さない。]

## 7. 補足分析

[基本構造では保持できない対象固有の横断分析だけを記す。不要な場合は「なし」とする。]

---

## 情報利用索引

経路単独、区分別（CH-ID/K-ID）、区分指定のない行を区別する。各行の条件を維持する。

[個別定義から生成する。CH-ID別にUCと組・段階・主体・方式・操作、情報型と項目・用途・操作種別・条件・状態軸、適用する関連性を示す。掲載マップと未決範囲を逆引きする。]

## Checklist

ひな型では`[ ]`を未評価として残す。完成時は、処置済みを`[x]`、未完了を`OPEN: 理由 — 項目`、不適合を`FAIL: 理由 — 項目`、非該当を`N/A: 理由 — 項目`として評価する。

- [ ] 正式入力と分析の範囲を照合した
- [ ] 各定義の採否と次工程への引き渡しを区別した
