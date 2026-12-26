# PAT-000003 一覧と詳細

成果物種別: パターン定義

- PAT ID: `PAT-000003`
- 定義版: 4
- 状態: 廃止・移行済み
- 後継: PAT-000010 PAT-000011

現行参照：[Main Content / Split Pane](../PAT-000015/pattern_definition.md#split-pane)、[Main Content / Three Pane](../PAT-000015/pattern_definition.md#three-pane)。以下は分割・統合前の履歴。
- 技術キー: `Patterns/MasterDetail`
- 対象資産版: `ds.4`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

選択 → 詳細で確認 → 全幅 → 分割。詳細の有無はページ、サイズは詳細で操作する。内部の一覧をもう一度分けて3列にできる。既存の目的を維持し、組み合わせる部品と担当範囲を明示。[UI定義](../UI-000021/ui_definition.md#coverage)のD案 trial.27 を根拠とし、全体方針の選定と個別契約の採用を区別する。構成・操作条件・状態と型は上記の実寸見本で確認する。

## 構成部品

- [CMP-000019](../CMP-000019/component_definition.md) 第1版
- [CMP-000006](../CMP-000006/component_definition.md) 第2版

## 共通利用と検証

ソース管理の画面から直接利用。別画面での共通性、支援技術、実サービスは未評価。[利用関係](../../02_Visual_Design.html#usage)・[確認結果と移行表](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#split)。

## 変更履歴

第4版　構成部品の改版に追従。利用目的と確定条件は維持する。

第3版　表示モードと画面が保持する値の責務を明示。

第2版　目的とIDを保ち構成部品の参照を分離。第1版は移行表を参照。
