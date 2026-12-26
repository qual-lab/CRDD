# CMP-000019 ペイン分割

成果物種別: 部品定義

- CMP ID: `CMP-000019`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: CMP-000064 PAT-000010 PAT-000011

現行参照：[Splitter](../CMP-000064/component_definition.md)、[Main Content / Split Pane](../PAT-000015/pattern_definition.md#split-pane)、[Main Content / Three Pane](../PAT-000015/pattern_definition.md#three-pane)。以下は分割・統合前の履歴。
- 技術キー: `Components/SplitPane`
- 対象資産版: `ds.4`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

境界を動かして二つの領域の幅を調整する。既存 PAT-000003 から境界の独立した幅操作を抽出。[UI定義](../UI-000021/ui_definition.md#coverage)のD案 trial.27 を根拠とし、全体方針の選定と個別契約の採用を区別する。構成・操作条件・状態と型は上記の実寸見本で確認する。

## 共通利用と検証

画面から直接使用。組み合わせでの利用：MasterDetail。別画面での共通性、支援技術、実サービスは未評価。[利用関係](../../02_Visual_Design.html#usage)・[確認結果と移行表](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#split)。

## 変更履歴

第1版　共通設計 ds.2 の粒度見直しで発行。
