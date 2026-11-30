# UI／SPEC対応

状態: v0.22の外部ログイン・現在認可への差分を定義と照合した。旧限定レビューは当時の固定版の履歴として保持する。全組の再レビュー、実画面評価、工程Exitの成立は主張しない。

UI-000008／SPEC-000012の最小ユーザー管理への更新により、下記の旧対象Hash・同組の作成者確認・引用結果は更新前の基準版に限定する。最新契約・Detailの対応成立を示さない。旧引用は歴史記録として維持し、[現行1組の対応](#current-role-pair)を別区画で確認する。他の組も対象改訂版を越えて完成根拠にしない。

この文書はUI契約ReadyとSPEC Readyの後に行う対応レビューの正本である。UI工程全体のExitとは別に判定する。UI契約またはSPEC契約をここで再定義せず、同じUX／IA Contextから導いたPresentation ContractとBehavior Contractの対応だけを確認する。

```text
          UX定義 + IA定義
              /       \
             ▼         ▼
      UI契約Ready   SPEC Ready
             \         /
              ▼       ▼
             対応レビュー
                  │
        ┌─────────┼─────────┐
        ▼         ▼         ▼
      Pass      UI Gap    SPEC Gap
                            │
                  上流不足ならUX／IAへ戻す
```

## 1. レビュー対象

| 項目 | 対象 |
|---|---|
| 対象改訂版 | UI／SPEC Definition集合 SHA-256: `43d8e1ee0dca695e1a454bfaa7420ed6c37d9cec588ca12336a5afd0bc3355ae` |
| D-61の削除契約の差分確認の基準版 | UI／SPEC Definition集合 SHA-256: `f604800f5758a02e8e01f3b6a1cfd77c1c6a8f0c0ecf6dc87b6f4d6a16120ce0`。変更はSPEC-000013のみ。UI-000009の影響確認・対象限定削除と、Serverが現在の参照を検査する条件を照合した。 |
| v0.22差分確認前の集合（履歴） | UI／SPEC Definition集合 SHA-256: `c3df7b81b2df596870138afdb7163d485a72cbc3d6e3f181eadbcf4ba0edf81c` |
| 管理入口の差分確認の基準版 | UI／SPEC Definition集合 SHA-256: `f25586612b21f4e3a733c4e2319f58ba27cf464d6406d3e9aab77c47648d285d` |
| 対象改訂版（旧32組レビュー） | UI／SPEC Definition集合 SHA-256: `e11a86a6b7f439e08f088c468e54fdf59eafc43d4cd21459dcf0f0efb068f0cb` |
| 先行候補入力集合（現行レビュー前の履歴） | UI／SPEC Definition集合 SHA-256: `5a55fd31b33d6e982be17c3deb5cd853dd7b38b08624c4fcbae07e32298dd9dc`。旧32組の引用・結果をこの集合のレビュー根拠へ結合しない |
| 対象関係 | 32組 |
| 判定単位 | UI／SPECの組ごとに、Shared Contextと8観点を確認する |
| 工程境界 | 対応PassはUI契約とSPEC契約の対応Closureを示す。Prototype／実画面評価を含むUI工程ExitまたはArchitectureへの通常Handoffは別Gate |

現行32組は、各Definitionの責務、状態、発火条件、結果、失敗、回復、Authority、可視性、制約および非対象を8観点で再照合した。各行のUI事実・SPEC事実・対応理由は現在Definition本文に存在する内容へ結合し、旧Hashや旧引用の一致だけを根拠にしていない。この設計対応の確認は、Detail、Architecture、Quality、Source、実画面またはE2Eの成立を意味しない。

## 2. 対応関係と個別レビュー結果

| UI | SPEC | Shared UX／IA Context | Coverage分類 | 確認した観点 | 結果 | Gap Owner／人間判断 | Evidence |
|---|---|---|---|---|---|---|---|
| [UI-000001](../04_UI/Definitions/UI-000001/ui_definition.md) | [SPEC-000001](Definitions/SPEC-000001/spec_definition.md) | UX-000001／IA-000001 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000001spec-000001) |
| [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md) | UX-000002／IA-000002 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000002spec-000002) |
| [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md) | [SPEC-000003](Definitions/SPEC-000003/spec_definition.md) | UX-000003／IA-000002／IA-000003 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000002spec-000003) |
| [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md) | [SPEC-000028](Definitions/SPEC-000028/spec_definition.md) | UX-000003／IA-000003 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000002spec-000028) |
| [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md) | [SPEC-000029](Definitions/SPEC-000029/spec_definition.md) | UX-000003／IA-000002 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000002spec-000029) |
| [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md) | [SPEC-000004](Definitions/SPEC-000004/spec_definition.md) | UX-000004／UX-000022／IA-000003／IA-000012 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000003spec-000004) |
| [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md) | UX-000022／IA-000003／IA-000012 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000003spec-000005) |
| [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md) | UX-000005／IA-000002 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000004spec-000002) |
| [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md) | [SPEC-000006](Definitions/SPEC-000006/spec_definition.md) | UX-000005／UX-000009／UX-000034／IA-000002／IA-000006／IA-000023 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000004spec-000006) |
| [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md) | [SPEC-000007](Definitions/SPEC-000007/spec_definition.md) | UX-000015／IA-000006 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000004spec-000007) |
| [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md) | [SPEC-000008](Definitions/SPEC-000008/spec_definition.md) | UX-000006／IA-000004 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000005spec-000008) |
| [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md) | [SPEC-000009](Definitions/SPEC-000009/spec_definition.md) | UX-000008／IA-000020 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000005spec-000009) |
| [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md) | [SPEC-000010](Definitions/SPEC-000010/spec_definition.md) | UX-000010／UX-000011／UX-000034／IA-000006／IA-000007 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000006spec-000010) |
| [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md) | [SPEC-000031](Definitions/SPEC-000031/spec_definition.md) | UX-000034／IA-000007 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000006spec-000031) |
| [UI-000007](../04_UI/Definitions/UI-000007/ui_definition.md) | [SPEC-000011](Definitions/SPEC-000011/spec_definition.md) | UX-000012／IA-000008／IA-000023 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000007spec-000011) |
| [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md) | [SPEC-000012](Definitions/SPEC-000012/spec_definition.md) | UX-000013／UX-000035／IA-000009 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | 定義の対応を確認。実環境は[共有アクセスの差分照合](#current-role-pair)を参照する | [組別Evidence](#ui-000008spec-000012) |
| [UI-000009](../04_UI/Definitions/UI-000009/ui_definition.md) | [SPEC-000013](Definitions/SPEC-000013/spec_definition.md) | UX-000014／UX-000033／IA-000010 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000009spec-000013) |
| [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md) | [SPEC-000014](Definitions/SPEC-000014/spec_definition.md) | UX-000016／IA-000011 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000010spec-000014) |
| [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md) | [SPEC-000015](Definitions/SPEC-000015/spec_definition.md) | UX-000018／IA-000013 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000010spec-000015) |
| [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md) | UX-000017／UX-000022／IA-000012／IA-000003 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000011spec-000005) |
| [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md) | [SPEC-000016](Definitions/SPEC-000016/spec_definition.md) | UX-000017／UX-000022／IA-000012／IA-000003 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000011spec-000016) |
| [UI-000012](../04_UI/Definitions/UI-000012/ui_definition.md) | [SPEC-000017](Definitions/SPEC-000017/spec_definition.md) | UX-000019／UX-000021／IA-000014／IA-000003 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000012spec-000017) |
| [UI-000013](../04_UI/Definitions/UI-000013/ui_definition.md) | [SPEC-000018](Definitions/SPEC-000018/spec_definition.md) | UX-000020／UX-000031／IA-000015 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000013spec-000018) |
| [UI-000014](../04_UI/Definitions/UI-000014/ui_definition.md) | [SPEC-000019](Definitions/SPEC-000019/spec_definition.md) | UX-000007／IA-000005 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000014spec-000019) |
| [UI-000015](../04_UI/Definitions/UI-000015/ui_definition.md) | [SPEC-000020](Definitions/SPEC-000020/spec_definition.md) | UX-000023／UX-000026／UX-000029／IA-000016 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000015spec-000020) |
| [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md) | [SPEC-000021](Definitions/SPEC-000021/spec_definition.md) | UX-000024／IA-000014／IA-000017 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000016spec-000021) |
| [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md) | [SPEC-000026](Definitions/SPEC-000026/spec_definition.md) | UX-000024／IA-000014／IA-000017 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000016spec-000026) |
| [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md) | [SPEC-000027](Definitions/SPEC-000027/spec_definition.md) | UX-000024／IA-000014／IA-000017 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000016spec-000027) |
| [UI-000017](../04_UI/Definitions/UI-000017/ui_definition.md) | [SPEC-000022](Definitions/SPEC-000022/spec_definition.md) | UX-000025／IA-000021 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000017spec-000022) |
| [UI-000018](../04_UI/Definitions/UI-000018/ui_definition.md) | [SPEC-000023](Definitions/SPEC-000023/spec_definition.md) | UX-000027／UX-000028／IA-000018 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000018spec-000023) |
| [UI-000019](../04_UI/Definitions/UI-000019/ui_definition.md) | [SPEC-000024](Definitions/SPEC-000024/spec_definition.md) | UX-000030／IA-000019 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000019spec-000024) |
| [UI-000020](../04_UI/Definitions/UI-000020/ui_definition.md) | [SPEC-000030](Definitions/SPEC-000030/spec_definition.md) | UX-000032／IA-000022 | Shared | 8観点の組別Evidenceを確認 | 作成者確認済み | Gapなし。差異検出時はUI／SPECのOwner工程へ戻す | [組別Evidence](#ui-000020spec-000030) |

## 3. 組別Evidence

### UI-000001／SPEC-000001

共有Context: UX-000001、IA-000001

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000001](../04_UI/Definitions/UI-000001/ui_definition.md#状態と表示差) | [SPEC-000001](Definitions/SPEC-000001/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000001）「検査前／不備あり／機械確認済み。意味判断は別状態」／SPEC事実（SPEC-000001）「対象と条件を同じ改訂版へ固定して機械検査し、指摘位置・理由・意味判断が必要な範囲を返す。／同一入力では同じ検査結果を返し、機械的不備と人間の意味判断を混同しない。」／対応: UIの`不備あり`はSPECの指摘位置・理由が返った状態、`機械確認済み`は同一入力の機械検査結果を確認できる状態として扱う。UIが別状態とする意味判断はSPECの機械検査結果へ含めない。 |
| Trigger | [UI-000001](../04_UI/Definitions/UI-000001/ui_definition.md#操作とfeedback) | [SPEC-000001](Definitions/SPEC-000001/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000001）「意味レビュー前に機械判定できる不備を落とす」／SPEC事実（SPEC-000001）「検査対象と条件を受け取った時／事前条件: 検査対象、対象改訂版および検査条件が揃っている」／対応: 利用者の事前検査操作は、対象と検査Profileが確定した時だけSPECの機械検査を開始する。 |
| Result | [UI-000001](../04_UI/Definitions/UI-000001/ui_definition.md#操作とfeedback) | [SPEC-000001](Definitions/SPEC-000001/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000001）「同じ入力へ同じ指摘と修正可能な場所を返す」／SPEC事実（SPEC-000001）「同一入力では同じ検査結果を返し、機械的不備と人間の意味判断を混同しない。」／対応: SPECが同一入力へ返す検査結果を、UIでは同じ指摘と修正可能な場所として示す。人間の意味判断結果はこの対応へ含めない。 |
| Failure | [UI-000001](../04_UI/Definitions/UI-000001/ui_definition.md#操作とfeedback) | [SPEC-000001](Definitions/SPEC-000001/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000001）「検査範囲や理由が分からない」／SPEC事実（SPEC-000001）「入力不備、対象不明、検査不能を成功へ畳まず、変更を発生させない。」／対応: UIの「検査範囲や理由が分からない」は、SPECの入力不備・対象不明・検査不能の理由を返すことで解消する。これらを成功へ畳まず、変更を発生させない。 |
| Recovery | [UI-000001](../04_UI/Definitions/UI-000001/ui_definition.md#状態と表示差) | [SPEC-000001](Definitions/SPEC-000001/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000001）「対象→指摘→場所→所有成果物」／SPEC事実（SPEC-000001）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: SPECが返す失敗理由と安全な戻り先を、UIの対象→指摘→場所→所有成果物の導線へ接続する。本SPEC固有の回復経路は追加しない。 |
| Authority | [UI-000001](../04_UI/Definitions/UI-000001/ui_definition.md#制約) | [SPEC-000001](Definitions/SPEC-000001/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000001）「意味レビュー前に機械判定できる不備を落とす。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000001）「検査の実行者。指摘の意味判断や修正採用のAuthorityは発行しない」／対応: UIは検査実行だけを要求でき、指摘の採否や意味上の合否は人間のレビュー権限へ残す。 |
| Visibility | [UI-000001](../04_UI/Definitions/UI-000001/ui_definition.md#表示面と情報の優先順位) | [SPEC-000001](Definitions/SPEC-000001/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000001）「検査対象: 確認する成果物または範囲／検査条件: 適用した機械規則／指摘: 条件に反した観測／修正責任: 正すべき正本」／SPEC事実（SPEC-000001）「正常: 同一入力では同じ検査結果を返し、機械的不備と人間の意味判断を混同しない／境界: 検査対象内／対象外、検査可能／検査不能を分け、対象外を変更しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「Repository内容を変更しない読取り検査」と矛盾する結果を返さない」／対応: UIの検査対象・検査条件・指摘・修正責任は、SPECの対象内外、検査可否、同一入力の検査結果を確認するために示す。人間の意味判断は機械検査結果へ含めない。 |
| Constraint | [UI-000001](../04_UI/Definitions/UI-000001/ui_definition.md#制約) | [SPEC-000001](Definitions/SPEC-000001/spec_definition.md#制約) | 一致 | UI事実（UI-000001）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000001）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 画面都合で検査契約や意味判断を追加せず、SPECも特定UI実装を要求しない。 |

### UI-000002／SPEC-000002

共有Context: UX-000002、IA-000002

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#状態と表示差) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000002）「準備中／許可待ち／実行中／停止。権限発行前後を分ける」／SPEC事実（SPEC-000002）「目的、範囲、担い手、決定権限、節目を検証し、実行可能な依頼だけを受理する。」／対応: UIの準備中と許可待ちは提案を確認する利用者向けLifecycle、実行中は受付済みTaskのLifecycle、停止は実行を続けられない状態を示す。SPECの提案、受理可能、受付済み、拒否はLifecycleと一対一対応させず、別の受付Feedbackとして示す。 |
| Trigger | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000002）「複数AIへ任せる範囲と権限を理解する」／SPEC事実（SPEC-000002）「目的・受入条件・対象範囲を委任する時／事前条件: 目的、受入条件、許可範囲、担い手候補、判断主体を確認できる」／対応: 委任操作は目的・範囲・受入条件・担い手・判断主体が確認できる場合だけ受理へ進める。 |
| Result | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000002）「提案、受付可能、受付済み、拒否の受付Feedbackを分ける」／SPEC事実（SPEC-000002）「受理結果から実行対象・未委任判断・完了条件を一意に確認できる。」／対応: 受理時は発行Taskと未委任判断を受付Feedbackとして返し、拒否時はTask未発行を同じFeedback軸で確認できるようにする。 |
| Failure | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000002）「暗黙の範囲拡張、拒否後の別依頼化、回復不能」／SPEC事実（SPEC-000002）「不足・競合・未承認範囲はEffect前に停止し、暗黙に補完しない。明示拒否は失敗扱いで再発行せず、判断待ちは未完了として保持する。」／対応: SPECの不足・競合・未承認範囲による停止と明示拒否を、UIでは受付前の停止または拒否として示す。暗黙補完によるTask発行を行わず、拒否後は同じ提案の範囲見直しへ戻す。 |
| Recovery | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#状態と表示差) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000002）「拒否時は同じ提案の範囲見直しへ戻る。受付後の結果不明はLifecycleへ追加せず、同じ依頼識別情報の再観測条件として示す」／SPEC事実（SPEC-000002）「受理前の拒否またはblockedは提案へ戻せる。」／対応: 受理前の拒否は同じ提案の修正へ戻す。受理後の結果不明は、未発行・受付済み・Task完了のいずれにも推定せず、同じ依頼識別情報で再観測する。表示しなくても次の判断が変わらない場合だけ追加Feedbackを作らず、Lifecycle状態へは昇格させない。 |
| Authority | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#制約) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000002）「委任する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000002）「Project運営者が委任範囲を決める。Runtimeは範囲を拡張しない」／対応: Project運営者の委任判断だけを受け付け、Runtimeや表示層が範囲を拡張しない。 |
| Visibility | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#表示面と情報の優先順位) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000002）「目的、作業、決定権限、受入条件を別の対象として示す」／SPEC事実（SPEC-000002）「正常: 受理結果から実行対象・未委任判断・完了条件を一意に確認できる／境界: 委任範囲内／範囲外、判断主体一致／不一致を分け、未委任範囲を受理しない」／対応: 目的、範囲、担い手、決定権限、受入条件、受理結果を別項目で示す。 |
| Constraint | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#制約) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#制約) | 一致 | UI事実（UI-000002）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000002）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: UIは委任の正本や業務判断を持たず、SPECは画面・Process・保存方式を固定しない。 |

### UI-000002／SPEC-000003

共有Context: UX-000003、IA-000002、IA-000003

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#状態と表示差) | [SPEC-000003](Definitions/SPEC-000003/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000002）「開始可能（ready）／実行中（running）／入力・判断待ち（waiting）／停止（blocked）／完了（completed）／失敗（failed）を区別する」／SPEC事実（SPEC-000003）「ready・running・waiting・blocked・completed・failedを観測根拠付きで区別する。」／対応: 実行・待機・停止・完了・失敗を、Taskの現在状態と判断要否へ対応させ、受付結果とは分離する。 |
| Trigger | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000003](Definitions/SPEC-000003/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000002）「現在の実行状態と必要な判断を確認する」／SPEC事実（SPEC-000003）「受理済みの仕事の状態を照会する時／事前条件: 同じTask識別情報と現在の観測結果がある」／対応: UIの状態確認は、SPECが定める受理済みの仕事、同じTask識別情報、現在の観測結果を対象にする。 |
| Result | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000003](Definitions/SPEC-000003/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000002）「観測時点・停止理由・必要な判断を行動可能に示す」／SPEC事実（SPEC-000003）「同じTaskの現在状態、観測時点、判断要否、次に許される行動を返す。」／対応: SPECが返す現在状態、進捗、判断要否、結果をUIのTask状態として同じIdentityに表示する。 |
| Failure | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000003](Definitions/SPEC-000003/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000002）「古い観測を進捗・完了と誤認させない」／SPEC事実（SPEC-000003）「観測不能や古い状態を進行中・完了へ推定しない。」／対応: UIの古い観測とSPECの観測不能・古い状態は、いずれも進行中または完了へ推定しない。取消結果不明その他の兄弟状態はこの組へ含めない。 |
| Recovery | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#状態と表示差) | [SPEC-000003](Definitions/SPEC-000003/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000002）「Task→現在状態→判断要否→待機・入力へ進める」／SPEC事実（SPEC-000003）「失敗理由と安全な戻り先を返す。」／対応: SPECの失敗理由と安全な戻り先を、UIのTask→現在状態→判断要否→待機・入力の導線へ返す。本SPEC固有でない結果不明状態や回復経路は追加しない。 |
| Authority | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#制約) | [SPEC-000003](Definitions/SPEC-000003/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000002）「状態と判断要否を見る。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000003）「Taskを閲覧できる主体。状態照会から取消・回復Authorityを推定しない」／対応: 状態照会は読取りAuthorityに限定し、Task変更や判断発行の権限を暗黙に与えない。 |
| Visibility | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#表示面と情報の優先順位) | [SPEC-000003](Definitions/SPEC-000003/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000002）「作業（Task）、結果（Result）、次の行動（Next Action）を別の対象として示す」／SPEC事実（SPEC-000003）「正常: ready・running・waiting・blocked・completed・failedを観測根拠付きで区別する／境界: Task識別情報一致／不一致、観測済み／観測不能を分け、別Taskの状態を返さない」／対応: SPECのready・running・waiting・blocked・completed・failedを、UIのTask、Result、Next Actionへ観測根拠付きで分けて示す。別Taskまたは観測不能な状態を混ぜない。 |
| Constraint | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#制約) | [SPEC-000003](Definitions/SPEC-000003/spec_definition.md#制約) | 一致 | UI事実（UI-000002）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000003）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 表示が独自のTask状態を作らず、SPECもUI部品を実行状態の正本にしない。 |

### UI-000002／SPEC-000028

共有Context: UX-000003、IA-000003

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#状態と表示差) | [SPEC-000028](Definitions/SPEC-000028/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000002）「取消要求済み、取消完了、取消結果不明・回復必要を区別し、一般の完了・失敗へ畳まない」／SPEC事実（SPEC-000028）「exactなTaskと試行へ取消を一度だけ要求し、外部作用の終了と終了後資源を別々に観測する。／cancelledまたは取消と競合した既存の完了結果を、対象Identity、観測時点および終了後状態付きで確認できる。」／対応: 取消要求済み・取消完了・取消結果不明を、取消要求・外部作用終了・終了後資源確認の各段階へ対応させる。 |
| Trigger | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000028](Definitions/SPEC-000028/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000002）「主要な操作・判断として取消すを示す」／SPEC事実（SPEC-000028）「実行中または判断待ちのTaskについて、利用者が取消を選ぶ時／事前条件: 対象の依頼識別情報、Task識別情報、試行識別情報、現在世代、現在状態および作用状態を確認できる」／対応: 取消操作はexactなTaskと試行を特定し、取消可能性とAuthorityを確認した時だけ発行する。 |
| Result | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000028](Definitions/SPEC-000028/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000002）「取消後も観測時点、停止理由、必要な判断を行動可能に示す」／SPEC事実（SPEC-000028）「cancelledまたは取消と競合した既存の完了結果を、対象Identity、観測時点および終了後状態付きで確認できる。」／対応: SPECのcancelledまたは競合した既存完了をUIへ返し、終了後資源の確認結果を別に示す。 |
| Failure | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000028](Definitions/SPEC-000028/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000002）「古い観測や一律表示を進捗・完了と誤認させない」／SPEC事実（SPEC-000028）「対象Identity不一致、古い世代、権限不一致、既に確定した結果または作用状態不明では、取消を新規発行しない。」／対応: 取消要求の受理だけを取消完了と表示せず、結果不明や完了競合を隠さない。 |
| Recovery | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#状態と表示差) | [SPEC-000028](Definitions/SPEC-000028/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000002）「Task→現在状態→判断要否→待機・入力・取消・回復の導線へ戻れる」／SPEC事実（SPEC-000028）「終了を確認できない場合は同じRecovery Identityへ未解消義務を結び、取消要求を再発行せず回復または再確認へ戻す。」／対応: 結果不明時は同じTask・試行の終了状態を再観測し、新しい取消やTaskを自動発行しない。 |
| Authority | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#制約) | [SPEC-000028](Definitions/SPEC-000028/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000002）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000028）「対象Taskと試行へ限定した取消権限を持つ主体。実行、回復、清掃または別Taskの権限を含まない」／対応: 取消Capabilityを持つ主体だけが要求でき、UIは対象や世代を置換しない。 |
| Visibility | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#表示面と情報の優先順位) | [SPEC-000028](Definitions/SPEC-000028/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000002）「Request、Attempt、Effect、Result、Recovery Obligation、Settlement Observationを別の対象として示す」／SPEC事実（SPEC-000028）「正常: exactなTaskへの取消要求後、Process終了と終了後資源を観測し、取消完了を返す／境界: Task／試行／世代／取消権限の一致と不一致を分け、別対象へ取消を発行しない／観測不能: 不明を取消完了へ丸めず、取消の重複発行と新規Provider作用を0に保つ」／対応: 取消要求、外部作用の終了、終了後資源、既存完了との競合を別表示する。 |
| Constraint | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#制約) | [SPEC-000028](Definitions/SPEC-000028/spec_definition.md#制約) | 一致 | UI事実（UI-000002）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000028）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。取消を回復、清掃または再試行の代替として扱わない。」／対応: 取消契約を通常の失敗表示へ縮退させず、SPECもUI固有の操作手段を要求しない。 |

### UI-000002／SPEC-000029

共有Context: UX-000003、IA-000002

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#状態と表示差) | [SPEC-000029](Definitions/SPEC-000029/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000002）「入力・判断待ちを実行中、停止、完了、失敗と区別する」／SPEC事実（SPEC-000029）「許可された判断または追加入力をexactな判断点へ一度記録し、同じTaskの再開条件を成立させる。／記録した判断、対象Task、判断点、現在世代および次状態を一意に確認できる。」／対応: 判断待ちを実行中・停止・完了・失敗と分け、判断記録後は同じTaskの再開可能状態へ移す。 |
| Trigger | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000029](Definitions/SPEC-000029/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000002）「主要な操作・判断として判断を返すを示す」／SPEC事実（SPEC-000029）「Taskが特定の人間判断または追加入力を待ち、利用者が回答する時／事前条件: Request、Task、判断点、現在世代、許可された選択肢または入力形式を確認できる」／対応: 判断返却はexactなTask、判断点、現在世代、許可された選択肢が一致する時だけ受理する。 |
| Result | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000029](Definitions/SPEC-000029/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000002）「判断後も同じTaskの現在状態と必要な次行動を示す」／SPEC事実（SPEC-000029）「記録した判断、対象Task、判断点、現在世代および次状態を一意に確認できる。」／対応: 記録した判断、対象Task、判断点、次状態をUIへ返し、別Taskへの適用を防ぐ。 |
| Failure | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#操作とfeedback) | [SPEC-000029](Definitions/SPEC-000029/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000002）「古い観測や一律表示を進捗・完了と誤認させない」／SPEC事実（SPEC-000029）「古い世代、別Task、別判断点、許可外の選択肢、権限不一致または既に処置済みの判断はEffect 0で拒否する。」／対応: 古い世代、別判断点、未許可値はEffect 0で拒否し、待機を解除しない。 |
| Recovery | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#状態と表示差) | [SPEC-000029](Definitions/SPEC-000029/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000002）「Task→現在状態→判断要否→入力→同じTaskの状態確認へ戻れる」／SPEC事実（SPEC-000029）「記録後に再開結果を観測できない場合は、判断を重複記録せず同じTaskの状態照会または回復へ戻す。」／対応: 判断記録後の再開結果を観測できない場合、UIを同じTaskの状態確認へ戻す。SPECどおり判断を重複記録せず、新規Taskを作成しない。 |
| Authority | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#制約) | [SPEC-000029](Definitions/SPEC-000029/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000002）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000029）「その判断点へ結合した人間の決定権限。委任範囲、Provider実行、取消、回復または別判断点の権限を含まない」／対応: 許可された判断主体だけが回答でき、Runtimeは回答内容を生成しない。 |
| Visibility | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#表示面と情報の優先順位) | [SPEC-000029](Definitions/SPEC-000029/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000002）「Task、決定権限、Request、Attempt、Result、Next Actionを別の対象として示す」／SPEC事実（SPEC-000029）「正常: exactな判断点へ許可された判断を記録し、同じTaskを再開可能にする／境界: Task／判断点／世代／決定権限の一致と不一致を分け、別対象へ判断を適用しない／観測不能: 判断記録済みか不明な時に重複記録または新規Task作成を行わない」／対応: UIのTaskと決定権限を、SPECのTask・判断点・世代・決定権限の一致確認へ結合する。記録結果はResult、再開可能になった同じTaskはNext Actionとして示し、別対象へ判断を適用しない。 |
| Constraint | [UI-000002](../04_UI/Definitions/UI-000002/ui_definition.md#制約) | [SPEC-000029](Definitions/SPEC-000029/spec_definition.md#制約) | 一致 | UI事実（UI-000002）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000029）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。判断返却を委任、取消、回復または採用判断へ流用しない。」／対応: UIは判断履歴の正本を持たず、SPECは入力Widgetや通知方式を固定しない。 |

### UI-000003／SPEC-000004

共有Context: UX-000004、UX-000022、IA-000003、IA-000012

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#状態と表示差) | [SPEC-000004](Definitions/SPEC-000004/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000003）「失敗後の作用なし、作用済み、作用不明と、回復要否を区別する」／SPEC事実（SPEC-000004）「同一依頼、外部作用の状態、回復義務、現在権限を照合し、状態確認・回復・再試行を分類する。／作用不明時は新規実行せず、同じ回復対象の識別情報と許可された次の行動を返す。」／対応: UIの作用なし・作用済み・作用不明はSPECのEffectなし・成立済み・不明へ対応する。回復要否はSPECが分類した状態確認・回復・再試行の次行動として別に示す。 |
| Trigger | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#操作とfeedback) | [SPEC-000004](Definitions/SPEC-000004/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000003）「主要操作として再試行または回復を選ぶ」／SPEC事実（SPEC-000004）「失敗・取消・切断後に継続方法を選ぶ時／事前条件: 同じ依頼、試行、Effect状態、回復義務、現在Grantを照合できる」／対応: UIの再試行または回復の選択は、SPECが事前条件とする同じ依頼、試行、Effect状態、回復義務、現在Grantの照合後に行う。 |
| Result | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#操作とfeedback) | [SPEC-000004](Definitions/SPEC-000004/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000003）「外部作用状態、回復対象の識別情報、終了条件を示す」／SPEC事実（SPEC-000004）「作用不明時は新規実行せず、同じ回復対象の識別情報と許可された次の行動を返す。」／対応: SPECの再試行・回復・停止判定をUIへ理由付き候補として返し、自動実行結果とは扱わない。 |
| Failure | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#操作とfeedback) | [SPEC-000004](Definitions/SPEC-000004/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000003）「結果不明の処理を新規実行して外部作用を二重実行させない」／SPEC事実（SPEC-000004）「古い権限、曖昧な識別情報、作用不明では再発行を拒否する。」／対応: Effect不明やIdentity不一致を再試行可能へ丸めず、新しい作用を発行しない。 |
| Recovery | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#状態と表示差) | [SPEC-000004](Definitions/SPEC-000004/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000003）「失敗→作用状態→同じ依頼の結果→回復処置または再試行へ進める」／SPEC事実（SPEC-000004）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: SPECが返す失敗理由と安全な戻り先を、UIの失敗→作用状態→同じ依頼の結果→回復処置または再試行の導線へ接続する。本SPEC固有の回復経路は追加しない。 |
| Authority | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#制約) | [SPEC-000004](Definitions/SPEC-000004/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000003）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000004）「回復または再試行を選ぶ決定権限者。分類結果だけではEffectを発行しない」／対応: 利用者は候補を選ぶだけで、UIやRuntimeが未確認Effectの再実行権限を生成しない。 |
| Visibility | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#表示面と情報の優先順位) | [SPEC-000004](Definitions/SPEC-000004/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000003）「Request、Attempt、Effect、Result、Recovery Obligation、Recovery Actionを別の対象として示す」／SPEC事実（SPEC-000004）「正常: 作用不明時は新規実行せず、同じ回復対象の識別情報と許可された次の行動を返す／境界: Effectなし／成立済み／不明、回復Identity一致／曖昧を分け、不明時に再実行しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「本SPECは次の行動を分類する。実際の回復Effectは別のCapability取得後に限る」と矛盾する結果を返さない」／対応: UIはRequest、Attempt、Effect、Result、Recovery Obligation、Recovery Actionを分け、SPECが区別するEffectなし・成立済み・不明と回復Identity一致・曖昧を示す。 |
| Constraint | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#制約) | [SPEC-000004](Definitions/SPEC-000004/spec_definition.md#制約) | 一致 | UI事実（UI-000003）「表示の都合で状態、根拠、対象範囲または開示境界を弱めない」／SPEC事実（SPEC-000004）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 回復判断を単一のretryボタンへ縮退させず、SPECもUI実装から安全性を推定しない。 |

### UI-000003／SPEC-000005

共有Context: UX-000022、IA-000003、IA-000012

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#状態と表示差) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000003）「残存の存在、不存在、観測不能と、回復可能、清掃可能を区別する」／SPEC事実（SPEC-000005）「回復義務と清掃処置を同じ識別情報へ結合し、処置後に不存在または安全な終了を再観測する。／処置の発行だけで完了せず、終了後確認によって義務を解消する。」／対応: 存在・不存在・観測不能は残存の観測状態、回復可能・清掃可能は処置可否の独立軸である。SPECの処置後再観測は存在軸を更新し、回復義務の解消は終了後確認で判断する。 |
| Trigger | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#操作とfeedback) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000003）「主要操作として残存資源を清掃する」／SPEC事実（SPEC-000005）「回復または清掃可能と分類された残存を処置する時／事前条件: exact Recovery Identity、清掃可能判定、対象Rootを確認できる」／対応: UIの残存資源清掃は、SPECのexact Recovery Identity、清掃可能判定、対象Rootが確認できる場合に限る。正本にない所有者・参照状態を追加条件にしない。 |
| Result | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#操作とfeedback) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000003）「残存、観測不能、不存在を区別して示す」／SPEC事実（SPEC-000005）「処置の発行だけで完了せず、終了後確認によって義務を解消する。」／対応: 清掃要求ではなく、処置後の不存在または安全な終了確認をUIの完了結果にする。 |
| Failure | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#操作とfeedback) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000003）「名前や経過時間だけで由来不明物を削除させない」／SPEC事実（SPEC-000005）「由来不明、参照中、観測不能は削除せず、義務を保持する。」／対応: 由来不明・参照中・観測不能を削除可能へ丸めず、義務を保持する。 |
| Recovery | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#状態と表示差) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000003）「停止→残存観測→同じRecovery Identity→清掃→不存在確認→義務解消へ進める」／SPEC事実（SPEC-000005）「応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する。」／対応: 未確認または失敗時は同じ残存Identityの観測と回復義務へ戻す。 |
| Authority | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#制約) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000003）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000005）「回復義務に結合した清掃Capabilityを持つ運用者またはRuntime」／対応: 回復義務に結合した清掃Capabilityだけを使用し、UIから任意Path削除権限を発行しない。 |
| Visibility | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#表示面と情報の優先順位) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000003）「Data Item、Retention、Recovery Obligation、Cleanup Evidenceを別の対象として示す」／SPEC事実（SPEC-000005）「正常: 処置の発行だけで完了せず、終了後確認によって義務を解消する／境界: 対象Root／隣接Root、由来確定／不明、終了後確認済み／未確認を分ける／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0」と矛盾する結果を返さない」／対応: 残存Identity、由来、参照状態、清掃処置、終了後確認を別に表示する。 |
| Constraint | [UI-000003](../04_UI/Definitions/UI-000003/ui_definition.md#制約) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#制約) | 一致 | UI事実（UI-000003）「表示の都合で状態、根拠、対象範囲または開示境界を弱めない」／SPEC事実（SPEC-000005）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 名前や経過時間を削除根拠にせず、SPECもFilesystem実装を固定しない。 |

### UI-000004／SPEC-000002

共有Context: UX-000005、IA-000002

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#状態と表示差) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000004）「Task完了／Objective受入／Milestone受入を別にする」／SPEC事実（SPEC-000002）「Task完了、Objective受入、Milestone受入を別の判断として保持する。」／対応: Task完了・Objective受入済み／差戻し／判断待ち・Milestone受入済み／差戻し／判断待ちを別状態として一対一に扱う。 |
| Trigger | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#操作とfeedback) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000004）「Task根拠と受入条件を確認し、Objective／Milestoneを受け入れる・差し戻す・判断待ちにする」／SPEC事実（SPEC-000002）「Task完了からObjective受入判断へ進み、Objective受入済みからMilestone受入判断へ進む」／対応: Task完了後だけObjective判断を、Objective受入後だけMilestone判断を許し、それぞれ根拠と受入条件を要求する。 |
| Result | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#操作とfeedback) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000004）「Task根拠、統合、品質、受入条件、判断主体および三段階の受入状態を分けて示す」／SPEC事実（SPEC-000002）「Task完了、Objective受入、Milestone受入を別の判断として保持する。」／対応: 受入・差戻し・判断待ちを対象Objective／Milestoneへ結合して表示し、下位結果から上位結果を推定しない。 |
| Failure | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#操作とfeedback) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000004）「Task完了やObjective受入だけからMilestone受入を推定しない」／SPEC事実（SPEC-000002）「判断待ちは未完了として保持する。」／対応: 下位完了を上位受入へ推定する要求をEffect 0で止め、判断待ちを未完了として保つ。 |
| Recovery | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#状態と表示差) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000004）「Milestone→目的と受入条件→Task根拠→受入判断」／SPEC事実（SPEC-000002）「Task完了後の受入判断待ちは対応するObjectiveまたはMilestoneの判断へ戻す。」／対応: Objective差戻しは同じObjectiveのTask根拠へ、Milestone差戻しは同じMilestoneのObjective根拠へ戻す。 |
| Authority | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#制約) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000004）「Objectiveを受け入れる・差し戻す・判断待ちにする／Milestoneを受け入れる・差し戻す・判断待ちにする」／SPEC事実（SPEC-000002）「Project運営者がObjective受入およびMilestone受入を判断する。RuntimeはTask完了から上位受入を推定しない」／対応: Project運営者の対象別受入Authorityだけを許し、Runtimeや表示層に受入判断を与えない。 |
| Visibility | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#表示面と情報の優先順位) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000004）「節目、目的、作業、決定権限、受入条件を別の対象として示す」／SPEC事実（SPEC-000002）「完成段階: Task完了、Objective受入、Milestone受入を別の状態・判断として保持し、下位完了から上位受入を推定しない」／対応: Task、Objective、Milestoneごとに根拠、受入条件、判断主体、現在状態を分けて示す。 |
| Constraint | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#制約) | [SPEC-000002](Definitions/SPEC-000002/spec_definition.md#制約) | 一致 | UI事実（UI-000004）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000002）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 委任の提案・受付はUI-000002との組に限定し、受入判断の表示から新しい業務規則を作らない。 |

### UI-000004／SPEC-000006

共有Context: UX-000005、UX-000009、UX-000034、IA-000002、IA-000006、IA-000023

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#状態と表示差) | [SPEC-000006](Definitions/SPEC-000006/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000004）「complete／partial／開示制限（restricted）／stale／競合あり（conflicting）／不明（unknown）を区別する」／SPEC事実（SPEC-000006）「部分成功を完成へ畳まず、Source・Coverage・Freshnessへ戻れる。」／対応: complete・partialはCoverage、staleはFreshness、conflictingはSource間の競合へ対応する。restrictedとunknownはCoverage/Freshnessへ畳まず、UIが別軸として保持する。 |
| Trigger | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#操作とfeedback) | [SPEC-000006](Definitions/SPEC-000006/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000004）「プロジェクトの現在地を根拠と不完全性付きで理解する」／SPEC事実（SPEC-000006）「Projectまたは節目の現在地を照会する時／事前条件: Project IDと許可された情報源を解決できる」／対応: 現在地確認はProject IDと許可されたSourceを解決できる場合だけ開始する。 |
| Result | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#操作とfeedback) | [SPEC-000006](Definitions/SPEC-000006/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000004）「根拠、不完全性、観測時点を同時に示す」／SPEC事実（SPEC-000006）「部分成功を完成へ畳まず、Source・Coverage・Freshnessへ戻れる。」／対応: 部分投影、Source、Coverage、FreshnessをUIの根拠・不完全性・観測時点として返す。 |
| Failure | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#操作とfeedback) | [SPEC-000006](Definitions/SPEC-000006/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000004）「欠測や古い値を完全な現在値と誤認することを避ける」／SPEC事実（SPEC-000006）「競合・欠測・開示制限を正常値で補完しない。」／対応: 欠測・古さ・競合・制限を完全な現在値へ補完しない。 |
| Recovery | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#状態と表示差) | [SPEC-000006](Definitions/SPEC-000006/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000004）「プロジェクト→現在投影→不足・競合→情報源→次の判断へ戻れる」／SPEC事実（SPEC-000006）「失敗理由と安全な戻り先を返す。」／対応: 不完全な投影から不足・競合・Source確認へ戻し、受入判断には流用しない。 |
| Authority | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#制約) | [SPEC-000006](Definitions/SPEC-000006/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000004）「プロジェクトの現在地を根拠と不完全性付きで理解し、UIだけに正本変更権限を持たせない」／SPEC事実（SPEC-000006）「Project情報を閲覧できる主体。投影は正本変更Authorityを持たない」／対応: Project情報の読取りAuthorityだけを使い、投影から正本変更や受入権限を発行しない。 |
| Visibility | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#表示面と情報の優先順位) | [SPEC-000006](Definitions/SPEC-000006/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000004）「プロジェクト、リポジトリ、読取り投影、対象範囲を別の対象として示す」／SPEC事実（SPEC-000006）「正常: 部分成功を完成へ畳まず、Source・Coverage・Freshnessへ戻れる／境界: Project一致／不一致、完全／欠測／古い／競合を分け、別Projectの情報を混ぜない」／対応: UIのProject・Repository・Projection・Coverageを、SPECのProject一致、Source、Coverage、Freshnessの確認へ接続する。別Projectの情報を混ぜず、正本にない非開示規則は追加しない。 |
| Constraint | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#制約) | [SPEC-000006](Definitions/SPEC-000006/spec_definition.md#制約) | 一致 | UI事実（UI-000004）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000006）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 三段階受入はSPEC-000002との組へ限定し、投影UIへ混ぜない。 |

### UI-000004／SPEC-000007

共有Context: UX-000015、IA-000006

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#状態と表示差) | [SPEC-000007](Definitions/SPEC-000007/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000004）「complete／partial／開示制限（restricted）／stale／競合あり（conflicting）」／SPEC事実（SPEC-000007）「Projectごとの網羅範囲、観測時点、重要差、根拠を保った比較結果を返す。／比較不能な項目を単一Scoreへ丸めず、掘り下げ可能な根拠を示す。」／対応: UIのcomplete・partial・restricted・stale・conflictingは各Projectの投影状態、SPECの網羅範囲・観測時点・重要差・根拠は比較結果の軸である。比較時も両軸を独立して保持する。 |
| Trigger | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#操作とfeedback) | [SPEC-000007](Definitions/SPEC-000007/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000004）「複数プロジェクトを根拠付きで比較する」／SPEC事実（SPEC-000007）「許可された複数Projectを比較する時／事前条件: 比較対象Projectごとの閲覧許可とCoverageを確認できる」／対応: 比較は閲覧可能な複数Projectと各Coverageを確認できる場合だけ開始する。 |
| Result | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#操作とfeedback) | [SPEC-000007](Definitions/SPEC-000007/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000004）「比較値から根拠・古さ・不足へ戻れる」／SPEC事実（SPEC-000007）「比較不能な項目を単一Scoreへ丸めず、掘り下げ可能な根拠を示す。」／対応: 重要差と根拠をProject別に返し、比較不能項目を単一Scoreへ丸めない。 |
| Failure | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#操作とfeedback) | [SPEC-000007](Definitions/SPEC-000007/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000004）「単一Scoreや欠測した集計で健全性を断定する」／SPEC事実（SPEC-000007）「非開示Projectの存在を漏らさず、異なるCoverageを同等と扱わない。」／対応: Coverage差や非開示を健全性差と誤認させず、非開示Projectの存在も漏らさない。 |
| Recovery | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#状態と表示差) | [SPEC-000007](Definitions/SPEC-000007/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000004）「Portfolio→差→対象範囲（Coverage）→Project→情報源（Source）」／SPEC事実（SPEC-000007）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 比較不能時は対象Project、Coverage、Sourceの確認へ戻す。 |
| Authority | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#制約) | [SPEC-000007](Definitions/SPEC-000007/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000004）「複数プロジェクトを根拠付きで比較する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000007）「各Projectを閲覧できる主体。比較から優先順位の決定を自動発行しない」／対応: 各Projectの読取りAuthorityだけを使い、比較から優先順位を自動決定しない。 |
| Visibility | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#表示面と情報の優先順位) | [SPEC-000007](Definitions/SPEC-000007/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000004）「プロジェクト（Project）: 論理的な案件・活動／リポジトリ（Repository）: Projectの一部を所有する正本境界／結合情報（Binding）: Repositoryと検証済みRootの結合／プロジェクト項目: リポジトリが正本として所有する文書その他の項目／読取り投影（Projection）: 正本から導出した読取りView／対象範囲（Coverage）: 投影が扱えた範囲」／SPEC事実（SPEC-000007）「正常: 比較不能な項目を単一Scoreへ丸めず、掘り下げ可能な根拠を示す／境界: 閲覧可能／非開示、Coverage同等／相違を分け、非開示Projectの存在を漏らさない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「読取り投影だけを返し、非開示Projectを探索・変更しない」と矛盾する結果を返さない」／対応: 値だけでなくCoverage、観測時点、根拠、比較不能理由を並べる。 |
| Constraint | [UI-000004](../04_UI/Definitions/UI-000004/ui_definition.md#制約) | [SPEC-000007](Definitions/SPEC-000007/spec_definition.md#制約) | 一致 | UI事実（UI-000004）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000007）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: Project比較とObjective／Milestone受入判断を分離し、表示から意思決定を自動発行しない。 |

### UI-000005／SPEC-000008

共有Context: UX-000006、IA-000004

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#状態と表示差) | [SPEC-000008](Definitions/SPEC-000008/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000005）「観測済み（observed）／未観測（not_observed）／不明（unknown）。評価は事実と別」／SPEC事実（SPEC-000008）「利用可能な実行記録から観測事実、未観測、評価、改善候補、出所、観測時点を区別して返す。／評価から元の観測へ戻れ、異なる実行主体の記録を意味を変えずに比較できる。」／対応: observed・not_observed・unknownは観測状態であり、Assessmentは別軸である。SPECが返す観測事実・未観測と評価をUIで混同せず、評価から元の観測へ戻れるようにする。 |
| Trigger | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#操作とfeedback) | [SPEC-000008](Definitions/SPEC-000008/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000005）「実行事実を出所と観測時点付きで比較する」／SPEC事実（SPEC-000008）「実行結果を振り返る時／事前条件: 取得対象とする実行、情報源、観測時点を確認できる」／対応: 診断は対象実行と観測範囲を特定できる場合だけ開始する。 |
| Result | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#操作とfeedback) | [SPEC-000008](Definitions/SPEC-000008/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000005）「出所・時点・観測状態を保持する」／SPEC事実（SPEC-000008）「評価から元の観測へ戻れ、異なる実行主体の記録を意味を変えずに比較できる。」／対応: 取得した事実、評価、観測時点、対象範囲をUIで別項目として返す。 |
| Failure | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#操作とfeedback) | [SPEC-000008](Definitions/SPEC-000008/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000005）「未観測を0または正常へ畳む」／SPEC事実（SPEC-000008）「欠測を正常値へ補完せず、評価を観測事実として返さない。」／対応: UIの未観測とSPECの欠測を0または正常へ補完しない。評価は観測事実とは別に返し、正本にない評価不能状態は追加しない。 |
| Recovery | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#状態と表示差) | [SPEC-000008](Definitions/SPEC-000008/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000005）「実行→観測→根拠→評価→改善候補」／SPEC事実（SPEC-000008）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 不足時は同じ実行の観測Sourceまたは評価根拠へ戻す。 |
| Authority | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#制約) | [SPEC-000008](Definitions/SPEC-000008/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000005）「実行事実を出所と観測時点付きで比較する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000008）「実行記録を閲覧できる主体。評価の閲覧は評価採用Authorityを含まない」／対応: 診断は読取りに限定し、観測のために実行作用を再発行しない。 |
| Visibility | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#表示面と情報の優先順位) | [SPEC-000008](Definitions/SPEC-000008/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000005）「実行（Execution）: 一回の実行／観測（Observation）: 観測した値と観測状態／情報源（Source）: 観測元／評価（Assessment）: 事実に対する評価／改善候補（Improvement Candidate）: 改善候補」／SPEC事実（SPEC-000008）「正常: 評価から元の観測へ戻れ、異なる実行主体の記録を意味を変えずに比較できる／境界: 観測済み／未観測／不明、事実／評価を分け、欠測を正常値へ補完しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「読取り専用。実行記録、対象Task、Providerを変更しない」と矛盾する結果を返さない」／対応: UIのExecution・Observation・Source・Assessment・Improvement Candidateを、SPECの観測済み／未観測／不明と事実／評価の区別に沿って示す。正本にない推定軸は追加しない。 |
| Constraint | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#制約) | [SPEC-000008](Definitions/SPEC-000008/spec_definition.md#制約) | 一致 | UI事実（UI-000005）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000008）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: UIの診断表示をEvidence正本にせず、SPECも収集実装を固定しない。 |

### UI-000005／SPEC-000009

共有Context: UX-000008、IA-000020

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#状態と表示差) | [SPEC-000009](Definitions/SPEC-000009/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000005）「各境界の利用可能（available）／停止（blocked）／不明（unknown）。全体停止と分ける」／SPEC事実（SPEC-000009）「認証・起動・実行・取消・結果搬送・回復の観測点を相関し、故障位置と残る利用可能範囲を返す。／原因未確定と確定済みを分け、Providerごとの差を保持する。」／対応: SPECが返す各故障位置と残る利用可能範囲を、UIでは対象境界ごとのavailable／blockedとして示す。原因未確定はunknownとして保持し、一境界のblockedを全体停止へ広げない。 |
| Trigger | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#操作とfeedback) | [SPEC-000009](Definitions/SPEC-000009/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000005）「故障した境界と影響する能力を特定する」／SPEC事実（SPEC-000009）「AI実行環境の処理が停止または失敗した時／事前条件: 診断対象、境界ごとのCorrelation ID、許可されたProbeを確認できる」／対応: 診断は対象境界と必要能力を特定してから実行する。 |
| Result | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#操作とfeedback) | [SPEC-000009](Definitions/SPEC-000009/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000005）「失敗した場所・影響範囲・利用可能性を分ける」／SPEC事実（SPEC-000009）「原因未確定と確定済みを分け、Providerごとの差を保持する。」／対応: SPECの原因未確定／確定済みとProviderごとの差を、UIの失敗場所・影響範囲・利用可能性へ結合して返す。正本にない代替可否は結果へ追加しない。 |
| Failure | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#操作とfeedback) | [SPEC-000009](Definitions/SPEC-000009/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000005）「一律の失敗表示で無関係な能力まで停止する」／SPEC事実（SPEC-000009）「一つの失敗から全機能停止や原因を断定しない。」／対応: 一部境界の成功から実行基盤全体の正常を推定しない。 |
| Recovery | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#状態と表示差) | [SPEC-000009](Definitions/SPEC-000009/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000005）「故障→境界→影響する能力→継続可能範囲→回復」／SPEC事実（SPEC-000009）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: SPECが返す失敗理由と安全な戻り先を、UIの故障→境界→影響する能力→継続可能範囲→回復の導線へ接続する。再観測・代替・停止の新しい入口は定義しない。 |
| Authority | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#制約) | [SPEC-000009](Definitions/SPEC-000009/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000005）「故障した境界と影響する能力を特定する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000009）「運用診断Capability。Provider Task、修復、再起動のAuthorityは含まない」／対応: 診断Capabilityだけを用い、UIから修復や再起動権限を暗黙発行しない。 |
| Visibility | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#表示面と情報の優先順位) | [SPEC-000009](Definitions/SPEC-000009/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000005）「実行基盤: AIによる仕事を成立させる外部環境／境界: 認証、起動、取消、結果取得、回復のどこを確認したか／故障: 成立しなかった境界と観測根拠／利用可能能力: 故障後も続けられる仕事／回復経路: 故障した境界を安全に戻す方法」／SPEC事実（SPEC-000009）「正常: 原因未確定と確定済みを分け、Providerごとの差を保持する／境界: 診断対象内／対象外、原因確定／未確定を分け、診断から修復Effectを発行しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「許可された小規模Probeだけを実行し、Provider仕事や修復Effectを発行しない」と矛盾する結果を返さない」／対応: 境界名、能力、診断結果、観測不能、影響範囲を別に示す。 |
| Constraint | [UI-000005](../04_UI/Definitions/UI-000005/ui_definition.md#制約) | [SPEC-000009](Definitions/SPEC-000009/spec_definition.md#制約) | 一致 | UI事実（UI-000005）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000009）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 特定Platformの状態名を全環境へ一般化せず、診断と修復を分離する。 |

### UI-000006／SPEC-000010

共有Context: UX-000010、UX-000011、UX-000034、IA-000006、IA-000007

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#状態と表示差) | [SPEC-000010](Definitions/SPEC-000010/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000006）「確認済み（verified）／未確認（unverified）／曖昧（ambiguous）／利用不能（unavailable）／手元で利用可能（local available）／横断情報源を利用不能（cross-source unavailable）でも継続可能」／SPEC事実（SPEC-000010）「検証済みRepository Root、Repository ID、Project ID、Binding、現在改訂版を区別して対象を解決する。／横断機能やCommit済み状態がなくてもRepository-local作業を開始できる。」／対応: verified・unverified・ambiguous・unavailableはBinding解決の状態である。local available／cross-source unavailableでも継続可能はRepository-local作業可否の別軸であり、Binding状態へ畳まない。 |
| Trigger | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#操作とfeedback) | [SPEC-000010](Definitions/SPEC-000010/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000006）「現在リポジトリだけで日常作業を完結する／プロジェクト・リポジトリ・基点フォルダを区別して対象を確認する」／SPEC事実（SPEC-000010）「手元のRepositoryで作業を開始し対象を選ぶ時／事前条件: 開始PathからRepository境界を一意に検証できる」／対応: 対象選択はRepository IdentityとRoot候補を検証できる時だけ確定する。 |
| Result | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#操作とfeedback) | [SPEC-000010](Definitions/SPEC-000010/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000006）「手元を既定にし横断を任意に保つ／各識別情報と物理基点フォルダの結合を明示する」／SPEC事実（SPEC-000010）「横断機能やCommit済み状態がなくてもRepository-local作業を開始できる。」／対応: 一意なBinding、曖昧候補、拒否理由をUIへ返す。 |
| Failure | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#操作とfeedback) | [SPEC-000010](Definitions/SPEC-000010/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000006）「共有Server未設定で手元作業まで止まる／同名や近いパスを同じ対象と誤認する」／SPEC事実（SPEC-000010）「名前やPath類似から別Repositoryを選ばず、曖昧時はEffect 0で停止する。」／対応: 最寄りDirectoryや同名FolderだけでRepository Rootを推定しない。 |
| Recovery | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#状態と表示差) | [SPEC-000010](Definitions/SPEC-000010/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000006）「Project→Repository→Binding→検証済みRoot／Repository→手元の正本→作業、必要時だけ横断表示」／SPEC事実（SPEC-000010）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 曖昧時は候補の確認またはBinding設定へ戻し、別RepositoryへEffectを出さない。 |
| Authority | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#制約) | [SPEC-000010](Definitions/SPEC-000010/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000006）「現在リポジトリだけで日常作業を完結する／プロジェクト・リポジトリ・基点フォルダを区別して対象を確認する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000010）「現在Repositoryで作業する主体。別RepositoryへのAuthorityは発行しない」／対応: 検証済みBindingの範囲だけを利用し、UIからFilesystem権限を拡張しない。 |
| Visibility | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#表示面と情報の優先順位) | [SPEC-000010](Definitions/SPEC-000010/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000006）「プロジェクト（Project）: 論理的な案件・活動／リポジトリ（Repository）: Projectの一部を所有する正本境界／結合情報（Binding）: Repositoryと検証済みRootの結合／プロジェクト項目: リポジトリが正本として所有する文書その他の項目／読取り投影（Projection）: 正本から導出した読取りView／対象範囲（Coverage）: 投影が扱えた範囲／手元の情報（Local Context）: 現在Repositoryが所有する正本／手元の作業（Local Work）: 手元で開始・完了できる仕事／リポジトリ横断情報源（Cross-repository Source）: 横断表示から得る追加情報／履歴管理能力（Version Control Capability）: 履歴を扱う差替可能な能力」／SPEC事実（SPEC-000010）「正常: 横断機能やCommit済み状態がなくてもRepository-local作業を開始できる／境界: 検証済みRoot／隣接Root、Binding一意／曖昧を分け、別Repositoryを選ばない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「対象解決は読取り専用で、Repository・worktree・Git状態を変更しない」と矛盾する結果を返さない」／対応: Repository ID、Root、Binding状態、境界違反を表示する。 |
| Constraint | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#制約) | [SPEC-000010](Definitions/SPEC-000010/spec_definition.md#制約) | 一致 | UI事実（UI-000006）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000010）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: Path表示をIdentityの代替にせず、解決方式を特定UIへ固定しない。 |

### UI-000006／SPEC-000031

共有Context: UX-000034、IA-000007

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#状態と表示差) | [SPEC-000031](Definitions/SPEC-000031/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000006）「Staged／Unstaged／Untracked／Conflict、Commit作成済み／Push受理／Push拒否／結果不明」／SPEC事実（SPEC-000031）「Staged、Unstaged、Untracked、Conflictを区別する。」／対応: 作業差分、Local Commit、Push結果を別状態として表示する。 |
| Trigger | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#操作とfeedback) | [SPEC-000031](Definitions/SPEC-000031/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000006）「利用者が共有する差分を選び、Stage、Commit、Pushを順に実行する」／SPEC事実（SPEC-000031）「利用者が作業差分を確認して共有を選ぶ時」／対応: 利用者が対象を選んだ時だけ変更公開を開始する。 |
| Result | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#操作とfeedback) | [SPEC-000031](Definitions/SPEC-000031/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000006）「Remote、Branch、送信Commit、各Effectの結果を別々に示す」／SPEC事実（SPEC-000031）「Commit作成とRemote反映を同一視しない。」／対応: LocalとRemoteの各Effectを同じ完了へ畳まず示す。 |
| Failure | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#操作とfeedback) | [SPEC-000031](Definitions/SPEC-000031/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000006）「Conflict、Push拒否、認証失敗、通信断、結果不明を成功へ畳む」／SPEC事実（SPEC-000031）「失敗: Conflict、無効な差分選択、Commit失敗、Push拒否、認証失敗、Remote結果不明。」／対応: 誤対象へ送らず、失敗段階と結果不明を保つ。 |
| Recovery | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#状態と表示差) | [SPEC-000031](Definitions/SPEC-000031/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000006）「既知のTreeとCommitを保ち、再観測先と次の選択を示す」／SPEC事実（SPEC-000031）「既知のTreeとCommitを保持し、再観測後に利用者が再試行または別入口を選べるようにする。」／対応: 同じ対象を再観測し、自動再送せず人間の選択へ戻す。 |
| Authority | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#制約) | [SPEC-000031](Definitions/SPEC-000031/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000006）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000031）「Stage、Unstage、Commit、Pushは人間の選択に基づく。Pushは送信対象の明示確認を必要とする」／対応: UIは確認結果を渡すだけでAuthorityを拡張しない。 |
| Visibility | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#表示面と情報の優先順位) | [SPEC-000031](Definitions/SPEC-000031/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000006）「外部共有対象: Push前に確認するRemote、Branch、Commit集合」／SPEC事実（SPEC-000031）「境界: 空変更、Untracked、Conflict、Upstreamなし、Remote差分ありを区別する」／対応: 送信前後に対象と状態差を確認できる。 |
| Constraint | [UI-000006](../04_UI/Definitions/UI-000006/ui_definition.md#制約) | [SPEC-000031](Definitions/SPEC-000031/spec_definition.md#制約) | 一致 | UI事実（UI-000006）「Force Push、Branch作成、Merge、RebaseおよびRemote設定管理を暗黙に追加せず、履歴管理実装をGit CLIへ固定しない。」／SPEC事実（SPEC-000031）「Force Push、Branch作成、Merge、RebaseおよびRemote設定管理は対象外とする。」／対応: 対象外操作をUIから暗黙に追加せず、実装境界も固定しない。 |

### UI-000007／SPEC-000011

共有Context: UX-000012、IA-000008、IA-000023

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000007](../04_UI/Definitions/UI-000007/ui_definition.md#状態と表示差) | [SPEC-000011](Definitions/SPEC-000011/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000007）「受付前／受付済み／作用前失敗／作用後失敗／結果あり」／SPEC事実（SPEC-000011）「通信方式を公開Application契約へ変換し、同じ入力・状態・結果・失敗分類を返す。／入口の違いでAuthorityや結果の意味が変わらない。」／対応: 受付前・受付済み・作用前失敗・作用後失敗・結果ありを、入口共通のApplication結果へ対応させる。 |
| Trigger | [UI-000007](../04_UI/Definitions/UI-000007/ui_definition.md#操作とfeedback) | [SPEC-000011](Definitions/SPEC-000011/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000007）「通信方式を変えても同じ公開契約・入力・権限判断で操作する」／SPEC事実（SPEC-000011）「stdio MCPまたはlocalhost HTTPから同じ仕事を依頼する時／事前条件: 公開Application契約へ適合する入力と利用可能なTransportがある」／対応: 依頼は各入口で同じ入力検証とAuthority確認を通過した時だけ受付ける。 |
| Result | [UI-000007](../04_UI/Definitions/UI-000007/ui_definition.md#操作とfeedback) | [SPEC-000011](Definitions/SPEC-000011/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000007）「公開契約・入力・権限判断・状態・結果を通信方式間で一致させる」／SPEC事実（SPEC-000011）「入口の違いでAuthorityや結果の意味が変わらない。」／対応: CLI・MCP・HTTP等の入口差を除き、同じ状態・結果・失敗分類を返す。 |
| Failure | [UI-000007](../04_UI/Definitions/UI-000007/ui_definition.md#操作とfeedback) | [SPEC-000011](Definitions/SPEC-000011/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000007）「通信方式によって入力・権限判断・状態・結果の意味が変わる」／SPEC事実（SPEC-000011）「Transport固有値を意味契約へ混入せず、未対応入口を成立済みと表示しない。」／対応: Transport成功をApplication成功へ、Transport失敗をEffect 0へ推定しない。 |
| Recovery | [UI-000007](../04_UI/Definitions/UI-000007/ui_definition.md#状態と表示差) | [SPEC-000011](Definitions/SPEC-000011/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000007）「入口→同じ公開要求→Runtime→同じ結果」／SPEC事実（SPEC-000011）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: SPECが返す失敗理由と安全な戻り先を、UIの入口→同じ公開要求→Runtime→同じ結果の導線へ接続する。本SPEC固有の状態確認または回復経路は追加しない。 |
| Authority | [UI-000007](../04_UI/Definitions/UI-000007/ui_definition.md#制約) | [SPEC-000011](Definitions/SPEC-000011/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000007）「通信方式を変えても同じ公開契約・入力・権限判断で操作する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000011）「呼出し元の既存Authorityだけを搬送する。TransportはAuthorityを追加しない」／対応: TransportはApplication Authorityを増減せず、公開契約が許す操作だけを搬送する。 |
| Visibility | [UI-000007](../04_UI/Definitions/UI-000007/ui_definition.md#表示面と情報の優先順位) | [SPEC-000011](Definitions/SPEC-000011/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000007）「公開依頼（Public Request）: 外部Actorの意図／公開契約（Public Contract）: 入力と結果の意味／通信手段（Transport）: 意味を運ぶ通信方式／作用状態（Effect State）: 作用発行の有無／公開結果（Public Result）: 利用者へ返る結果」／SPEC事実（SPEC-000011）「正常: 入口の違いでAuthorityや結果の意味が変わらない／境界: 対応Transport／未対応Transport、同義入力／不正入力を分け、入口固有値で意味を変えない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「Transport自体は意味を変更しない。下流Effectは同じApplication契約で制御する」と矛盾する結果を返さない」／対応: 入口名より対象・状態・Effect既知性・結果を優先表示する。 |
| Constraint | [UI-000007](../04_UI/Definitions/UI-000007/ui_definition.md#制約) | [SPEC-000011](Definitions/SPEC-000011/spec_definition.md#制約) | 一致 | UI事実（UI-000007）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000011）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: Transport固有形式を公開Application契約の意味へ持ち込まない。 |

### UI-000008／SPEC-000012

共有Context: UX-000013、UX-000035、IA-000009

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md#状態と表示差) | [SPEC-000012](Definitions/SPEC-000012/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000008）「不明や非開示を不存在・空一覧・処置成功へ読み替えない。」／SPEC事実（SPEC-000012）「確認不能を空・不存在・許可に変えない。」／対応: 確認できなかった状態を取得済みの結果として扱わない。 |
| Trigger | [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md#操作とfeedback) | [SPEC-000012](Definitions/SPEC-000012/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000008）「現在の管理権限または対象を確認できないときは、処置を開始しない。」／SPEC事実（SPEC-000012）「本人の通常セッションと短命の管理セッション」／対応: 通常接続だけで管理処置を開始しない。 |
| Result | [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md#操作とfeedback) | [SPEC-000012](Definitions/SPEC-000012/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000008）「対象の登録がなくなったことと維持されるもの」／SPEC事実（SPEC-000012）「別の登録、リポジトリ本体およびプロダクトデータを保持する」／対応: 登録解除の結果をデータ削除として表示しない。 |
| Failure | [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md#操作とfeedback) | [SPEC-000012](Definitions/SPEC-000012/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000008）「競合や結果未確認、判明済みの処置、現在状態の確認先」／SPEC事実（SPEC-000012）「処置後の障害では既知の処置と元の回復参照を保持し」／対応: 確認済みの事実を失敗で捨てず、結果不明を成功や無処置へ変えない。 |
| Recovery | [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md#状態と表示差) | [SPEC-000012](Definitions/SPEC-000012/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000008）「次に確認すべき対象が分かるようにする。」／SPEC事実（SPEC-000012）「現在値の再確認を要する。」／対応: 状態を確認してから次へ進み、不明結果で別操作を自動開始しない。 |
| Authority | [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md#制約) | [SPEC-000012](Definitions/SPEC-000012/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000008）「管理能力は内容閲覧権限ではない。」／SPEC事実（SPEC-000012）「Gitホスト上の本人の現在の読み取り／書き込み権限」／対応: 操作の権限を用途ごとに確認し、管理の許可から内容を開示しない。 |
| Visibility | [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md#表示面と情報の優先順位) | [SPEC-000012](Definitions/SPEC-000012/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000008）「その存在・名前・件数を表示しない。」／SPEC事実（SPEC-000012）「状態や識別子を非許可の主体へ開示しない。」／対応: 非許可の対象を理由や件数からも知らせない。 |
| Constraint | [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md#制約) | [SPEC-000012](Definitions/SPEC-000012/spec_definition.md#制約) | 一致 | UI事実（UI-000008）「単体の利用に共有ログインを要求しない。」／SPEC事実（SPEC-000012）「単体のリポジトリ利用には共有ログインを要求しない。」／対応: 共有の本人確認・通常管理を単体へ波及させない。 |

### UI-000009／SPEC-000013

共有Context: UX-000014、UX-000033、IA-000010

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000009](../04_UI/Definitions/UI-000009/ui_definition.md#状態と表示差) | [SPEC-000013](Definitions/SPEC-000013/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000009）「継続／終了／撤回／訂正、削除候補／確認待ち／削除済み、完了／部分成功／競合／不明」／SPEC事実（SPEC-000013）「Topicの現在状態とMeetingの時点記録を区別し、入口を変えても同じLifecycleと終了後状態を返す。」／対応: 履歴Lifecycle、削除Lifecycle、操作結果を別軸で示す。 |
| Trigger | [UI-000009](../04_UI/Definitions/UI-000009/ui_definition.md#操作とfeedback) | [SPEC-000013](Definitions/SPEC-000013/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000009）「登録する／編集する／一覧・取得する／終了・訂正する」／SPEC事実（SPEC-000013）「Topic／Meetingの登録・変更・参照・終了・訂正・削除、またはMeeting Outcomeの処置を選ぶ時」／対応: 日常操作とOutcome処置を同じ対象Lifecycleへ接続する。 |
| Result | [UI-000009](../04_UI/Definitions/UI-000009/ui_definition.md#操作とfeedback) | [SPEC-000013](Definitions/SPEC-000013/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000009）「参照元・参照先、失われる内容、Relation処置、復旧可能性を示す」／SPEC事実（SPEC-000013）「Meeting候補を全件処置し、未完了Actionは担当・期限・完了条件・追跡先を確定してMeetingを閉じられる。」／対応: 処置先と削除影響を結果から追跡できる。 |
| Failure | [UI-000009](../04_UI/Definitions/UI-000009/ui_definition.md#操作とfeedback) | [SPEC-000013](Definitions/SPEC-000013/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000009）「正当な履歴、関連対象またはRelation整合性を失う」／SPEC事実（SPEC-000013）「競合改訂版、権限不足、部分更新、Relation不整合、削除結果不明を成功へ畳まない。」／対応: 履歴とRelationを保ち、部分成功を隠さない。 |
| Recovery | [UI-000009](../04_UI/Definitions/UI-000009/ui_definition.md#状態と表示差) | [SPEC-000013](Definitions/SPEC-000013/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000009）「削除時は影響→確認→結果→回復」／SPEC事実（SPEC-000013）「部分成功では本文・Relation・処置結果の既知状態を返し、同じ対象を再観測する。」／対応: 同じ対象とRelationを再観測して次の処置へ戻す。 |
| Authority | [UI-000009](../04_UI/Definitions/UI-000009/ui_definition.md#制約) | [SPEC-000013](Definitions/SPEC-000013/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000009）「確認なしの連鎖削除またはDangling Relationを許さない。」／SPEC事実（SPEC-000013）「通常更新、候補採否、物理削除を分ける。利用者は影響を確認して削除を指示する。確認は利用者側で行い、Serverは確認フラグを要求せず現在の参照を検査する」／対応: 利用者が削除を確認し、Serverは現在の参照を検査する。 |
| Visibility | [UI-000009](../04_UI/Definitions/UI-000009/ui_definition.md#表示面と情報の優先順位) | [SPEC-000013](Definitions/SPEC-000013/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000009）「削除影響: 失われる内容、Relation処置、復旧可能性」／SPEC事実（SPEC-000013）「境界: Topic／Meeting、時点記録／現在状態、終了／撤回／訂正／削除、未完了Action／未処置Outcomeを分ける」／対応: 対象種別、時間、Lifecycle、処置状態を独立表示する。 |
| Constraint | [UI-000009](../04_UI/Definitions/UI-000009/ui_definition.md#制約) | [SPEC-000013](Definitions/SPEC-000013/spec_definition.md#制約) | 一致 | UI事実（UI-000009）「正当な履歴の終了・撤回・訂正と誤登録の物理削除を区別し」／SPEC事実（SPEC-000013）「物理削除では対象以外を連鎖削除しない。」／対応: 終了と削除を混同せず、対象外へEffectを広げない。 |

### UI-000010／SPEC-000014

共有Context: UX-000016、IA-000011

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#状態と表示差) | [SPEC-000014](Definitions/SPEC-000014/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000010）「利用可能（available）／利用不能（unavailable）／未確認（unverified）／停止（blocked）」／SPEC事実（SPEC-000014）「登録能力、利用可否、固定改訂版、配布根拠、必要Authorityを照合して利用候補を返す。／未登録能力を推測せず、版不一致や欠落を明示する。」／対応: available・unavailable・unverified・blockedはTool利用可否の状態である。SPECの登録能力、利用可否、固定改訂版、配布根拠、必要Authorityの照合結果へ対応し、AIモデル選択の状態を混ぜない。 |
| Trigger | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#操作とfeedback) | [SPEC-000014](Definitions/SPEC-000014/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000010）「固定Commitに対応するツール／実行基盤と利用可能性を知る」／SPEC事実（SPEC-000014）「目的に合う標準Toolを選ぶ時／事前条件: Repositoryの固定改訂版、登録済み能力、配布根拠を読める」／対応: Tool解決はRepository manifest、対応契約、実行環境を確認してから行う。 |
| Result | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#操作とfeedback) | [SPEC-000014](Definitions/SPEC-000014/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000010）「Commit・配布集合・Manifest・実行基盤の対応を検証する」／SPEC事実（SPEC-000014）「未登録能力を推測せず、版不一致や欠落を明示する。」／対応: Commit・配布集合・Manifest・実行基盤の対応に版不一致または欠落がある場合、その不一致または欠落をUIへ示す。未登録能力は対応済みとして表示しない。 |
| Failure | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#操作とfeedback) | [SPEC-000014](Definitions/SPEC-000014/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000010）「版不一致・欠落実行基盤・改ざんManifestを対応版と誤認する」／SPEC事実（SPEC-000014）「Tool一覧の閲覧だけで実行Authorityを発行しない。」／対応: 存在するExecutableを適合Toolと推定せず、未確認Toolを自動起動しない。 |
| Recovery | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#状態と表示差) | [SPEC-000014](Definitions/SPEC-000014/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000010）「仕事→必要能力→登録Tool→配布根拠→起動」／SPEC事実（SPEC-000014）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 解決不能時はRepository設定またはTool契約の確認へ戻す。 |
| Authority | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#制約) | [SPEC-000014](Definitions/SPEC-000014/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000010）「固定Commitに対応するツール／実行基盤と利用可能性を知る。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000014）「Tool能力一覧を閲覧する主体。一覧取得はTool実行Authorityを発行しない」／対応: 検証済みRepositoryに許可されたToolだけを選択し、UIが実行資格を生成しない。 |
| Visibility | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#表示面と情報の優先順位) | [SPEC-000014](Definitions/SPEC-000014/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000010）「利用能力（Capability）: Toolが提供する仕事上の能力／利用可否（Availability）: 現在利用可能か／実行権限（Authority）: 実行時に許される作用／配布物（Distribution）: 配布単位／配布目録（Manifest）: 配布内容と根拠／実行環境との結合（Runtime Binding）: 配布と実行環境の結合」／SPEC事実（SPEC-000014）「正常: 未登録能力を推測せず、版不一致や欠落を明示する／境界: 登録済み／未登録能力、改訂版一致／不一致を分け、候補提示から実行Authorityを発行しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「読取り専用で候補を返し、Toolまたは配布物を実行・変更しない」と矛盾する結果を返さない」／対応: Tool名、役割、適合条件、利用可否、入口を表示する。 |
| Constraint | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#制約) | [SPEC-000014](Definitions/SPEC-000014/spec_definition.md#制約) | 一致 | UI事実（UI-000010）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000014）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: ランチャーや配置方式をTool意味契約と混同しない。 |

### UI-000010／SPEC-000015

共有Context: UX-000018、IA-000013

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#状態と表示差) | [SPEC-000015](Definitions/SPEC-000015/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000010）「有効（valid）／無効（invalid）／利用可能（available）／利用不能（unavailable）／選択済み（selected）」／SPEC事実（SPEC-000015）「許可値、利用可能性、用途、費用・品質制約、優先順位を検証し、実効選択と再選定条件を返す。／コード変更なしで構成を更新でき、選択理由と適用範囲を確認できる。」／対応: 構成有効・候補・選択済み・利用不能を、検証済みAIモデル設定と実効選択へ対応させる。 |
| Trigger | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#操作とfeedback) | [SPEC-000015](Definitions/SPEC-000015/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000010）「AIモデル選択を検証可能な構成として更新する」／SPEC事実（SPEC-000015）「AIモデル構成を読込み、更新または選択する時／事前条件: 構成Candidate、許可値、利用可能性、用途、優先順位を確認できる」／対応: 選択は要求特性、利用可能Provider、モデル構成、制約を確認した時だけ行う。 |
| Result | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#操作とfeedback) | [SPEC-000015](Definitions/SPEC-000015/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000010）「構成変更を検証し実効選択を観測可能にする」／SPEC事実（SPEC-000015）「コード変更なしで構成を更新でき、選択理由と適用範囲を確認できる。」／対応: SPECが返す実効Provider・Model、選択理由、適用範囲を、UIで構成変更後の実効選択として示す。正本にないEffortや再選定条件を結果へ追加しない。 |
| Failure | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#操作とfeedback) | [SPEC-000015](Definitions/SPEC-000015/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000010）「未知または非対応のモデルを実行可能と表示する」／SPEC事実（SPEC-000015）「未知モデルや不正構成を暗黙fallbackせず、構成変更を実行許可にしない。」／対応: コード内既定値や未知モデルを黙って選ばず、利用不能を別Model成功へ偽装しない。 |
| Recovery | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#状態と表示差) | [SPEC-000015](Definitions/SPEC-000015/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000010）「設定→検証→利用可能候補→選択→理由・再選定条件」／SPEC事実（SPEC-000015）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 構成不正または利用不能時は設定修正か再選定へ戻す。 |
| Authority | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#制約) | [SPEC-000015](Definitions/SPEC-000015/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000010）「AIモデル選択を検証可能な構成として更新する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000015）「構成管理者が更新を採用し、Runtimeが検証済み構成から選択する」／対応: 利用者／運用者が許可した構成範囲内でRuntimeが選択し、UIはProvider権限を追加しない。 |
| Visibility | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#表示面と情報の優先順位) | [SPEC-000015](Definitions/SPEC-000015/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000010）「AIモデル（Model）: 利用候補のAIモデル／構成（Configuration）: 許可候補と制約／作業上の役割（Task Role）: 実行・確認等の必要役割／利用可否（Availability）: 現在利用可能か／選択結果（Selection）: 今回の実効選択／再選定条件（Fallback Condition）: 再選定する条件」／SPEC事実（SPEC-000015）「正常: コード変更なしで構成を更新でき、選択理由と適用範囲を確認できる／境界: 許可値／未知値、利用可能／利用不能を分け、不正構成を暗黙fallbackしない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「採用時だけ構成を保存する。選択はProvider実行Effectを発行しない」と矛盾する結果を返さない」／対応: 要求属性、候補、実効選択、理由、利用不能を区別して表示する。 |
| Constraint | [UI-000010](../04_UI/Definitions/UI-000010/ui_definition.md#制約) | [SPEC-000015](Definitions/SPEC-000015/spec_definition.md#制約) | 一致 | UI事実（UI-000010）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000015）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: モデル名をコード契約へ固定せず、設定変更と実行結果を分離する。 |

### UI-000011／SPEC-000005

共有Context: UX-000017、UX-000022、IA-000012、IA-000003

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#状態と表示差) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000011）「残存の存在、不存在、観測不能と、回復可能、清掃可能を区別する」／SPEC事実（SPEC-000005）「回復義務と清掃処置を同じ識別情報へ結合し、処置後に不存在または安全な終了を再観測する。／処置の発行だけで完了せず、終了後確認によって義務を解消する。」／対応: 存在・不存在・観測不能は残存の観測状態、回復可能・清掃可能は処置可否の別軸である。SPECの終了後確認で存在軸を更新し、実行時データの保持状態はこの組へ混ぜない。 |
| Trigger | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#操作とfeedback) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000011）「保持内容を確認して清掃するか保留する」／SPEC事実（SPEC-000005）「回復または清掃可能と分類された残存を処置する時／事前条件: exact Recovery Identity、清掃可能判定、対象Rootを確認できる」／対応: 清掃は対象データのOwner、参照状態、保持義務、清掃Capabilityを確認した時だけ行う。 |
| Result | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#操作とfeedback) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000011）「残存、観測不能、不存在を区別して示す」／SPEC事実（SPEC-000005）「処置の発行だけで完了せず、終了後確認によって義務を解消する。」／対応: 処置発行後の終了確認が不存在を示した場合だけUIを不存在へ進める。残存または観測不能ならその状態を保ち、義務解消と表示しない。 |
| Failure | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#操作とfeedback) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000011）「名前や経過時間だけで由来不明物を削除させない」／SPEC事実（SPEC-000005）「由来不明、参照中、観測不能は削除せず、義務を保持する。」／対応: 由来不明・参照中・観測不能なデータを一時物として削除しない。 |
| Recovery | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#状態と表示差) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000011）「同じRecovery Identityで清掃し、不存在確認後に義務を解消する」／SPEC事実（SPEC-000005）「応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する。」／対応: 未完了時は同じ残存Identityと回復義務へ戻す。 |
| Authority | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#制約) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000011）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000005）「回復義務に結合した清掃Capabilityを持つ運用者またはRuntime」／対応: 対象領域のOwnerに限定した清掃Capabilityだけを使う。 |
| Visibility | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#表示面と情報の優先順位) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000011）「Recovery Obligation、Cleanup Evidence、Settlement Observationを別の対象として示す」／SPEC事実（SPEC-000005）「正常: 処置の発行だけで完了せず、終了後確認によって義務を解消する／境界: 対象Root／隣接Root、由来確定／不明、終了後確認済み／未確認を分ける／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0」と矛盾する結果を返さない」／対応: 保持理由、回復義務、参照状態、清掃可否、終了後確認を示す。 |
| Constraint | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#制約) | [SPEC-000005](Definitions/SPEC-000005/spec_definition.md#制約) | 一致 | UI事実（UI-000011）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000005）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: データ分類をFolder名だけで決めず、清掃契約を任意削除へ一般化しない。 |

### UI-000011／SPEC-000016

共有Context: UX-000017、UX-000022、IA-000012、IA-000003

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#状態と表示差) | [SPEC-000016](Definitions/SPEC-000016/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000011）「一時、保持必要、回復必要、清掃可能、不明を区別する」／SPEC事実（SPEC-000016）「検証済みRoot、所有者、用途、耐久性、保持期限、回復要否に従って書込みと処置を制御する。／Repository-localとOS管理領域を混同せず、終了時に残存義務を確認できる。」／対応: UIの一時・保持必要・回復必要・清掃可能・不明を、SPECの用途・耐久性・保持期限・回復要否・残存義務の軸へ対応させる。正本にない候補状態は追加しない。 |
| Trigger | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#操作とfeedback) | [SPEC-000016](Definitions/SPEC-000016/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000011）「実行時データの保持内容を見て、清掃または保留を選ぶ」／SPEC事実（SPEC-000016）「実行時データを作成・保持・清掃する時／事前条件: 検証済みRuntime Root、用途、所有者、耐久性、保持・清掃条件を確認できる」／対応: UIの保持・清掃判断は、SPECが事前条件とする検証済みRuntime Root、用途、所有者、耐久性、保持・清掃条件を対象にする。Repository Rootへ読み替えない。 |
| Result | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#操作とfeedback) | [SPEC-000016](Definitions/SPEC-000016/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000011）「用途別領域と保持・清掃条件を示す」／SPEC事実（SPEC-000016）「Repository-localとOS管理領域を混同せず、終了時に残存義務を確認できる。」／対応: 配置先、Owner、保持期限、cleanup条件をUIへ返す。 |
| Failure | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#操作とfeedback) | [SPEC-000016](Definitions/SPEC-000016/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000011）「subdirectoryや別基点へ同名の実行時データを作らせない」／SPEC事実（SPEC-000016）「用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。」／対応: UIのsubdirectoryや別基点への同名データ作成禁止と、SPECの用途不明直下書込み・時間だけの削除・別Repository波及の拒否を対応させる。tmpへの配置規則は追加しない。 |
| Recovery | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#状態と表示差) | [SPEC-000016](Definitions/SPEC-000016/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000011）「作業→データ用途→保持判断→清掃→不存在確認へ進める」／SPEC事実（SPEC-000016）「応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する。」／対応: 分類不能時は領域Ownerの確認へ戻し、勝手に移動・削除しない。 |
| Authority | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#制約) | [SPEC-000016](Definitions/SPEC-000016/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000011）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000016）「各領域Ownerに限定した書込みCapability。別用途・別Repositoryへ転用しない」／対応: 各領域Ownerの書込みCapabilityだけを使い、別Repositoryや別用途へ転用しない。 |
| Visibility | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#表示面と情報の優先順位) | [SPEC-000016](Definitions/SPEC-000016/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000011）「Runtime Root、Data Item、Durability、Retention、Cleanup Evidenceを別の対象として示す」／SPEC事実（SPEC-000016）「正常: Repository-localとOS管理領域を混同せず、終了時に残存義務を確認できる／境界: Repository-local／OS管理Root、耐久／一時、参照中／清掃可能を分ける／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する」と矛盾する結果を返さない」／対応: UIのRuntime Root、Data Item、Durability、Retention、Cleanup Evidenceを、SPECのRepository-local／OS管理Root、耐久／一時、参照中／清掃可能の区別に沿って示す。Git管理の新しい表示義務は追加しない。 |
| Constraint | [UI-000011](../04_UI/Definitions/UI-000011/ui_definition.md#制約) | [SPEC-000016](Definitions/SPEC-000016/spec_definition.md#制約) | 一致 | UI事実（UI-000011）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000016）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: UIは実行時データの正本・決定権限・Storeを所有せず、SPECもAPI・Process・保存方式・画面・部品・実装技術をこの契約で確定しない。 |

### UI-000012／SPEC-000017

共有Context: UX-000019、UX-000021、IA-000014、IA-000003

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000012](../04_UI/Definitions/UI-000012/ui_definition.md#状態と表示差) | [SPEC-000017](Definitions/SPEC-000017/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000012）「準備済み（prepared）／送信済み（sent）／受領済み（received）／返却済み（returned）／停止（blocked）／進行中（active）／切断（disconnected）／結果取得可能（result_available）／回復必要（recovery_required）／確定済み（settled）」／SPEC事実（SPEC-000017）「出所付き入力、Task識別情報、試行、結果、現在Grantを結合し、同じ依頼の状態・結果を取得する。／情報搬送と実行、結果生成と結果帰還を別状態として返す。」／対応: prepared・sent・received・returned・disconnected・result_available・recovery_required・settledを、同一Taskの搬送と実行の段階へ対応させる。 |
| Trigger | [UI-000012](../04_UI/Definitions/UI-000012/ui_definition.md#操作とfeedback) | [SPEC-000017](Definitions/SPEC-000017/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000012）「必要な情報だけを出所付きで渡す／切断後に同じ依頼へ戻る」／SPEC事実（SPEC-000017）「Agent間引継ぎまたは切断後の再接続を行う時／事前条件: 同じRequest Identity、入力出所、Attempt、結果、現在Grantを照合できる」／対応: 引継ぎは出所付き入力、Task Identity、現在Grant、宛先を確認した時だけ開始する。 |
| Result | [UI-000012](../04_UI/Definitions/UI-000012/ui_definition.md#操作とfeedback) | [SPEC-000017](Definitions/SPEC-000017/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000012）「情報源・改訂版・選択理由を保持する／同一識別情報の照会を再実行より先に示す」／SPEC事実（SPEC-000017）「情報搬送と実行、結果生成と結果帰還を別状態として返す。」／対応: 試行、実行結果、返却結果、現在状態を同じ依頼へ結合してUIへ返す。 |
| Failure | [UI-000012](../04_UI/Definitions/UI-000012/ui_definition.md#操作とfeedback) | [SPEC-000017](Definitions/SPEC-000017/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000012）「全量投入・秘密情報混入・古い仮説の現在値化／Timeoutを未実行とみなし新規外部作用（Effect）を起こす」／SPEC事実（SPEC-000017）「応答喪失を未実行とみなさず、別依頼として再発行しない。」／対応: 送信完了を実行完了へ、結果生成を結果返却へ丸めない。 |
| Recovery | [UI-000012](../04_UI/Definitions/UI-000012/ui_definition.md#状態と表示差) | [SPEC-000017](Definitions/SPEC-000017/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000012）「情報源→選択→仕事用情報一式（Context Package）→Task→結果（Result）→元の仕事／再接続→同じ依頼（Request）→現在権限→状態・結果→回復義務」／SPEC事実（SPEC-000017）「応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する。」／対応: 切断時は同じTaskの状態・結果取得へ戻り、新規実行で再開しない。 |
| Authority | [UI-000012](../04_UI/Definitions/UI-000012/ui_definition.md#制約) | [SPEC-000017](Definitions/SPEC-000017/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000012）「必要な情報だけを出所付きで渡す／切断後に同じ依頼へ戻る。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000017）「送信・実行・結果閲覧を別に認可し、再接続は新規実行Authorityを発行しない」／対応: 現在Session GrantとTask Authorityの範囲だけで搬送し、引継ぎ先へ権限を増幅しない。 |
| Visibility | [UI-000012](../04_UI/Definitions/UI-000012/ui_definition.md#表示面と情報の優先順位) | [SPEC-000017](Definitions/SPEC-000017/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000012）「仕事用情報一式（Context Package）: 選択した仕事用情報一式／情報源参照（Source Reference）: 出所と改訂版（Revision）／選択理由（Selection Reason）: 含めた理由／作業（Task）: 受け渡し先の仕事／引き渡し（Handoff）: 役割間の移送／結果（Result）: Taskから戻る成果と状態／判断（Decision）: 結果とともに元の仕事へ戻す判断・未解決事項／依頼（Request）: 利用者の同一依頼／試行（Attempt）: 依頼を実行した個別試行／外部作用（Effect）: 外部へ生じ得る変更／結果（Result）: 試行または依頼の結果／回復義務（Recovery Obligation）: 残存を処置し、終了後を確認するまで残る義務／回復処置（Recovery Action）: 回復義務を解消するために実行する行動／終了確認（Settlement Observation）: 回復後に残存や作用が解消したことの確認／次の行動（Next Action）: 現在許される行動」／SPEC事実（SPEC-000017）「正常: 情報搬送と実行、結果生成と結果帰還を別状態として返す／境界: Request Identity一致／不一致、接続中／切断、結果あり／未取得を分け、別依頼を再発行しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「許可時だけ情報搬送または結果取得を行う。応答喪失後はProvider Effectを再発行しない」と矛盾する結果を返さない」／対応: 情報搬送、実行、結果生成、結果返却、回復必要を別段階で示す。 |
| Constraint | [UI-000012](../04_UI/Definitions/UI-000012/ui_definition.md#制約) | [SPEC-000017](Definitions/SPEC-000017/spec_definition.md#制約) | 一致 | UI事実（UI-000012）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000017）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: Agent名やTransport方式をTask Identityの代替にしない。 |

### UI-000013／SPEC-000018

共有Context: UX-000020、UX-000031、IA-000015

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000013](../04_UI/Definitions/UI-000013/ui_definition.md#状態と表示差) | [SPEC-000018](Definitions/SPEC-000018/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000013）「各根拠の確認済み／未確認と人間の導入判断を区別する／公式の識別表示と確認根拠・品質の対象範囲を区別し、総合的な信頼状態は生成しない」／SPEC事実（SPEC-000018）「既存Ownerが確認した根拠と未確認範囲を区別して案内し、導入責任者が利用可否を判断する。専用の総合評価結果は生成しない。／公式表示・署名・内容同一性を実行許可と同一視せず、確認できた根拠の範囲で導入責任者が判断する。」／対応: 識別・完全性・準拠・Publisher信頼・品質確認を、独立したTrust判断軸へ対応させる。 |
| Trigger | [UI-000013](../04_UI/Definitions/UI-000013/ui_definition.md#操作とfeedback) | [SPEC-000018](Definitions/SPEC-000018/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000013）「既存Ownerの確認根拠と未確認範囲を区別する／識別表示と保証の根拠を分けて確認する」／SPEC事実（SPEC-000018）「実行基盤を選択または公式配布物を確認する時／事前条件: 対象Artifactと、既存Ownerが提供する確認結果・公開根拠・未確認範囲を確認できる」／対応: 信頼判断はArtifact Identity、Integrity、Conformance、Publisher、利用者Policyを取得してから行う。 |
| Result | [UI-000013](../04_UI/Definitions/UI-000013/ui_definition.md#操作とfeedback) | [SPEC-000018](Definitions/SPEC-000018/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000013）「保証要素と決定権限を分離表示する／識別表示と検証可能な信頼根拠を別に示す」／SPEC事実（SPEC-000018）「公式表示・署名・内容同一性を実行許可と同一視せず、確認できた根拠の範囲で導入責任者が判断する。」／対応: 各軸の結果と利用Policyによる最終可否をUIへ返す。 |
| Failure | [UI-000013](../04_UI/Definitions/UI-000013/ui_definition.md#操作とfeedback) | [SPEC-000018](Definitions/SPEC-000018/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000013）「一つの署名表示を全保証と誤認する／アイコンや見た目を署名・準拠・品質保証と誤認する」／SPEC事実（SPEC-000018）「一要素のPassから全体信頼を推定せず、不明を許可へ畳まない。」／対応: Qual-Lab署名だけで準拠・品質・利用許可を一括推定しない。 |
| Recovery | [UI-000013](../04_UI/Definitions/UI-000013/ui_definition.md#状態と表示差) | [SPEC-000018](Definitions/SPEC-000018/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000013）「成果物（Artifact）→各根拠→利用者方針→導入判断／公式表示→配布者（Publisher）→完全性→準拠→品質主張→利用判断」／SPEC事実（SPEC-000018）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 不明な軸は証跡確認または導入責任者の判断へ戻す。 |
| Authority | [UI-000013](../04_UI/Definitions/UI-000013/ui_definition.md#制約) | [SPEC-000018](Definitions/SPEC-000018/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000013）「既存Ownerの確認根拠と未確認範囲を区別する／識別表示と保証の根拠を分けて確認する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000018）「導入責任者が公開文書と既存確認結果を基に利用を判断する。製品は汎用Trust Policyの保存・選択・適用を提供せず、署名だけで実行を許可しない」／対応: Publisherは出所だけを証明し、導入責任者が既存根拠と未確認範囲を参照して判断する。 |
| Visibility | [UI-000013](../04_UI/Definitions/UI-000013/ui_definition.md#表示面と情報の優先順位) | [SPEC-000018](Definitions/SPEC-000018/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000013）「準拠（Conformance）: CRDD契約への準拠／完全性（Integrity）: 成果物（Artifact）が改変されていない根拠／配布者（Publisher）: 成果物（Artifact）を作成・配布した主体／導入判断の基準: 導入責任者が利用を判断する際の基準／配布物（Distribution）: 評価対象の配布物／品質主張（Quality Claim）: 検証済みの品質主張」／SPEC事実（SPEC-000018）「正常: 公式表示・署名・内容同一性を実行許可と同一視せず、確認できた根拠の範囲で導入責任者が判断する／境界: 準拠／完全性／配布者／利用者方針／品質根拠を別軸にし、一要素のPassを全体信頼へ広げない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「既存根拠の案内だけを行い、総合評価・Policy保存・実行Capability発行は行わない」と矛盾する結果を返さない」／対応: 公式／Fork、署名有無、準拠、完全性、確認根拠・未確認範囲と人間判断を区別する。 |
| Constraint | [UI-000013](../04_UI/Definitions/UI-000013/ui_definition.md#制約) | [SPEC-000018](Definitions/SPEC-000018/spec_definition.md#制約) | 一致 | UI事実（UI-000013）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000018）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 署名を実行資格そのものにせず、Local unsigned許可等のPolicyをUIが捏造しない。 |

### UI-000014／SPEC-000019

共有Context: UX-000007、IA-000005

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000014](../04_UI/Definitions/UI-000014/ui_definition.md#状態と表示差) | [SPEC-000019](Definitions/SPEC-000019/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000014）「維持／変更／廃止／未確認」／SPEC事実（SPEC-000019）「旧能力、Producer、全Consumer、派生物、署名・Release経路を新所有者と検証根拠へ対応付ける。／宣言集合と実ソースから導いた利用側集合が一致するまで移行完了にしない。」／対応: 維持・変更・廃止・未確認を、旧Capabilityと新Owner・実装・利用側・Evidenceの閉包状態へ対応させる。 |
| Trigger | [UI-000014](../04_UI/Definitions/UI-000014/ui_definition.md#操作とfeedback) | [SPEC-000019](Definitions/SPEC-000019/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000014）「維持・変更・廃止された能力と利用側を確認する」／SPEC事実（SPEC-000019）「責務・契約・接続部を変更する時／事前条件: 移動したCanonical Contract、旧Owner、新Owner、利用側母集団を特定できる」／対応: 移行確認は旧Capabilityと過去Evidence、全Consumerを特定してから開始する。 |
| Result | [UI-000014](../04_UI/Definitions/UI-000014/ui_definition.md#操作とfeedback) | [SPEC-000019](Definitions/SPEC-000019/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000014）「旧能力・全利用側・置換根拠を閉じる」／SPEC事実（SPEC-000019）「宣言集合と実ソースから導いた利用側集合が一致するまで移行完了にしない。」／対応: Capabilityごとの置換Owner、実装、利用側、実境界検証をUIへ返す。 |
| Failure | [UI-000014](../04_UI/Definitions/UI-000014/ui_definition.md#操作とfeedback) | [SPEC-000019](Definitions/SPEC-000019/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000014）「主経路だけ移行し副次利用側を取り残す」／SPEC事実（SPEC-000019）「代表経路だけのPassや旧処理の推測削除を許さない。」／対応: 主Consumerの移行だけで全体維持とせず、未確認Consumerを廃止済みへ丸めない。 |
| Recovery | [UI-000014](../04_UI/Definitions/UI-000014/ui_definition.md#状態と表示差) | [SPEC-000019](Definitions/SPEC-000019/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000014）「変更→能力→全利用側→置換→反証根拠」／SPEC事実（SPEC-000019）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 未閉包時は旧Contractまたは不足Consumerの是正へ戻す。 |
| Authority | [UI-000014](../04_UI/Definitions/UI-000014/ui_definition.md#制約) | [SPEC-000019](Definitions/SPEC-000019/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000014）「維持・変更・廃止された能力と利用側を確認する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000019）「変更責任者が移行候補を作り、独立確認後に完了を判断する」／対応: 変更責任者が候補を作り、独立確認者が閉包を評価する。 |
| Visibility | [UI-000014](../04_UI/Definitions/UI-000014/ui_definition.md#表示面と情報の優先順位) | [SPEC-000019](Definitions/SPEC-000019/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000014）「利用能力（Capability）: 成立済みの利用者能力／正式契約（Canonical Contract）: 能力の意味契約／利用側（Consumer）: 契約を利用する入口・派生・配布経路／置換先（Replacement）: 変更後の所有者と実装／能力維持の根拠（Preservation Evidence）: 能力保存の反証根拠」／SPEC事実（SPEC-000019）「正常: 宣言集合と実ソースから導いた利用側集合が一致するまで移行完了にしない／境界: 宣言Consumer／導出Consumer、移行済み／未移行を分け、未確認Consumerを閉包済みにしない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「検査は読取り専用。Consumer集合不一致では旧処理削除やRelease Effectを許さない」と矛盾する結果を返さない」／対応: 旧能力、置換先、利用側、Evidence、未処置を一つの対応として示す。 |
| Constraint | [UI-000014](../04_UI/Definitions/UI-000014/ui_definition.md#制約) | [SPEC-000019](Definitions/SPEC-000019/spec_definition.md#制約) | 一致 | UI事実（UI-000014）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000019）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: Source差分だけでCapability維持を判定せず、旧処理を根拠なく削除しない。 |

### UI-000015／SPEC-000020

共有Context: UX-000023、UX-000026、UX-000029、IA-000016

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000015](../04_UI/Definitions/UI-000015/ui_definition.md#状態と表示差) | [SPEC-000020](Definitions/SPEC-000020/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000015）「固定済み（fixed）／レビュー中（under_review）／是正必要（changes_required）／確認済み（verified）／判断必要（decision_required）／計画済み（planned）／未実行（not_executed）／合格（passed）／失敗（failed）／停止（blocked）／非該当（not_applicable）／計画済み（planned）／進行中（in_progress）／確認済み（verified）／公開済み（released）と品質状態を別にする」／SPEC事実（SPEC-000020）「対象改訂版、指摘、是正、試験層、根拠、残るGateを同じ変更へ結合して現在状態を評価する。／未実施・非該当・失敗・Passを区別し、人間判断が残る場合だけ提示する。」／対応: UIのレビュー状態、試験状態、Change／Release状態、品質状態は独立軸である。SPECの対象改訂版・指摘・是正・試験層・根拠・残るGateとの関係を軸ごとに保持し、一つのGate状態へ統合しない。 |
| Trigger | [UI-000015](../04_UI/Definitions/UI-000015/ui_definition.md#操作とfeedback) | [SPEC-000020](Definitions/SPEC-000020/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000015）「監査合意から是正・反証までを一つの改訂版で閉じる／試験層ごとの保証と未確認範囲を理解する／作業・変更・根拠・品質を役割別に辿る」／SPEC事実（SPEC-000020）「変更候補を工程移行または公開判断へ進める時／事前条件: 同じ変更改訂版、監査集合、是正、試験層、Evidenceを特定できる」／対応: 閉包評価は対象改訂版、必須レビュー／試験、残件を固定してから行う。 |
| Result | [UI-000015](../04_UI/Definitions/UI-000015/ui_definition.md#操作とfeedback) | [SPEC-000020](Definitions/SPEC-000020/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000015）「合意事項と試験を全数対応させる／開始から清掃まで段階的に反証する／正本を分け全影響ファイルを列挙する」／SPEC事実（SPEC-000020）「未実施・非該当・失敗・Passを区別し、人間判断が残る場合だけ提示する。」／対応: 変更、監査、試験、Evidence、判断、公開状態をUIへ別々に返す。 |
| Failure | [UI-000015](../04_UI/Definitions/UI-000015/ui_definition.md#操作とfeedback) | [SPEC-000020](Definitions/SPEC-000020/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000015）「一部是正や監査回数を完成と誤認する／単発成功や試験件数から一連の状態変化全体を保証する／同じ説明を複製し代表ファイルだけで済ませる」／SPEC事実（SPEC-000020）「試験件数や一部監査完了から全体Passを推定しない。」／対応: 一部レビューやテスト成功を全体Pass・公開可能へ丸めない。 |
| Recovery | [UI-000015](../04_UI/Definitions/UI-000015/ui_definition.md#状態と表示差) | [SPEC-000020](Definitions/SPEC-000020/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000015）「固定版→監査集合→統合方針→是正→再固定→判断／変更→不確実性→試験層→実行結果→現在保証／Roadmap→Change→対象ファイル→Evidence→Quality→Release」／SPEC事実（SPEC-000020）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 指摘時は責務を持つ成果物の是正と新改訂版の再確認へ戻す。 |
| Authority | [UI-000015](../04_UI/Definitions/UI-000015/ui_definition.md#制約) | [SPEC-000020](Definitions/SPEC-000020/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000015）「監査合意から是正・反証までを一つの改訂版で閉じる／試験層ごとの保証と未確認範囲を理解する／作業・変更・根拠・品質を役割別に辿る。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000020）「各レビューは所管範囲を評価し、人間が工程移行・採用・Releaseを決める」／対応: 採用・統合・リリース判断を担当権限者へ残し、UIや自動検査が代行しない。 |
| Visibility | [UI-000015](../04_UI/Definitions/UI-000015/ui_definition.md#表示面と情報の優先順位) | [SPEC-000020](Definitions/SPEC-000020/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000015）「ロードマップ項目（Roadmap Item）: 未完了の仕事／変更（Change）: 採用した変更意図／変更ファイル（Changed File）: 変更が入ったファイル／改訂版（Revision）: 確認対象の固定版／指摘（Finding）: レビュー・監査の指摘／是正（Remediation）: 指摘への構造是正／試験層（Test Layer）: 確認の粒度／検証根拠（Evidence）: 実行条件と観測結果／品質状態（Quality State）: 現在の保証状態」／SPEC事実（SPEC-000020）「正常: 未実施・非該当・失敗・Passを区別し、人間判断が残る場合だけ提示する／境界: 未実施／非該当／失敗／Pass、現改訂版／旧改訂版を分け、一部結果を全体Passへ広げない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「評価記録は更新できるが、Pass表示から統合・Release Effectを自動発行しない」と矛盾する結果を返さない」／対応: UIのRoadmap Item、Change、Changed File、Revision、Finding、Remediation、Test Layer、Evidence、Quality Stateを、SPECの現改訂版／旧改訂版と未実施／非該当／失敗／Passの区別に沿って示す。 |
| Constraint | [UI-000015](../04_UI/Definitions/UI-000015/ui_definition.md#制約) | [SPEC-000020](Definitions/SPEC-000020/spec_definition.md#制約) | 一致 | UI事実（UI-000015）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000020）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: Git Commitや件数だけを品質証明にせず、各成果物の責務を第二の正本へ複製しない。 |

### UI-000016／SPEC-000021

共有Context: UX-000024、IA-000014、IA-000017

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#状態と表示差) | [SPEC-000021](Definitions/SPEC-000021/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000016）「未許可、許可済み、要求済み、受理済み、Effect不明、Effect成立、Effect成立・結果不明、送信済みを区別する」／SPEC事実（SPEC-000021）「送信前検査、要求発行、要求受理、外部Effect成立、結果観測および結果搬送を区別する。」／対応: 未許可／許可済みは送信前検査、要求済みは要求発行、受理済みは要求受理、Effect成立は外部Effect成立へ対応する。Effect不明は成立を推定せず、Effect成立・結果不明は成立済みEffectを保持したまま結果観測・結果搬送が未完了であることを示す。 |
| Trigger | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#操作とfeedback) | [SPEC-000021](Definitions/SPEC-000021/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000016）「送信範囲へ同意するか送信を止める」／SPEC事実（SPEC-000021）「情報を外部へ送る時／事前条件: 送信先、目的、情報分類、対象範囲、同意の有効性を確認できる」／対応: 送信は送信先、目的、操作、情報分類、許可範囲を確認した時だけ発行する。 |
| Result | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#操作とfeedback) | [SPEC-000021](Definitions/SPEC-000021/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000016）「同意、要求受理、Effect不明、Effect成立、Effect成立・結果不明、結果観測を分離して示す」／SPEC事実（SPEC-000021）「送信前検査、要求発行、要求受理、外部Effect成立、結果観測および結果搬送を区別する。」／対応: SPECの送信前検査、要求受理、外部Effect成立、結果観測、結果搬送をUIの同意、要求受理、Effect成立、結果観測へ分けて返す。外部Effectを観測できない場合はEffect不明、Effect成立後に結果観測または搬送を確認できない場合はEffect成立・結果不明として返す。 |
| Failure | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#操作とfeedback) | [SPEC-000021](Definitions/SPEC-000021/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000016）「接続済みを包括許可とせず、結果不明を未送信と誤認して二重送信させない」／SPEC事実（SPEC-000021）「期限切れ・範囲変更・不明な同意ではEffect 0で停止する。」／対応: 受理をEffect成立へ、Effect不明をEffect 0へ推定せず、自動再送しない。 |
| Recovery | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#状態と表示差) | [SPEC-000021](Definitions/SPEC-000021/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000016）「Effect不明では成立を推測せず同じ依頼を再観測し、Effect成立・結果不明では成立済みEffectを保持して結果搬送または再観測へ戻る。どちらも自動再送しない」／SPEC事実（SPEC-000021）「同じ依頼識別情報を保持してEffectと結果を再観測し、結果不明のまま同じEffectを再発行しない。」／対応: Effect不明は同じ依頼識別情報のEffect再観測へ戻す。Effect成立・結果不明は成立済みEffectを保持して同じ依頼の結果搬送または結果再観測へ戻す。どちらも同じEffectを自動再発行しない。 |
| Authority | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#制約) | [SPEC-000021](Definitions/SPEC-000021/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000016）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000021）「送信同意は許可範囲内の送信Effectだけを認め、結果受領や候補採用へ流用しない」／対応: 人間が許可した送信範囲だけをCapability化し、AIやUIが目的を拡張しない。 |
| Visibility | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#表示面と情報の優先順位) | [SPEC-000021](Definitions/SPEC-000021/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000016）「Destination、Purpose、Information Classification、Consent、Outbound Packageを別の対象として示す」／SPEC事実（SPEC-000021）「正常: 送信前検査、要求発行、受理、外部Effect成立、結果観測および結果搬送を区別し、利用した同意範囲と同一依頼識別情報を結果へ結合する／境界: 同意範囲内／範囲外、有効／期限切れ／不明を分け、範囲外では送信Effectを発行しない／観測不能: 要求受理直後の切断をEffect不明、Effect成立後の結果搬送失敗をEffect成立・結果不明として分け、同一依頼識別情報で再観測する。結果不明のまま同じEffectを再発行しない」／対応: UIのDestination、Purpose、Information Classification、Consent、Outbound Packageを、SPECの同意範囲、要求、Effect、結果の各段階と同一依頼識別情報へ結合する。正本にない表示規則は追加しない。 |
| Constraint | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#制約) | [SPEC-000021](Definitions/SPEC-000021/spec_definition.md#制約) | 一致 | UI事実（UI-000016）「表示の都合で情報分類、送信範囲または開示境界を弱めない」／SPEC事実（SPEC-000021）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 同意を結果採用や継続的送信の許可へ流用しない。 |

### UI-000016／SPEC-000026

共有Context: UX-000024、IA-000014、IA-000017

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#状態と表示差) | [SPEC-000026](Definitions/SPEC-000026/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000016）「送信済み、返却済み、候補、採用を別状態として示す」／SPEC事実（SPEC-000026）「外部結果を送信時の依頼識別情報・出所・信頼状態へ結合し、未信頼候補として元の仕事へ返す。／結果受領と候補採用を分け、元の依頼と出所に結合した未信頼候補を返す。」／対応: SPECの結果受領と元の仕事への返却をUIの返却済みへ、返した未信頼候補をUIの候補へ対応させる。UIの送信済みと採用はこの組の結果状態ではなく、結果受領と候補採用を同一状態にしないための隣接状態として保持する。 |
| Trigger | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#操作とfeedback) | [SPEC-000026](Definitions/SPEC-000026/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000016）「同じ送信依頼の結果観測から、出所付きの持帰り結果を確認する」／SPEC事実（SPEC-000026）「許可済み外部処理の応答を受け取る時／事前条件: 送信時の依頼識別情報、出所、外部応答を照合できる」／対応: UIの結果観測は、SPECが事前条件とする送信時の依頼識別情報、出所、外部応答の照合を対象にする。Effect成立をこの組の追加前提にしない。 |
| Result | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#操作とfeedback) | [SPEC-000026](Definitions/SPEC-000026/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000016）「結果観測と未信頼候補への投影を分離して示す」／SPEC事実（SPEC-000026）「結果受領と候補採用を分け、元の依頼と出所に結合した未信頼候補を返す。」／対応: SPECが元の依頼と出所に結合して返す未信頼候補を、UIでは結果観測と候補への投影を分けて示す。正本にない観測時点は追加しない。 |
| Failure | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#操作とfeedback) | [SPEC-000026](Definitions/SPEC-000026/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000016）「外部反応を要求、因果または方針へ自動昇格させない」／SPEC事実（SPEC-000026）「送信時の識別情報へ結合できない結果は採用可能な候補へしない。」／対応: 送信時の識別情報へ結合できない外部結果は、UIで要求・因果・方針または採用可能候補へ昇格させない。Effect状態や再実行規則はこの組へ混ぜない。 |
| Recovery | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#状態と表示差) | [SPEC-000026](Definitions/SPEC-000026/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000016）「値なし、未観測、古い値、競合、開示制限または結果不明は、該当するIA定義が要求する場合にだけ別状態として示す。」／SPEC事実（SPEC-000026）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 依頼Identityが欠落または曖昧な応答は隔離して採用可能候補にせず、失敗理由と安全な戻り先だけを示す。候補成立、採否、同じ候補への復帰またはProvider Effect再発行をこの組へ追加しない。 |
| Authority | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#制約) | [SPEC-000026](Definitions/SPEC-000026/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000016）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない」／SPEC事実（SPEC-000026）「外部結果を受領して元の仕事へ返せる主体。新規送信と候補採用のAuthorityは含まない」／対応: 外部結果を元の仕事へ返せる主体だけが受領結果を返し、新規送信と候補採用のAuthorityを含めない。UIは正本・決定権限・独自Storeを持たない。 |
| Visibility | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#表示面と情報の優先順位) | [SPEC-000026](Definitions/SPEC-000026/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000016）「Context Package、Source Reference、Task、Handoff、Resultを別の対象として示す」／SPEC事実（SPEC-000026）「正常: 結果受領と候補採用を分け、元の依頼と出所に結合した未信頼候補を返す／境界: 依頼Identity一致／欠落／曖昧を分け、結合不能な応答を採用可能候補へしない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない」と矛盾する結果を返さない」／対応: UIのContext Package、Source Reference、Task、Handoff、Resultを、SPECの依頼Identity一致／欠落／曖昧、出所、未信頼候補の区別に沿って示す。Effect状態はこの組へ混ぜない。 |
| Constraint | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#制約) | [SPEC-000026](Definitions/SPEC-000026/spec_definition.md#制約) | 一致 | UI事実（UI-000016）「表示の都合で出所、改訂版、送信範囲または開示境界を弱めない」／SPEC事実（SPEC-000026）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 搬送結果を所有正本へ自動採用せず、Provider固有形式をCanonical結果にしない。 |

### UI-000016／SPEC-000027

共有Context: UX-000024、IA-000014、IA-000017

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#状態と表示差) | [SPEC-000027](Definitions/SPEC-000027/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000016）「採用は候補が所有正本へ反映された状態、却下・保留は同じ候補と出所へ結合した判断（Decision）の結果値として示し、Candidate状態へ追加しない」／SPEC事実（SPEC-000027）「候補の出所、対象、判断主体、現在改訂版を確認し、採用時だけ所有正本へ反映する。／採否と反映先を辿れ、却下・保留では所有正本を変更しない。」／対応: 採用時だけ候補を採用状態へ進める。却下・保留はCandidate状態にせず、所有正本を変更しないDecision結果として同じ候補・出所へ結合する。 |
| Trigger | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#操作とfeedback) | [SPEC-000027](Definitions/SPEC-000027/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000016）「候補を採用・却下・保留する」／SPEC事実（SPEC-000027）「持ち帰った候補を採用・却下・保留する時／事前条件: 未信頼候補、出所、対象正本、現在改訂版、判断主体を確認できる」／対応: UIの採用・却下・保留は、SPECが事前条件とする未信頼候補、出所、対象正本、現在改訂版、判断主体の確認後に行う。正本にない差分確認は追加しない。 |
| Result | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#操作とfeedback) | [SPEC-000027](Definitions/SPEC-000027/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000016）「投影、採用、却下および保留を分離する」／SPEC事実（SPEC-000027）「採否と反映先を辿れ、却下・保留では所有正本を変更しない。」／対応: SPECの採否と反映先をUIの候補、判断、対象正本へ返す。Decisionを同じ候補と対象正本へ結び、採用時の反映先と却下・保留時の正本Effect 0を区別する。 |
| Failure | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#操作とfeedback) | [SPEC-000027](Definitions/SPEC-000027/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000016）「外部反応や依存新版を要求・因果・方針へ自動昇格しない」／SPEC事実（SPEC-000027）「結果受領や送信許可を候補採用Authorityへ流用しない。」／対応: 外部結果の受領や送信許可を採用Authorityへ流用せず、UIで外部反応を要求・因果・方針へ自動昇格しない。却下・保留では所有正本を変更しない。 |
| Recovery | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#状態と表示差) | [SPEC-000027](Definitions/SPEC-000027/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000016）「値なし、未観測、古い値、競合、開示制限または結果不明は、該当するIA定義が要求する場合にだけ別状態として示す。」／SPEC事実（SPEC-000027）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 失敗時は失敗理由と安全な戻り先を利用者へ示すが、本組のEvidenceでは戻り先、回復状態、再試行または再実行方法を特定しない。同じ候補へのDecision結合は通常の採否結果としてState・Result観点で扱う。 |
| Authority | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#制約) | [SPEC-000027](Definitions/SPEC-000027/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000016）「候補の採否を所有正本の決定権限者へ戻す」／SPEC事実（SPEC-000027）「所有正本の決定権限者だけが採用できる。送信同意や結果受領を流用しない」／対応: 所有正本のOwnerだけが採用でき、送信同意や結果取得権限を採用権限へ流用しない。 |
| Visibility | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#表示面と情報の優先順位) | [SPEC-000027](Definitions/SPEC-000027/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000016）「Returned Candidate、Source Reference、Decision、対象正本を別の対象として示す」／SPEC事実（SPEC-000027）「正常: 採否と反映先を辿れ、却下・保留では所有正本を変更しない／境界: 採用／却下／保留、対象改訂版一致／不一致を分け、採用時以外は所有正本を変更しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「採用時だけ所有正本を更新する。却下・保留では正本Effect 0」と矛盾する結果を返さない」／対応: UIのReturned Candidate、Source Reference、Decision、対象正本を、SPECの採用／却下／保留、対象改訂版一致／不一致、反映先の区別に沿って示す。 |
| Constraint | [UI-000016](../04_UI/Definitions/UI-000016/ui_definition.md#制約) | [SPEC-000027](Definitions/SPEC-000027/spec_definition.md#制約) | 一致 | UI事実（UI-000016）「表示の都合で出所、判断主体または正本境界を弱めない」／SPEC事実（SPEC-000027）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 候補の内容をUI内正本へ複製せず、Promotion規則を外部Providerへ委ねない。 |

### UI-000017／SPEC-000022

共有Context: UX-000025、IA-000021

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000017](../04_UI/Definitions/UI-000017/ui_definition.md#状態と表示差) | [SPEC-000022](Definitions/SPEC-000022/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000017）「現在有効（current）／履歴（historical）／置換済み（superseded）／不明（unknown）」／SPEC事実（SPEC-000022）「発生時点、対象改訂版、出所、現在有効性、置換関係を評価して参照結果を返す。／Gitで再現できる状態を重複永続化せず、現在値と履歴を区別する。」／対応: 現在有効・履歴・置換済み・不明を、意図の有効性と置換関係の解決結果へ対応させる。 |
| Trigger | [UI-000017](../04_UI/Definitions/UI-000017/ui_definition.md#操作とfeedback) | [SPEC-000022](Definitions/SPEC-000022/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000017）「当時の仮説と現在有効な意図を区別する」／SPEC事実（SPEC-000022）「過去の推論情報や判断を現在の作業で参照する時／事前条件: 情報の出所、発生時点、対象改訂版、置換関係を確認できる」／対応: 選択は対象時点、置換関係、現在有効な正本を確認できる場合だけ確定する。 |
| Result | [UI-000017](../04_UI/Definitions/UI-000017/ui_definition.md#操作とfeedback) | [SPEC-000022](Definitions/SPEC-000022/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000017）「現行性・選択範囲・使用改訂版を追跡する」／SPEC事実（SPEC-000022）「Gitで再現できる状態を重複永続化せず、現在値と履歴を区別する。」／対応: 現在有効な意図と、その根拠となる履歴・置換元をUIへ返す。 |
| Failure | [UI-000017](../04_UI/Definitions/UI-000017/ui_definition.md#操作とfeedback) | [SPEC-000022](Definitions/SPEC-000022/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000017）「履歴を上書きし競合する理由を勝手に統合する」／SPEC事実（SPEC-000022）「古い判断を現在方針へ自動昇格せず、Commit SHAだけを成立条件にしない。」／対応: 最新日時だけで有効性を決めず、履歴を現行意図として混ぜない。 |
| Recovery | [UI-000017](../04_UI/Definitions/UI-000017/ui_definition.md#状態と表示差) | [SPEC-000022](Definitions/SPEC-000022/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000017）「現在の仕事→選択した情報→根拠→過去値比較」／SPEC事実（SPEC-000022）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 不明時は置換関係または正本の確認へ戻す。 |
| Authority | [UI-000017](../04_UI/Definitions/UI-000017/ui_definition.md#制約) | [SPEC-000022](Definitions/SPEC-000022/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000017）「当時の仮説と現在有効な意図を区別する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000022）「履歴を閲覧する主体。参照から現在方針の採用Authorityを推定しない」／対応: 読取り解決だけを行い、UIが履歴を書換えたり有効性を宣言したりしない。 |
| Visibility | [UI-000017](../04_UI/Definitions/UI-000017/ui_definition.md#表示面と情報の優先順位) | [SPEC-000022](Definitions/SPEC-000022/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000017）「推論の背景（Reasoning Context）: 当時の仮説、判断、学びが生じた背景／過去値（Historical Value）: 当時は有効だった内容／現在有効な意図（Current Intent）: 現在の仕事で有効な判断・方針／選択理由（Selection Reason）: なぜ今回その情報を使うか／有効性: 現在値、履歴、置換済み、不明の区別」／SPEC事実（SPEC-000022）「正常: Gitで再現できる状態を重複永続化せず、現在値と履歴を区別する／境界: 現在有効／置換済み／失効／不明を分け、過去情報を現在意図へ自動昇格しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「読取り解決だけを行い、Gitで再現可能な状態を重複保存・変更しない」と矛盾する結果を返さない」／対応: current・historical・superseded・unknownと置換先を明示する。 |
| Constraint | [UI-000017](../04_UI/Definitions/UI-000017/ui_definition.md#制約) | [SPEC-000022](Definitions/SPEC-000022/spec_definition.md#制約) | 一致 | UI事実（UI-000017）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000022）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 表示順やGit時刻を有効性の正本にせず、履歴と現行を同じ内容へ統合しない。 |

### UI-000018／SPEC-000023

共有Context: UX-000027、UX-000028、IA-000018

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000018](../04_UI/Definitions/UI-000018/ui_definition.md#状態と表示差) | [SPEC-000023](Definitions/SPEC-000023/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000018）「下書き（draft）／レビュー済み（reviewed）／現在有効（current）／履歴（historical）を必要時に区別／作成済み（created）／参照（referenced）／理由付き非該当（not_applicable with reason）」／SPEC事実（SPEC-000023）「工程固有の物語、構造、必要図、凡例、入力・出力関係、作成不能理由を検査する。／人間が理解する順序と機械的な関係閉包を両立する。」／対応: draft／reviewed／current／historicalは文書Lifecycle、created／referenced／理由付きnot_applicableは図のApplicabilityであり独立軸である。SPECの検査結果へ一つの状態として畳まない。 |
| Trigger | [UI-000018](../04_UI/Definitions/UI-000018/ui_definition.md#操作とfeedback) | [SPEC-000023](Definitions/SPEC-000023/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000018）「課題と判断の物語から構造化詳細へ進む／工程固有の図から状態・関係・未接続を理解する」／SPEC事実（SPEC-000023）「工程成果物を作成・更新・引き渡す時／事前条件: 対象工程、正式入力、必要図、引き渡し条件を特定できる」／対応: 検査は対象工程、成果物種別、必須構造、図Applicabilityを確定してから行う。 |
| Result | [UI-000018](../04_UI/Definitions/UI-000018/ui_definition.md#操作とfeedback) | [SPEC-000023](Definitions/SPEC-000023/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000018）「物語と構造化した情報を両立する／図の意味・凡例・正本関係を固定する」／SPEC事実（SPEC-000023）「人間が理解する順序と機械的な関係閉包を両立する。」／対応: UIの物語と構造、図の意味・凡例・正本関係を、SPECの工程固有の物語、構造、必要図、凡例、入力・出力関係の検査結果として返す。正本にないChecklist項目は追加しない。 |
| Failure | [UI-000018](../04_UI/Definitions/UI-000018/ui_definition.md#操作とfeedback) | [SPEC-000023](Definitions/SPEC-000023/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000018）「確認項目順と専門語だけで文書を埋める／必要な図を黙って省略しAIごとに記法が変わる」／SPEC事実（SPEC-000023）「Checklistの並びを章構成へ強制せず、必要図の無言欠落を許さない。」／対応: 章の存在だけで理解可能・工程完了とせず、N/A理由なしを処置済みにしない。 |
| Recovery | [UI-000018](../04_UI/Definitions/UI-000018/ui_definition.md#状態と表示差) | [SPEC-000023](Definitions/SPEC-000023/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000018）「問題と目的→判断→構造化詳細→根拠→次工程／上流意図→工程図→要素の意味→下流義務」／SPEC事実（SPEC-000023）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: 不足箇所から該当Artifactまたは上流Handoffへ戻す。 |
| Authority | [UI-000018](../04_UI/Definitions/UI-000018/ui_definition.md#制約) | [SPEC-000023](Definitions/SPEC-000023/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000018）「課題と判断の物語から構造化詳細へ進む／工程固有の図から状態・関係・未接続を理解する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000023）「工程成果物の作成者と確認者。Checker結果は意味採用Authorityを持たない」／対応: 検査は構造確認に限定し、内容採用や工程完了判断を自動発行しない。 |
| Visibility | [UI-000018](../04_UI/Definitions/UI-000018/ui_definition.md#表示面と情報の優先順位) | [SPEC-000023](Definitions/SPEC-000023/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000018）「物語（Narrative）: 問題・目的・判断へ至る物語／構造化した詳細（Structured Detail）: 条件・関係・状態の構造表現／図（Diagram）: 工程の関係・流れを示す投影／図の要素（Diagram Element）: 図中の対象・関係／判断（Decision）: 採用した判断と理由／引継ぎ義務（Handoff Obligation）: 次工程が失ってはならない意味」／SPEC事実（SPEC-000023）「正常: 人間が理解する順序と機械的な関係閉包を両立する／境界: 必要図あり／作成不能、正式構造／説明例を分け、説明例を正本関係として検出しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「読取り検査だけを行い、文書内容や工程状態を自動変更しない」と矛盾する結果を返さない」／対応: 読者向け本文と検査結果を分離し、図の種類・凡例・非該当理由を示す。 |
| Constraint | [UI-000018](../04_UI/Definitions/UI-000018/ui_definition.md#制約) | [SPEC-000023](Definitions/SPEC-000023/spec_definition.md#制約) | 一致 | UI事実（UI-000018）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000023）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: UIは正本・決定権限・独自Storeを持たず、SPECはAPI・Process・保存方式・画面・部品・実装技術を固定しない。この組で新しいTemplate規則は定義しない。 |

### UI-000019／SPEC-000024

共有Context: UX-000030、IA-000019

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000019](../04_UI/Definitions/UI-000019/ui_definition.md#状態と表示差) | [SPEC-000024](Definitions/SPEC-000024/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000019）「候補（candidate）／採用済み（approved）／開示制限（restricted）／取下げ済み（withdrawn）」／SPEC事実（SPEC-000024）「保守者が素材文書の由来・権利根拠・許可用途・判断者・対象版を確認し、人間の収載・利用判断を文書に残す。専用の判断API・Storeは提供しない。／確認済み・未確認・利用不可を区別し、許可範囲へ戻れる。」／対応: 両状態集合は一対一ではない。SPECの未確認はUIの候補、確認済みかつ許可用途内は採用済み、利用不可は取下げ済みへ進む判断材料になる。restrictedは利用可否とは別にUIが保持する開示範囲の軸であり、SPECの利用不可へ畳まない。 |
| Trigger | [UI-000019](../04_UI/Definitions/UI-000019/ui_definition.md#操作とfeedback) | [SPEC-000024](Definitions/SPEC-000024/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000019）「視覚素材の出所・権利・用途を確認する」／SPEC事実（SPEC-000024）「公式Repositoryへ素材を収載または再配布する時／事前条件: 素材、出所、権利確認、許可用途、決定権限者、対象版を確認できる」／対応: UIの出所・権利・用途確認は、SPECが事前条件とする素材、出所、権利確認、許可用途、決定権限者、対象版を対象にする。正本にない表示確認は追加しない。 |
| Result | [UI-000019](../04_UI/Definitions/UI-000019/ui_definition.md#操作とfeedback) | [SPEC-000024](Definitions/SPEC-000024/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000019）「由来・権利・用途を追跡する」／SPEC事実（SPEC-000024）「確認済み・未確認・利用不可を区別し、許可範囲へ戻れる。」／対応: SPECの確認済み・未確認・利用不可と許可範囲を、UIの由来・権利・用途の追跡結果として返す。正本にない表示義務は追加しない。 |
| Failure | [UI-000019](../04_UI/Definitions/UI-000019/ui_definition.md#操作とfeedback) | [SPEC-000024](Definitions/SPEC-000024/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000019）「見た目だけで権利や信頼保証を推定する」／SPEC事実（SPEC-000024）「生成手段だけで権利を推定せず、用途外利用を許可しない。」／対応: 取得可能を利用可能へ、過去採用を現在許可へ推定しない。 |
| Recovery | [UI-000019](../04_UI/Definitions/UI-000019/ui_definition.md#状態と表示差) | [SPEC-000024](Definitions/SPEC-000024/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000019）「素材→由来→権利→用途→収載・派生」／SPEC事実（SPEC-000024）「本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す。」／対応: SPECが返す失敗理由と安全な戻り先を、UIの素材→由来→権利→用途→収載・派生の導線へ接続する。代替素材選択という回復経路は追加しない。 |
| Authority | [UI-000019](../04_UI/Definitions/UI-000019/ui_definition.md#制約) | [SPEC-000024](Definitions/SPEC-000024/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000019）「視覚素材の出所・権利・用途を確認する。UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。」／SPEC事実（SPEC-000024）「権利確認と許可用途を決められる決定権限者。確認結果は収載・配布や用途外利用のAuthorityを含まない」／対応: 素材Ownerと利用許可の範囲だけを使い、UIが権利を生成しない。 |
| Visibility | [UI-000019](../04_UI/Definitions/UI-000019/ui_definition.md#表示面と情報の優先順位) | [SPEC-000024](Definitions/SPEC-000024/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000019）「素材（Asset）: 利用候補の視覚・文章素材／由来（Provenance）: 生成・取得・編集の由来／権利確認（Rights Statement）: 収載・公開・再配布の権利根拠／許可用途（Allowed Use）: 許可された用途／派生物（Derivative）: 原本から作成した派生物」／SPEC事実（SPEC-000024）「正常: 確認済み・未確認・利用不可を区別し、許可範囲へ戻れる／境界: 由来・権利・用途が確認済み／未確認／利用不可を分け、許可用途を拡張しない／観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「人間が既存の素材文書を更新する。製品による自動保存・収載・配布は行わず、実際の収載・配布は別の変更・Release Authorityを必要とする」と矛盾する結果を返さない」／対応: UIのAsset、Provenance、Rights Statement、Allowed Use、Derivativeを、SPECの由来・権利・用途の確認済み／未確認／利用不可と許可範囲へ結合する。Publisher／Licenseの新しい項目は追加しない。 |
| Constraint | [UI-000019](../04_UI/Definitions/UI-000019/ui_definition.md#制約) | [SPEC-000024](Definitions/SPEC-000024/spec_definition.md#制約) | 一致 | UI事実（UI-000019）「UIだけに正本、決定権限、業務ロジックまたは独自状態Storeを作らない。／表示の都合でUX成果、IAの独立軸、状態、根拠、対象範囲または開示境界を弱めない。／視覚詳細はPrototypeで評価し、未評価の候補を完成表示しない。」／SPEC事実（SPEC-000024）「API、Process、保存方式、画面、部品または実装技術を本定義で確定しない。現行実装は独立した照合対象であり、望ましい振る舞いの根拠として自動採用しない。」／対応: 素材本体・権利根拠・表示文を混同せず、外部取得を自動採用しない。 |

### UI-000020／SPEC-000030

共有Context: UX-000032、IA-000022

| 観点 | UI側の根拠 | SPEC側の根拠 | 判定 | 理由 |
|---|---|---|---|---|
| State | [UI-000020](../04_UI/Definitions/UI-000020/ui_definition.md#状態と表示差) | [SPEC-000030](Definitions/SPEC-000030/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000020）「recorded、not_recorded、unknownを最終結果として区別し、preparedとpublishingは記録処理中のUI状態として分離する」／SPEC事実（SPEC-000030）「prepared、publishing、recorded、not_recorded、unknownを区別し、要求受理、Effect発行、完成記録の確認を同一視しない」／対応: 準備中・公開中・記録済み・未記録・結果不明を、実行記録の作成と公開の段階へ対応させる。 |
| Trigger | [UI-000020](../04_UI/Definitions/UI-000020/ui_definition.md#操作とfeedback) | [SPEC-000030](Definitions/SPEC-000030/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000020）「記録を依頼し、結果に応じて取得、修正後の再依頼、同一試行の再観測を選ぶ」／SPEC事実（SPEC-000030）「AIまたはToolの観測可能な実行段階が確定した時／事前条件: Execution Identity、Source、観測時点、観測項目と値または未観測理由を検査できる」／対応: UIの記録依頼は、SPECが定める観測可能な実行段階、Execution Identity、Source、観測時点、観測項目と値または未観測理由を対象にする。再観測は同一試行へ限定する。 |
| Result | [UI-000020](../04_UI/Definitions/UI-000020/ui_definition.md#操作とfeedback) | [SPEC-000030](Definitions/SPEC-000030/spec_definition.md#振る舞い状態結果) | 一致 | UI事実（UI-000020）「recorded、not_recorded、unknownと、同じExecution・Attempt、完成記録または再観測先を示す」／SPEC事実（SPEC-000030）「記録結果は取得側がSource、Observed At、観測状態を再解釈せず読める形にする」／対応: 記録Identity、保存結果、公開結果、観測不能をUIへ返す。 |
| Failure | [UI-000020](../04_UI/Definitions/UI-000020/ui_definition.md#操作とfeedback) | [SPEC-000030](Definitions/SPEC-000030/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000020）「unknownを未記録と推定して新しい記録試行を再発行させない」／SPEC事実（SPEC-000030）「Identity不明、Schema不一致、並行衝突、途中失敗、保存結果の観測不能を成功へ畳まない。」／対応: preparedやpublishingをrecordedへ、結果不明を未記録へ丸めない。 |
| Recovery | [UI-000020](../04_UI/Definitions/UI-000020/ui_definition.md#状態と表示差) | [SPEC-000030](Definitions/SPEC-000030/spec_definition.md#失敗回復副作用) | 一致 | UI事実（UI-000020）「記録対象→記録Attempt→結果→完成記録、拒否理由または同一Attemptの再観測へ進める」／SPEC事実（SPEC-000030）「Effect成立が不明な場合は自動再発行せず、同じExecution Identityと記録Attemptで再観測できる回復義務を返す。」／対応: 結果不明時は同じ記録依頼の状態を再観測し、自動再発行しない。 |
| Authority | [UI-000020](../04_UI/Definitions/UI-000020/ui_definition.md#制約) | [SPEC-000030](Definitions/SPEC-000030/spec_definition.md#契機事前条件authority) | 一致 | UI事実（UI-000020）「UIは記録を依頼するが、記録AuthorityをTask実行、評価採用または別Source変更へ流用しない」／SPEC事実（SPEC-000030）「許可された記録作成側。Task実行、評価採用または別Sourceの変更Authorityを含まない」／対応: UIとSPECの双方が、記録AuthorityをTask実行・評価採用・別Source変更へ流用しない。公開Authorityという別契約はこの組で追加しない。 |
| Visibility | [UI-000020](../04_UI/Definitions/UI-000020/ui_definition.md#表示面と情報の優先順位) | [SPEC-000030](Definitions/SPEC-000030/spec_definition.md#受入条件と検証義務) | 一致 | UI事実（UI-000020）「記録対象、許可範囲、記録Attempt、結果状態、根拠、次の行動をこの順で示す」／SPEC事実（SPEC-000030）「正常: 異なる作成側から同じ契約で記録し、取得側が意味を変えず比較できる／境界: 同一再送、複数作成側、並行書込み、部分記録を別Executionや完成記録へ誤統合しない／観測不能: 保存Effect不明をnot_recordedへ丸めず、同じIdentityで再観測可能にする」／対応: prepared・publishing・recorded・not_recorded・unknownと根拠を表示する。 |
| Constraint | [UI-000020](../04_UI/Definitions/UI-000020/ui_definition.md#制約) | [SPEC-000030](Definitions/SPEC-000030/spec_definition.md#制約) | 一致 | UI事実（UI-000020）「記録結果不明を成功、未記録または空へ畳まず、UIに不変Storeを作らない」／SPEC事実（SPEC-000030）「生Provider出力、秘密情報または不要な個人情報を一律に記録しない。保存方式、DB製品またはProcess配置は本定義で固定しない。」／対応: 表示用Summaryを実行Evidenceの正本にせず、保存方式をUI契約へ固定しない。 |

## 4. 完了条件

- UIの操作ごとにSPECの契機と結果がある。
- SPECの失敗・回復ごとに、直接UIを持つ場合は認識可能なFeedbackがある。
- 表示状態とSystem状態を一対一と仮定しない。
- 一方だけでAuthority、Effect、状態または例外を創作しない。
- 直接UIを持たない振る舞いは理由と運用Feedbackを示す。

## 5. 観点別レビュー結果

| 観点 | 更新前固定版の結果 | 確認内容 |
|---|---|---|
| Shared Context | Pass | 各組が同じUX／IAの意味を保持する |
| State | Pass | 表示状態と意味状態を一対一と仮定せず、矛盾を残さない |
| Interaction／Trigger | Pass | UI操作にSPECの契機・条件・結果が対応する |
| Result／Feedback | Pass | SPEC結果を必要な利用者が認識できる |
| Failure／Recovery | Pass | 失敗、保持、回復条件と表示・導線が矛盾しない |
| Authority | Pass | 操作可能性、開示、拒否およびEffect権限が矛盾しない |
| Visibility | Pass | IAの可視性・非開示境界を双方が保持する |
| Constraint | Pass | 共通制約を片側で消していない |
| Coverage | Pass | Shared、UI-only、SPEC-only、直接UIなしを区別する |

## 6. CoverageとGap処置

| 区分 | 意味 | 現在の処置 |
|---|---|---|
| Shared | UIの認識・操作・FeedbackとSPECの契機・状態・結果を対応させる | 更新前固定版では上記32組を全件確認済み。登録解除・鍵の受け渡し未確認の現行1組は契約／品質独立再レビュー済み（残指摘0） |
| UI-only | 視覚順、色以外の識別、Keyboard、読上げ等 | UI定義で保持し、SPECへ振る舞いを発明しない |
| SPEC-only | 直接UIを持たない振る舞い、内部で完結する契約 | 理由、運用Feedback、人間確認をSPEC定義に残す |
| Gap | 片側または上流のCanonical Contractが不足する | 更新前固定版には未解消Gapなし。登録解除・鍵の受け渡し未確認の旧限定レビューは当時の履歴。鍵の期限なし方針の断面はDetail／Architecture／Qualityへ候補伝播済み・契約・品質限定独立再レビュー済み（残指摘0）。Source／Store／本番接続は未追従。他の未完了範囲は各Ownerで処置する |

## 7. ArchitectureとQualityへの接続

本書はDefinition対応を所有する。Detail対応は[UI／SPEC Detail対応](Details/02_UI_SPEC_Detail_Correspondence.md)を正本とし、今回のUI-000008／SPEC-000012更新前の固定版では20 SCR、20 PRT、32 Interactionおよび30 BHVを全数確認して`Pass`とした。v0.21固定時の値は29 BHV／31 Interactionであり、更新後の根拠へ読み替えない。以下の登録解除・受け渡し未確認に関する進捗は期限なし採用前の固定時点の履歴である。前判断のDetail限定対応は確認済み。登録解除・鍵の受け渡し未確認のDefinition対応は契約／品質独立再レビュー済み（残指摘0）で、Detailの過去Passは履歴として保持し、今回Detail候補は伝播中・契約／品質限定独立再レビュー済み（残指摘0）。Architecture／Qualityへの変更伝播も未完了である。本書の過去Passを現在のDefinition対応またはDetail対応のPassへ読み替えず、両方の対応結果を独立して維持する。現在の期限なし断面は前記の履歴と区別する。鍵の期限なし方針の断面はDetail／Architecture／Qualityへ候補伝播済み・契約・品質限定独立再レビュー済み（残指摘0）。Source／Store／本番接続は未追従。

- Architectureの正式入力はUI DefinitionとSPEC Definitionである。この対応レビューは両入力の対応Closureを示すEvidenceであり、第三の仕様ではない。UI工程Exitが未完了の間はArchitectureへの通常Handoffを許可しない。
- UIとSPECはそれぞれQuality Analysisへ入力を渡す。対応レビューから新しいQuality Contractを発明しない。

## 8. 改訂版別の限定対応

<a id="current-credential-pair"></a>

### UI-000008／SPEC-000012の更新前対応 — 鍵交換2操作

以下のHash・引用・Passは当時の鍵管理判断だけを識別し、2026-10-11の権限分担や現在ファイルの完成証明に使わない。

履歴（期限方針採用前の固定版）: 作成者照合・最新判断の限定独立レビュー済み・残指摘0。基準Commit `a7ec88aa`、共通正式入力はUX-000013／UX-000035／IA-000009。旧32組の集合Hash・引用・Passは変更せず、今回変更した1組だけを対象とする。Definition対応の確認であり、Detail・Visual・実装・E2Eの完成証明ではない。

| 対象Definition | SHA-256 |
|---|---|
| [UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md) | `8a7359a9de09a746a3c3e376d9c5ab9528b6a82d82309a52b2003c68b3577bd8` |
| [SPEC-000012](Definitions/SPEC-000012/spec_definition.md) | `cbd2a27eb8d10d3fa7bb8660bff1555c05c1dfbef2312c0b7d9f02a2bf7d4931` |

上記Hashは最新の確認状態・完了境界を同期したファイルを識別する。Definition契約の独立レビュー入力はUI `b7ac2ea06f05271f41fec4707931d44972633fa3ab694635a799317106194aa7`、SPEC `15058e6d7e163c38e602f46ca36bbc9dde0bbbd0af7a2b16cc4f692e9b4ec820`であり、その後の同期では契約本文を変更していない。今回のDetail更新に伴う現在状態同期も限定再レビュー対象とする。

下表は正本の要約対応であり、新しい仕様・状態・保存方式を定義しない。

| 観点 | UIの認識・操作・Feedback | SPECの条件・状態・結果 | 作成者照合 |
|---|---|---|---|
| 状態（State） | 利用5区分、部分成立、資格4区分と回復状態を別軸表示 | 同じ軸を区別し、永続resetting／rotationを追加しない | 一致。UI「状態と表示差」／SPEC「振る舞い・状態・結果」 |
| 契機（Trigger） | 接続、現在許可された通常管理、Workbenchの固定administrator鍵操作、Hostの交換2操作を区別 | 通常鍵操作はWorkbench限定、Hostはログイン済み操作者の対話CLI。4組事前表示・3組明示確認 | 一致。通常×指定ユーザーには追加確認Gateなし。他4管理群の割当・設定可否はOPEN |
| 結果（Result） | 対象・旧資格影響・保持情報・新Secret一度表示・再入場を認識 | 指定ユーザーは同じuserIdへ、全員交換は指定既存administratorへ発行。他ユーザー再配布は通常管理。独立失効は新発行なし | 一致。両定義の2操作表と独立失効行 |
| 失敗（Failure） | 対象不明・管理者不存在・観測不能・認可破損の停止、既知失効と発行不明を見分ける | 新Effect前停止と失効後の発行失敗・応答／Process喪失を分ける | 一致。両定義の失敗・部分結果。失敗を全成功やrollbackへ丸めない |
| 回復（Recovery） | 同じRecoveryと確認先、現在再観測、新資格による再入場を示す | 非秘密の既知失効／発行不明を同じIDへ耐久保持。再入場で現在状態とAuthorityを確認 | 一致。保存記録だけから成功・Authority復元・旧鍵有効を推定しない |
| 権限（Authority） | 鍵操作の固定administratorと他4管理群OPEN、管理と内容閲覧、通常とHostを分離 | 固定鍵権限・同一Process Workbench、Hostの追加認証なしの限定交換、既存Root／Path、MCP鍵操作非公開 | 一致。MCPに一覧・Schema・登録・dispatchを持たせず、他ユーザー参照権限と鍵操作権限を混同しない |
| 可視性（Visibility） | 自身表示可、非認証User情報0、現在他ユーザー参照を許可されていない主体の他User一覧・存在・件数0。Secret非保存・非再表示 | 同じ三境界と非開示Repositoryの保護、発行／鍵交換後だけSecret一度返却 | 一致。理由・履歴・Evidenceにも秘密や非開示情報を複製しない |
| 制約（Constraint） | ユーザー情報・Role権限・Repository登録・Product Dataを保持。単体利用は資格不要 | 同じ保持境界。特別ユーザー・追加権限・回復専用Bootstrap・認可破損修復を追加せず、初回設定は不変 | 一致。採用済み入口の具体表示・案内・期限・Schemaは未確定、開始済み取消・過去Effect 0は別契約 |

入力・設定・利用可否・取消・競合・不明・内容・検証の懸念は上の対象相関、現行認可、処置前停止、部分結果・再観測と両定義の検証意図へ接続する。新しいUIテーマ、部品、モード切替、投影同期、AI依頼は今回の変更対象ではなく既存契約を変更しない。操作／状態／結果の対応図は[SCR-000008](../04_UI/Details/Areas/configuration-trust/SCR-000008/screen.md)と[BHV-000012](Details/BHV-000012/behavior.md)、[Detail対応](Details/02_UI_SPEC_Detail_Correspondence.md)の最新判断は限定再伝播・限定独立レビュー済み・残指摘0であり、以前の確認結果は履歴として扱う。

未確認は両定義の対象識別・確認負担、採用済みWorkbench／Host CLIの具体表示・案内と実利用評価に残る。今回の作成者照合で人間判断やUI工程Exitを代替しない。Architecture／Quality／Source・保存Schema・移行・実証は未追従。

### UI-000008／SPEC-000012の更新前対応 — 権限分担（2026-10-11）

| 是正後の独立レビュー入力 | SHA-256 |
|---|---|
| UI-000008 | `f7bba1486bb40af45ba8f81fbe130848e4730b2e5fce6e1c71723e48d55ade2d` |
| SPEC-000012 | `8f5d89785a5db0aa5bb34736635a3ec008dc0e5c4aef40814735cfbae14c014c` |

| レビュー後の状態同期版 | SHA-256 |
|---|---|
| UI-000008 | `818416aeafcdc204e14d19d5f8c66f159c47a5dc400d0bbf7bb5cecde7ec198f` |
| SPEC-000012 | `433ee23814b0ef057b291aa26b14ce4de8930d7e50000931ed56cee3d52fb79f` |

確認状態・完了境界だけをレビュー済みへ同期し、契約本文はレビュー入力から変更していない。契約／品質の限定独立レビューは最終ともに残指摘0。これはDefinition対応の結果であり、Detail・Visual・Source・E2E・工程全体のPassではない。

上記は契約本文を含む固定候補を識別する。最終レビュー後に確認状態だけを同期した場合は、その後のHashを別に記録し、契約本文の再変更と区別する。旧区画のHash・引用・Passは今回の証明に使用しない。

履歴（期限方針採用前の固定版）: 作成者照合済み・限定独立レビュー済み・残指摘0。基準Commitは`9ecad6ea`。共通正式入力はUX-000013／UX-000035／IA-000009で、UX35とIA9の最新分担を各分析から独立に導出した。既存1組だけを更新し、旧32組・旧Hash・引用・Passは履歴として維持する。Detail・Visual・Architecture／Quality／Source・実E2Eの完成は未証明。

| 観点 | UIの認識・操作・Feedback | SPECの条件・状態・結果 | 作成者照合 |
|---|---|---|---|
| 状態 | 対象ID・名前・現行Role、登録・公開・実アクセスを別表示 | 固定管理能力とRole内容設定、登録・Exposure・内容存在を別判定 | 一致。新Storeや資格状態は追加しない |
| 契機 | 新規登録の予定Role、既存Role変更の前後Role、表示名変更の対象ID・新しい表示名を分ける | 主体の変更前の現在認可と固定割当てを確認。対象条件は操作別とし、新規登録に変更前Roleを要求しない | 一致。managerによるadministratorを含む対象の表示名変更を許可し、管理者付与・解除・降格とdeveloper管理を拒否 |
| 結果 | 明示更新と次要求反映、登録非公開・解除非削除を示す | manager自身も次要求で現行Role・Exposure・実アクセスを再評価 | 一致。更新受理を内容取得可能・開始済み取消へ拡張しない |
| 失敗 | 許可外操作、対象・現行認可不明を許可内情報だけで示す | 新Effect前に拒否／停止。未知を許可・不存在へ補完しない | 一致。非開示対象の存在・名前・件数を漏らさない |
| 回復 | 鍵3操作の結果差、同じ交換Recoveryと確認先を保持 | 発行は旧資格非失効、独立失効は指定Credentialだけ・新発行なし、交換は既知失効／発行不明と再観測 | 一致。交換専用条件を他操作へ広げない |
| 権限 | 固定8操作と管理／内容の別。Role詳細で管理者専用操作を委譲しない | 現行Role→固定割当てで認可。鍵はWorkbench administrator専用、Hostは交換2操作 | 一致。MCPに鍵一覧・Schema・登録・dispatchなし |
| 可視性 | 自身表示可、非認証User情報0、他User参照非許可なら一覧／存在／件数0、Secret一度表示 | 現行認可と開示範囲、Role・Exposure・実アクセスを別判定 | 一致。developer管理拒否を自身表示・許可内利用禁止へ広げない |
| 制約 | ID・資格結合を保持。管理から内容を自動取得しない | ユーザー削除・管理委譲・新API／Schema／Storeなし。鍵交換保持情報・4表示3確認を維持 | 一致。旧Evidenceを新版へ流用しない |

正本は[UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md)と[SPEC-000012](Definitions/SPEC-000012/spec_definition.md)。[UI引渡し](../04_UI/05_UI_SPEC_Handoff.md)から同じ対応へ接続する。managerの管理者降格・設定迂回、developer管理、対象／現在認可不明、過剰な失効、誤完了を両定義の検証意図へ接続した。採用済み入口の具体表示・案内・期限・Schemaと実利用評価は未確定。次にSCR／BHV・Area・Workbench候補へ伝播する。
<a id="current-role-pair"></a>

### UI-000008／SPEC-000012の現行対応 — v0.22の共有アクセス（2026-11-28）

[現行UI](../04_UI/Definitions/UI-000008/ui_definition.md#v022の現行範囲)と[現行SPEC](Definitions/SPEC-000012/spec_definition.md#振る舞いの目的)の差分を照合した。

| 観点 | 現行の対応 |
|---|---|
| 状態・可視性 | 共有ログイン、内容へのアクセス、管理の可否は別に扱い、管理の許可から内容を開示しない。 |
| 契機・権限 | 管理書込みはWorkbenchに限り、現在のロールを使う。managerはadministratorの表示名・ロールを変更できない。 |
| 結果・失敗 | 登録解除はリポジトリの削除や実行の終了ではない。認可拒否・保存確定・応答不明は別結果として扱う。 |
| 回復・制約 | 初回設定と明示的な再紐付けは信頼端末へ案内し、既存状態の初期化は行わない。 |

表示とプロトコルの実境界は未確認であり、下記の旧方式の限定Passを流用しない。

用語整理では、UI-000006／SPEC-000010で共有が利用できなくても単体作業が継続する意味を保持した。UI-000010／SPEC-000015では対象のAI設定と選択結果を、提供元の基盤管理から区別する。標準Tool選択のSPEC-000014は今回変更しない。共有の具体認可と保存契約はREQ-000041とUI-000008を参照する。これらは実環境の合格を意味しない。

### UI-000008／SPEC-000012の旧方式の対応 — 登録解除・受け渡し未確認（2026-10-11）

基準Commit: `562f5aaf`。共通正式入力はUX-000013／UX-000035／IA-000009。最新のUX35・IA9を各観点の分析から独立に導出した。状態は契約／品質独立再レビュー済み（残指摘0）。旧32組・旧Hash・過去の限定Passは履歴であり、この候補の成立根拠へ流用しない。Detail・Visual・Architecture／Quality／Source・実環境は今回未変更で、工程全体の完成を主張しない。

| 今回の独立レビュー入力 | SHA-256 |
|---|---|
| UI-000008 | `d602b7d8cc935b58db59143967b32aed183eaef0e6d12d43330d496f5e1e484e` |
| SPEC-000012 | `4d1769b7425e8c6c77a19cdb295a88ac30b61f4b3eddfe4a33e724e10ccd6065` |

契約・品質の限定再レビューは両観点ともPass、全重大度の残指摘0。レビュー後は確認状態のみ同期し、契約本文は変更していない。次のHashは状態同期後の内容を識別し、上記レビュー入力Hashとは区別する。

| 状態同期後のDefinition | SHA-256 |
|---|---|
| UI-000008 | `e9f112ddb6c6fd180d260b0e7f7696cd2fd92dcb79ec90ccf1d6c241ce9ee5e3` |
| SPEC-000012 | `e44a82ba1dfd374b7293246bb54b05e1f790970bba48494202b4771f75931a3d` |

| 観点 | UIの認識・操作・Feedback | SPECの条件・状態・結果 | 作成者照合 |
|---|---|---|---|
| 状態 | 発行／記録不明と「発行済み・受け渡し未確認」、登録／Exposure／本体を別表示 | 発行・結果記録・配送・受領を別事実として保持 | 一致。確認不能を成功へ畳まない |
| 契機 | 対象と同時除去・保持範囲を事前表示。確定発行時だけ明示新交換を選ぶ | 現在認可と既存対象を確認し、発行／記録不明なら新交換を止める | 一致。先行公開解除を必須にしない |
| 結果 | 両関係除去と以後の対象アクセス停止、本体保持を示す | 同じ登録解除操作で登録と対応Exposureを除去し、片側残存を完了にしない | 一致。他登録／Exposure・本体／Product Dataを保持 |
| 失敗 | 元発行の既知事実と未確認範囲、安全な次行動を示す | 発行／記録不明は元発行Identityで再観測し、交換由来だけsame exact Recoveryを保持 | 一致。通常発行へ交換Recoveryを新設しない |
| 回復 | 確定発行・受け渡しだけ未確認は元処理の再開でなく別明示交換へ案内 | 新交換は別Operation／Recovery。指定／全員の旧有効資格集合に先の発行鍵を含める | 一致。既存発行先と各交換内exact、旧事実を維持 |
| 権限 | 現在administratorで接続できない時は既存Hostへ案内 | 通常Workbenchの現在認可を迂回せず、Hostは既存交換2操作のみ | 一致。固定分担・鍵MCP0・全4表示／3確認を維持 |
| 可視性 | Secret再表示なし、遅延旧応答から失効鍵を利用可能にしない | 受け渡し未確認は未受領確定ではなく、確定発行も不明へ戻さない | 一致。許可された非秘密情報だけを示す |
| 制約 | 登録解除完了を開始済み取消完了と表示せず、新交換成功を旧Secret受領・rollback・開始済み取消と表示しない | 両関係除去確認済み・既存操作終了未観測を区別し、新取消処置・Object／ID／一般Recovery／Store／Schemaを増やさない | 一致。新しい自動再発行・秘密保存なし |

正本は[UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md)と[SPEC-000012](Definitions/SPEC-000012/spec_definition.md)。今回の検証義務は両定義へ保持し、SCR／BHV・Areaへの詳細化は今回候補へ伝播中・契約／品質限定独立再レビュー済み（残指摘0）。過去の確認状態だけから現在の引渡し完了を推定しない。

<a id="current-initialization-pair"></a>

### UI-000008／SPEC-000012の差分照合 — 管理書込みの入口

[UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md)と[SPEC-000012](Definitions/SPEC-000012/spec_definition.md)が同じ境界を明示する。通常の管理書込みはWorkbenchだけが受け付け、MCPは本人照会と現在の権限で許可された管理読取りに限る。影響は操作入口・認可・可視性／非対象に閉じ、状態、保存結果、失敗と回復、Hostの限定操作、既存ロール分担を変更しない。他の31組のDefinition差分はない。既存の組別根拠と旧固定改訂版は保持し、この差分確認から実画面・工程Exitの成立を推定しない。

### UI-000008／SPEC-000012の現行対応 — 初回Host設定

| 是正後の独立レビュー入力 | SHA-256 |
|---|---|
| UI-000008 | `f58d56c4741dd54bc03afd20853ac404abaca1ed565125238065c2f1475775c2` |
| SPEC-000012 | `d378b98417fc16366f4847a4d61d7d2c3b00cf321d9bda1a598a47dcc7e5d779` |

このHashは今回の初回設定の契約本文を含む固定候補を識別する。過去区画のHashとは別であり、レビュー後の状態同期版も別に記録する。

| レビュー後の状態同期版 | SHA-256 |
|---|---|
| UI-000008 | `e62dc94f72d169ac6b3a47a596235079038fd4b2b7b36a5e645ed1fb81a26e24` |
| SPEC-000012 | `dddb2822877124c85fc7d6c8bfc7fe8df51f9d025e2e3189c9515f1301be9b98` |

最終レビュー後は確認状態と完了境界だけを同期し、契約本文は変更していない。契約・品質の限定結果はともに全重大度の残指摘0で、Detail・実装・全体Readyの成立へ拡張しない。

基準Commit: `a0766d28`。正式入力はUX-000013／UX-000035／IA-000009。初回設定は最新UX35・IA9の分析から独立に導出した。契約／品質限定独立再レビュー済み、全重大度の残指摘0。以下の過去対応・Hashは歴史的記録として維持し、新候補の証明へ流用しない。

| 対応単位 | UIの認識・操作・Feedback | SPECの条件・状態・結果 |
|---|---|---|
| 初回開始 | 未初期化確認時だけ明示開始・表示名入力 | 現在Rootと管理状態・途中記録の双方の未初期化を確認 |
| 状態 | 未初期化／既存／確認済み途中／観測不能を別表示 | 既存・不明を初期化不能として扱う。明示開始前の未試行・不明から既存試行・対象を推定しない。双方の未初期化確定後の明示開始は新規作成可能 |
| 成立 | 最初の管理者UUIDと鍵一度受け取り、通常管理への導線 | 同じuserIdへ鍵発行・結果記録し、配送／受領を別事実として保持 |
| 途中結果 | 作成済み・発行済みと未確認範囲を別表示 | 元の確認済み非秘密な初期化試行へ相関。発行／記録不明なら新交換を開始しない |
| 受け渡し未確認 | 確定発行を維持し、既存Host指定ユーザー交換を別操作として案内 | 作成済み管理者を対象とする既存交換。再初期化・Secret再表示・自動再発行なし |
| 権限と負例 | Host明示操作とMCP非公開、表示名はAuthorityではない | 既存鍵回復と分離、初期化でRole破損を修復しない。Repository登録／公開／内容の自動付与なし |

正本は[UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md)と[SPEC-000012](Definitions/SPEC-000012/spec_definition.md)。初回設定のこの限定対応記録は期限なし採用前の固定時点の履歴であり、当時はDetail・Architecture／Quality／Source・実境界が未追従。現在の期限なし断面は候補伝播済み・契約／品質限定独立再レビュー済み（残指摘0）で、初回設定全体の本番成立を示さない。新しいObject／ID／Schema／Recoveryをこの対応表で定義しない。

## 9. 補足分析

なし。

## 鍵の期限なし方針の接続 — 2026-10-11

2026-10-11の現在対応: UI-000008は期限なしの案内と有効／失効／不明・内容利用可否の別表示を、SPEC-000012は時間経過だけの自動失効・交換なしと明示失効・現在認可を所有する。上記Failure／Visibilityの期限切れを含む引用2行は採用前の履歴であり、現行状態や新版の検証根拠として利用しない。SCR-000008／BHV-000012の新条件と既存Relationへ接続し、新IDを増やさない。

## 鍵提示方式の現行対応 — 2026-10-12

上の旧Hash・引用・限定Passは各基準版の履歴であり、この改訂へ流用しない。今回の対象は既存UI-000008↔SPEC-000012一組だけで、他組と件数は不変。両者はUX／IAの独立分析から同じ採用意味を保持し、下表を候補対応として再評価する。

| 観点 | UIの表示・操作 | SPECの成立条件 | 判定 |
|---|---|---|---|
| 通常提示 | 操作administratorのWorkbenchに一度提示、対象本人受領済み表示0 | 発行・記録・提示結果を保持。対象本人引渡し・受領は製品外の観測外 | レビュー待ち |
| 追加操作 | 提示後の追加受領ボタンなし | 通常の受領確認操作・記録を追加しない | レビュー待ち |
| 初回提示と接続 | Host端末一度提示→exact同鍵の初回確認用限定接続確認の保存・読戻し・清掃確認後だけ通常管理。確認未成立は完了表示0。 | exact初回鍵の限定接続確認の保存・読戻し・清掃後だけ初回完了・通常Authority | レビュー待ち |
| 失敗・不明 | 元試行再観測と既存明示交換を分け、秘密再表示0 | 発行／記録不明と、両確定後提示・初回接続不明を別処置。KDF・callback・到達だけは成功0。 | レビュー待ち |
| 未決境界 | 配置・実画面・Visualは未成立 | 具体入口Owner・方式・SchemaはArchitectureへOPEN | レビュー待ち |

正本は[UI-000008](../04_UI/Definitions/UI-000008/ui_definition.md#鍵提示の表示面と完了feedback)と[SPEC-000012](Definitions/SPEC-000012/spec_definition.md#一度提示と初回接続確認の成立境界)。対応だけで実装・正式QA・全体Readyを主張しない。

チェック済み項目は今回更新前の固定版のレビュー記録であり、今回の改訂版の判定ではない。鍵の期限なし方針の断面はDetail／Architecture／Qualityへ候補伝播済み・契約・品質限定独立再レビュー済み（残指摘0）である。Source／Store／本番接続、Visual・実画面評価・工程Exitおよび他の未完了範囲は維持し、旧完成記録を新版へ流用しない。

## Checklist

- [x] UIとSPECが同じUX・IA Contextを保持している
- [x] Shared Stateの意味が一致する
- [x] InteractionとTriggerが矛盾しない
- [x] ResultとFeedbackが矛盾しない
- [x] FailureとError Presentationが矛盾しない
- [x] Recoveryが両側で成立する
- [x] Authorityが矛盾しない
- [x] Visibilityが矛盾しない
- [x] Constraintが片側で欠落していない
- [x] UI-only Responsibilityを識別した
- [x] SPEC-only Responsibilityを識別した
- [x] Shared Responsibilityを識別した
- [x] GapのOwner工程を特定した
- [x] UI／SPEC独自の第三仕様を作っていない
- [x] 対象Definition集合のSHA-256を固定し、再レビュー入力を再構成できる
- [x] 組別Evidenceの理由を対象UI／SPECの具体的契約事実で説明した
- [x] Definition対応とDetail対応を区別した
- [x] 対象Detail RelationをDefinition対応のPassで代替せず独立確認した
- [x] 未決事項をAI推測で補完していない
