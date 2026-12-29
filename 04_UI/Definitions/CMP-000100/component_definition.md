# CMP-000100 Toast

成果物種別: 部品定義

- CMP ID: `CMP-000100`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Toast`
- 対象資産版: `ds.6`
- 操作見本: [Toast](../../Design_System/Products/Standard/Components/Toast/toast.html)

## 概要と責務

操作を止めずに、起きたことを一件だけ短く知らせます。

見た目と、閉じる操作だけを持つ。
出す位置・順・消えるまでの時間は [Message Area](../CMP-000099/component_definition.md) が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| 知らせること | 使うもの |
|---|---|
| 別の画面へ移った後に届く完了や、共通の操作の結果 | Toast |
| 入力の誤り | 入力の付近（[Form Field](../CMP-000039/component_definition.md)） |
| 取得できない・権限がない・設定していない | [State View](../CMP-000060/component_definition.md) |
| 続ける前に答えが要ること | [Dialog](../CMP-000088/component_definition.md) |

- 消えると困る内容には使わない。同じ内容を、後からも確かめられる場所に残す。

## 設計根拠

- 種別は図柄と文字の両方で示し、色だけに頼らない。
- 種別の色は、待つ順に関わらない。
- 一時通知の部品が無く、[Notice](../CMP-000018/component_definition.md) の廃止以降は対象の近くの文字で代えていた。画面を替えた後の完了は、その方法では示せないため発行した。

## 適用条件・保証

- 閉じる操作を常に置く。長い文は折り返し、閉じる操作を押し出さない。
- 読み上げの領域は、置く側が用意する。

## 検証・未決事項

操作見本は架空データで、実環境・実機・読み上げソフトは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　画面を替えた後の完了を知らせるために発行した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/messages-and-transitions.md)）。
