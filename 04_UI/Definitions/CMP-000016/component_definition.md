# CMP-000016 件数

成果物種別: 部品定義

- CMP ID: `CMP-000016`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: CMP-000034

現行参照：[Text](../CMP-000034/component_definition.md)。以下は分割・統合前の履歴。
- 技術キー: `Components/Count`
- 対象資産版: `ds.4`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

母数と表示・選択件数を区別する。旧CMP-000003 の K004 を継承（supersedes）。分類ではなく独立した操作契約で分割。[UI定義](../UI-000021/ui_definition.md#coverage)のD案 trial.27 を根拠とし、全体方針の選定と個別契約の採用を区別する。構成・操作条件・状態と型は上記の実寸見本で確認する。

## 共通利用と検証

ソース管理の画面から直接利用。組み合わせでの利用：MultiSelection、Filtering。別画面での共通性、支援技術、実サービスは未評価。[利用関係](../../02_Visual_Design.html#UI-000021~usage)・[確認結果と移行表](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#split)。

## 変更履歴

第1版　共通設計 ds.2 の粒度見直しで発行。
