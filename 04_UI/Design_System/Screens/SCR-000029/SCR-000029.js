(function(e,t,n){function r({model:r,memoryId:i,narrow:a,arrival:o,origin:s,read:c,readRest:l,refresh:u,open:d,openExternal:f,goBack:p,detach:m}){return(0,n.jsx)(e.PlaceScope,{place:`Subject`,children:(0,n.jsx)(t.Files,{model:r,memoryId:i,narrow:a,arrival:o,origin:s,read:c,readRest:l,refresh:u,open:d,openExternal:f,goBack:p,detach:m})})}function i(t){return(0,n.jsx)(e.RememberScope,{children:(0,n.jsx)(r,{...t})})}var a={preview:i},o={preview:{scene:`preview`,start:{model:{status:`Ready`,branch:`feature/ui-perf`,head:`e71bc28`,entries:[{path:`README.md`},{path:`docs/render-report.md`},{path:`docs/acceptance.md`},{path:`docs/search-report.md`},{path:`docs/roadmap.md`},{path:`docs/images/render-trend.svg`},{path:`src/diff/render.ts`,state:`Both`},{path:`src/diff/measure.ts`},{path:`src/preview/render.ts`,state:`Both`},{path:`tests/initial.spec.ts`,state:`Both`},{path:`web/preview.html`},{path:`.gitignore`},{path:`src/work-graph.js`,state:`Both`},{path:`src/work-desk.js`,state:`Both`},{path:`src/work.css`,state:`Both`},{path:`src/work-views.js`,state:`Both`},{path:`src/theme.css`,state:`Staged`},{path:`tests/work.spec.ts`,state:`Both`},{path:`src/new.ts`,state:`Untracked`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,state:`Changed`},{path:`99_Roadmap/02_Changes.md`},{path:`private/customers.md`},{path:`data/trace.bin`},{path:`data/large.log`},{path:`src/diff/queue.ts`},{path:`tests/cases/case-001.spec.ts`},{path:`tests/cases/case-002.spec.ts`},{path:`tests/cases/case-003.spec.ts`},{path:`tests/cases/case-004.spec.ts`},{path:`tests/cases/case-005.spec.ts`}],rest:[{folder:`tests/cases`,loaded:5,total:12}],documents:[{path:`README.md`,status:`Ready`,text:`# Atlas

コードの変更を読み、確かめ、共有するための製品です。

- [ロードマップ](docs/roadmap.md)
- [初期描画の計測結果](docs/render-report.md)
`},{path:`docs/render-report.md`,status:`Ready`,text:`# 初期描画の計測結果

[TSK-000184 の受入条件](acceptance.md#初期描画)に対する、試行ごとの計測結果です。

## 計測の条件

- 対象は 1万行の差分です。
- 同じ端末で5回測り、中央の値を使います。
- 計測の記録は [描画の計測コード](../src/diff/measure.ts) が残します。

## 結果

| 試行 | 変更 | 初期描画 | 目標との差 |
|---|---|---:|---:|
| ATM-000001 | すべての行を先に展開 | 2.4秒 | +1.4秒 |
| ATM-000002 | 先頭200行を先に描画 | 1.7秒 | +0.7秒 |

目標の **1.0秒以内** には、まだ届いていません。

![初期描画の推移](images/render-trend.svg)

## 残っている時間

残りの 0.7秒は、行の高さを測る処理と、配色の計算です。
続けるなら、残りの行の読み込み方を見直します。

## 参照

- [検索性能の測定結果](search-report.md)
- [公開前の確認項目](release-checklist.md)
- [社外秘の計測](../private/customers.md)
- [計測の考え方](https://example.com/measure)
`},{path:`docs/acceptance.md`,status:`Ready`,text:`# 受入条件

## 初期描画

1万行の差分を開いてから、先頭の行を読めるまでが1.0秒以内であること。

## 検索

権限のない記録を、検索の結果に出さないこと。

[計測結果へ戻る](render-report.md#結果)
`},{path:`docs/search-report.md`,status:`Ready`,text:`# 検索性能の測定結果

索引を更新した後、10万件の記録から0.3秒で結果を返しました。

## 権限の確認

権限のない記録は、件数にも含めていません。
`},{path:`docs/roadmap.md`,status:`Ready`,text:`# ロードマップ

## v1.8

大容量差分をすぐにレビューできる状態にします。予定日は12月24日です。

- 差分の表示を高速化
- レビュー履歴の検索を改善

## v1.9

共有画面の表示を改善します。
`},{path:`docs/images/render-trend.svg`,status:`Ready`,text:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120" width="320" height="120"><rect width="320" height="120" fill="#f4f6fa"/><path d="M40 30L160 62L280 86" fill="none" stroke="#2563eb" stroke-width="3"/><g font-family="sans-serif" font-size="12" fill="#1f2937"><text x="28" y="22">3.1s</text><text x="148" y="54">2.4s</text><text x="268" y="78">1.7s</text></g></svg>`},{path:`src/diff/render.ts`,status:`Ready`,text:`import {measure} from './measure'

/** 差分を描く。先頭の行を先に描き、残りは順に読み込む。 */
export function renderDiff(diff: DiffRow[]) {
  const start = performance.now();
  const rows = buildRows(diff.slice(0, 200));
  queueRemaining(diff, 200);
  view.render(rows);
  measure('initial', performance.now() - start);
  return view;
}
`},{path:`src/diff/measure.ts`,status:`Ready`,text:`/** 計測の記録を残す。 */
export function measure(name: string, ms: number) {
  records.push({ name, ms: Math.round(ms) });
}
`},{path:`src/preview/render.ts`,status:`Ready`,text:`export const preview = (rows: Row[]) => paint(rows.filter(visible));
`},{path:`tests/initial.spec.ts`,status:`Ready`,text:`test('先頭の200行を先に描く', () => {
  expect(count).toBe(200);
});
`},{path:`web/preview.html`,status:`Ready`,text:`<!doctype html>
<title>Preview</title>
<!-- この画面では実行しません -->
`},{path:`.gitignore`,status:`Ready`,text:`node_modules/
dist/
`},{path:`src/work-graph.js`,status:`Ready`,text:`/* src/work-graph.js */
`},{path:`src/work-desk.js`,status:`Ready`,text:`/* src/work-desk.js */
`},{path:`src/work.css`,status:`Ready`,text:`/* src/work.css */
`},{path:`src/work-views.js`,status:`Ready`,text:`/* src/work-views.js */
`},{path:`src/theme.css`,status:`Ready`,text:`/* src/theme.css */
`},{path:`tests/work.spec.ts`,status:`Ready`,text:`/* tests/work.spec.ts */
`},{path:`src/new.ts`,status:`Ready`,text:`export const ready = true;
`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,status:`Ready`,text:`# UC-000023　作業・変更・根拠を辿る

利用者が、作業の結果と変更の根拠を同じ版で確かめます。

[変更の記録](../../../99_Roadmap/02_Changes.md)から、もとの記録へ移れます。
`},{path:`99_Roadmap/02_Changes.md`,status:`Ready`,text:`# 変更一覧

| 変更 | 内容 |
|---|---|
| CHG-000083 | 全体の文書の見直し |
`},{path:`private/customers.md`,status:`Denied`},{path:`data/trace.bin`,status:`Binary`},{path:`data/large.log`,status:`TooLarge`},{path:`tests/cases/case-001.spec.ts`,status:`Ready`,text:`test('例 1', () => {});
`},{path:`tests/cases/case-002.spec.ts`,status:`Ready`,text:`test('例 2', () => {});
`},{path:`tests/cases/case-003.spec.ts`,status:`Ready`,text:`test('例 3', () => {});
`},{path:`tests/cases/case-004.spec.ts`,status:`Ready`,text:`test('例 4', () => {});
`},{path:`tests/cases/case-005.spec.ts`,status:`Ready`,text:`test('例 5', () => {});
`}]},memoryId:`sample`,narrow:{$:`viewing`,path:`narrow`}},events:{read:{},readRest:{},refresh:{answers:!0},open:{},openExternal:{answers:!0},goBack:{},detach:{}},responses:{read:[{args:[`docs/old-plan.md`],from:{},set:{model:{$:`change`,to:{documents:{$:`items`,key:`path`,add:[{path:`docs/old-plan.md`,status:`Missing`}]}}}}},{args:[`src/diff/queue.ts`],from:{},set:{model:{$:`change`,to:{documents:{$:`items`,key:`path`,add:[{path:`src/diff/queue.ts`,status:`Ready`,text:`export const queue: Row[] = [];
`}]}}}}}],readRest:[{args:[`tests/cases`],from:{},set:{model:{$:`change`,to:{entries:{$:`items`,key:`path`,add:[{path:`tests/cases/case-006.spec.ts`},{path:`tests/cases/case-007.spec.ts`},{path:`tests/cases/case-008.spec.ts`},{path:`tests/cases/case-009.spec.ts`},{path:`tests/cases/case-010.spec.ts`},{path:`tests/cases/case-011.spec.ts`},{path:`tests/cases/case-012.spec.ts`}]},rest:[],documents:{$:`items`,key:`path`,add:[{path:`tests/cases/case-006.spec.ts`,status:`Ready`,text:`test('追加で読んだ例', () => {});
`},{path:`tests/cases/case-007.spec.ts`,status:`Ready`,text:`test('追加で読んだ例', () => {});
`},{path:`tests/cases/case-008.spec.ts`,status:`Ready`,text:`test('追加で読んだ例', () => {});
`},{path:`tests/cases/case-009.spec.ts`,status:`Ready`,text:`test('追加で読んだ例', () => {});
`},{path:`tests/cases/case-010.spec.ts`,status:`Ready`,text:`test('追加で読んだ例', () => {});
`},{path:`tests/cases/case-011.spec.ts`,status:`Ready`,text:`test('追加で読んだ例', () => {});
`},{path:`tests/cases/case-012.spec.ts`,status:`Ready`,text:`test('追加で読んだ例', () => {});
`}]}}}}}],refresh:[{returns:!0}],openExternal:[{args:[{$:`any`}],returns:!1}]},cases:{}},options:{内容:{通常:{model:{status:`Ready`,branch:`feature/ui-perf`,head:`e71bc28`,entries:[{path:`README.md`},{path:`docs/render-report.md`},{path:`docs/acceptance.md`},{path:`docs/search-report.md`},{path:`docs/roadmap.md`},{path:`docs/images/render-trend.svg`},{path:`src/diff/render.ts`,state:`Both`},{path:`src/diff/measure.ts`},{path:`src/preview/render.ts`,state:`Both`},{path:`tests/initial.spec.ts`,state:`Both`},{path:`web/preview.html`},{path:`.gitignore`},{path:`src/work-graph.js`,state:`Both`},{path:`src/work-desk.js`,state:`Both`},{path:`src/work.css`,state:`Both`},{path:`src/work-views.js`,state:`Both`},{path:`src/theme.css`,state:`Staged`},{path:`tests/work.spec.ts`,state:`Both`},{path:`src/new.ts`,state:`Untracked`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,state:`Changed`},{path:`99_Roadmap/02_Changes.md`},{path:`private/customers.md`},{path:`data/trace.bin`},{path:`data/large.log`},{path:`src/diff/queue.ts`},{path:`tests/cases/case-001.spec.ts`},{path:`tests/cases/case-002.spec.ts`},{path:`tests/cases/case-003.spec.ts`},{path:`tests/cases/case-004.spec.ts`},{path:`tests/cases/case-005.spec.ts`}],rest:[{folder:`tests/cases`,loaded:5,total:12}],documents:[{path:`README.md`,status:`Ready`,text:`# Atlas

コードの変更を読み、確かめ、共有するための製品です。

- [ロードマップ](docs/roadmap.md)
- [初期描画の計測結果](docs/render-report.md)
`},{path:`docs/render-report.md`,status:`Ready`,text:`# 初期描画の計測結果

[TSK-000184 の受入条件](acceptance.md#初期描画)に対する、試行ごとの計測結果です。

## 計測の条件

- 対象は 1万行の差分です。
- 同じ端末で5回測り、中央の値を使います。
- 計測の記録は [描画の計測コード](../src/diff/measure.ts) が残します。

## 結果

| 試行 | 変更 | 初期描画 | 目標との差 |
|---|---|---:|---:|
| ATM-000001 | すべての行を先に展開 | 2.4秒 | +1.4秒 |
| ATM-000002 | 先頭200行を先に描画 | 1.7秒 | +0.7秒 |

目標の **1.0秒以内** には、まだ届いていません。

![初期描画の推移](images/render-trend.svg)

## 残っている時間

残りの 0.7秒は、行の高さを測る処理と、配色の計算です。
続けるなら、残りの行の読み込み方を見直します。

## 参照

- [検索性能の測定結果](search-report.md)
- [公開前の確認項目](release-checklist.md)
- [社外秘の計測](../private/customers.md)
- [計測の考え方](https://example.com/measure)
`},{path:`docs/acceptance.md`,status:`Ready`,text:`# 受入条件

## 初期描画

1万行の差分を開いてから、先頭の行を読めるまでが1.0秒以内であること。

## 検索

権限のない記録を、検索の結果に出さないこと。

[計測結果へ戻る](render-report.md#結果)
`},{path:`docs/search-report.md`,status:`Ready`,text:`# 検索性能の測定結果

索引を更新した後、10万件の記録から0.3秒で結果を返しました。

## 権限の確認

権限のない記録は、件数にも含めていません。
`},{path:`docs/roadmap.md`,status:`Ready`,text:`# ロードマップ

## v1.8

大容量差分をすぐにレビューできる状態にします。予定日は12月24日です。

- 差分の表示を高速化
- レビュー履歴の検索を改善

## v1.9

共有画面の表示を改善します。
`},{path:`docs/images/render-trend.svg`,status:`Ready`,text:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120" width="320" height="120"><rect width="320" height="120" fill="#f4f6fa"/><path d="M40 30L160 62L280 86" fill="none" stroke="#2563eb" stroke-width="3"/><g font-family="sans-serif" font-size="12" fill="#1f2937"><text x="28" y="22">3.1s</text><text x="148" y="54">2.4s</text><text x="268" y="78">1.7s</text></g></svg>`},{path:`src/diff/render.ts`,status:`Ready`,text:`import {measure} from './measure'

/** 差分を描く。先頭の行を先に描き、残りは順に読み込む。 */
export function renderDiff(diff: DiffRow[]) {
  const start = performance.now();
  const rows = buildRows(diff.slice(0, 200));
  queueRemaining(diff, 200);
  view.render(rows);
  measure('initial', performance.now() - start);
  return view;
}
`},{path:`src/diff/measure.ts`,status:`Ready`,text:`/** 計測の記録を残す。 */
export function measure(name: string, ms: number) {
  records.push({ name, ms: Math.round(ms) });
}
`},{path:`src/preview/render.ts`,status:`Ready`,text:`export const preview = (rows: Row[]) => paint(rows.filter(visible));
`},{path:`tests/initial.spec.ts`,status:`Ready`,text:`test('先頭の200行を先に描く', () => {
  expect(count).toBe(200);
});
`},{path:`web/preview.html`,status:`Ready`,text:`<!doctype html>
<title>Preview</title>
<!-- この画面では実行しません -->
`},{path:`.gitignore`,status:`Ready`,text:`node_modules/
dist/
`},{path:`src/work-graph.js`,status:`Ready`,text:`/* src/work-graph.js */
`},{path:`src/work-desk.js`,status:`Ready`,text:`/* src/work-desk.js */
`},{path:`src/work.css`,status:`Ready`,text:`/* src/work.css */
`},{path:`src/work-views.js`,status:`Ready`,text:`/* src/work-views.js */
`},{path:`src/theme.css`,status:`Ready`,text:`/* src/theme.css */
`},{path:`tests/work.spec.ts`,status:`Ready`,text:`/* tests/work.spec.ts */
`},{path:`src/new.ts`,status:`Ready`,text:`export const ready = true;
`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,status:`Ready`,text:`# UC-000023　作業・変更・根拠を辿る

利用者が、作業の結果と変更の根拠を同じ版で確かめます。

[変更の記録](../../../99_Roadmap/02_Changes.md)から、もとの記録へ移れます。
`},{path:`99_Roadmap/02_Changes.md`,status:`Ready`,text:`# 変更一覧

| 変更 | 内容 |
|---|---|
| CHG-000083 | 全体の文書の見直し |
`},{path:`private/customers.md`,status:`Denied`},{path:`data/trace.bin`,status:`Binary`},{path:`data/large.log`,status:`TooLarge`},{path:`tests/cases/case-001.spec.ts`,status:`Ready`,text:`test('例 1', () => {});
`},{path:`tests/cases/case-002.spec.ts`,status:`Ready`,text:`test('例 2', () => {});
`},{path:`tests/cases/case-003.spec.ts`,status:`Ready`,text:`test('例 3', () => {});
`},{path:`tests/cases/case-004.spec.ts`,status:`Ready`,text:`test('例 4', () => {});
`},{path:`tests/cases/case-005.spec.ts`,status:`Ready`,text:`test('例 5', () => {});
`}]}},取得中:{model:{status:`Loading`,branch:`feature/ui-perf`,head:`e71bc28`,entries:[{path:`README.md`},{path:`docs/render-report.md`},{path:`docs/acceptance.md`},{path:`docs/search-report.md`},{path:`docs/roadmap.md`},{path:`docs/images/render-trend.svg`},{path:`src/diff/render.ts`,state:`Both`},{path:`src/diff/measure.ts`},{path:`src/preview/render.ts`,state:`Both`},{path:`tests/initial.spec.ts`,state:`Both`},{path:`web/preview.html`},{path:`.gitignore`},{path:`src/work-graph.js`,state:`Both`},{path:`src/work-desk.js`,state:`Both`},{path:`src/work.css`,state:`Both`},{path:`src/work-views.js`,state:`Both`},{path:`src/theme.css`,state:`Staged`},{path:`tests/work.spec.ts`,state:`Both`},{path:`src/new.ts`,state:`Untracked`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,state:`Changed`},{path:`99_Roadmap/02_Changes.md`},{path:`private/customers.md`},{path:`data/trace.bin`},{path:`data/large.log`},{path:`src/diff/queue.ts`},{path:`tests/cases/case-001.spec.ts`},{path:`tests/cases/case-002.spec.ts`},{path:`tests/cases/case-003.spec.ts`},{path:`tests/cases/case-004.spec.ts`},{path:`tests/cases/case-005.spec.ts`}],rest:[{folder:`tests/cases`,loaded:5,total:12}],documents:[{path:`README.md`,status:`Ready`,text:`# Atlas

コードの変更を読み、確かめ、共有するための製品です。

- [ロードマップ](docs/roadmap.md)
- [初期描画の計測結果](docs/render-report.md)
`},{path:`docs/render-report.md`,status:`Ready`,text:`# 初期描画の計測結果

[TSK-000184 の受入条件](acceptance.md#初期描画)に対する、試行ごとの計測結果です。

## 計測の条件

- 対象は 1万行の差分です。
- 同じ端末で5回測り、中央の値を使います。
- 計測の記録は [描画の計測コード](../src/diff/measure.ts) が残します。

## 結果

| 試行 | 変更 | 初期描画 | 目標との差 |
|---|---|---:|---:|
| ATM-000001 | すべての行を先に展開 | 2.4秒 | +1.4秒 |
| ATM-000002 | 先頭200行を先に描画 | 1.7秒 | +0.7秒 |

目標の **1.0秒以内** には、まだ届いていません。

![初期描画の推移](images/render-trend.svg)

## 残っている時間

残りの 0.7秒は、行の高さを測る処理と、配色の計算です。
続けるなら、残りの行の読み込み方を見直します。

## 参照

- [検索性能の測定結果](search-report.md)
- [公開前の確認項目](release-checklist.md)
- [社外秘の計測](../private/customers.md)
- [計測の考え方](https://example.com/measure)
`},{path:`docs/acceptance.md`,status:`Ready`,text:`# 受入条件

## 初期描画

1万行の差分を開いてから、先頭の行を読めるまでが1.0秒以内であること。

## 検索

権限のない記録を、検索の結果に出さないこと。

[計測結果へ戻る](render-report.md#結果)
`},{path:`docs/search-report.md`,status:`Ready`,text:`# 検索性能の測定結果

索引を更新した後、10万件の記録から0.3秒で結果を返しました。

## 権限の確認

権限のない記録は、件数にも含めていません。
`},{path:`docs/roadmap.md`,status:`Ready`,text:`# ロードマップ

## v1.8

大容量差分をすぐにレビューできる状態にします。予定日は12月24日です。

- 差分の表示を高速化
- レビュー履歴の検索を改善

## v1.9

共有画面の表示を改善します。
`},{path:`docs/images/render-trend.svg`,status:`Ready`,text:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120" width="320" height="120"><rect width="320" height="120" fill="#f4f6fa"/><path d="M40 30L160 62L280 86" fill="none" stroke="#2563eb" stroke-width="3"/><g font-family="sans-serif" font-size="12" fill="#1f2937"><text x="28" y="22">3.1s</text><text x="148" y="54">2.4s</text><text x="268" y="78">1.7s</text></g></svg>`},{path:`src/diff/render.ts`,status:`Ready`,text:`import {measure} from './measure'

/** 差分を描く。先頭の行を先に描き、残りは順に読み込む。 */
export function renderDiff(diff: DiffRow[]) {
  const start = performance.now();
  const rows = buildRows(diff.slice(0, 200));
  queueRemaining(diff, 200);
  view.render(rows);
  measure('initial', performance.now() - start);
  return view;
}
`},{path:`src/diff/measure.ts`,status:`Ready`,text:`/** 計測の記録を残す。 */
export function measure(name: string, ms: number) {
  records.push({ name, ms: Math.round(ms) });
}
`},{path:`src/preview/render.ts`,status:`Ready`,text:`export const preview = (rows: Row[]) => paint(rows.filter(visible));
`},{path:`tests/initial.spec.ts`,status:`Ready`,text:`test('先頭の200行を先に描く', () => {
  expect(count).toBe(200);
});
`},{path:`web/preview.html`,status:`Ready`,text:`<!doctype html>
<title>Preview</title>
<!-- この画面では実行しません -->
`},{path:`.gitignore`,status:`Ready`,text:`node_modules/
dist/
`},{path:`src/work-graph.js`,status:`Ready`,text:`/* src/work-graph.js */
`},{path:`src/work-desk.js`,status:`Ready`,text:`/* src/work-desk.js */
`},{path:`src/work.css`,status:`Ready`,text:`/* src/work.css */
`},{path:`src/work-views.js`,status:`Ready`,text:`/* src/work-views.js */
`},{path:`src/theme.css`,status:`Ready`,text:`/* src/theme.css */
`},{path:`tests/work.spec.ts`,status:`Ready`,text:`/* tests/work.spec.ts */
`},{path:`src/new.ts`,status:`Ready`,text:`export const ready = true;
`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,status:`Ready`,text:`# UC-000023　作業・変更・根拠を辿る

利用者が、作業の結果と変更の根拠を同じ版で確かめます。

[変更の記録](../../../99_Roadmap/02_Changes.md)から、もとの記録へ移れます。
`},{path:`99_Roadmap/02_Changes.md`,status:`Ready`,text:`# 変更一覧

| 変更 | 内容 |
|---|---|
| CHG-000083 | 全体の文書の見直し |
`},{path:`private/customers.md`,status:`Denied`},{path:`data/trace.bin`,status:`Binary`},{path:`data/large.log`,status:`TooLarge`},{path:`tests/cases/case-001.spec.ts`,status:`Ready`,text:`test('例 1', () => {});
`},{path:`tests/cases/case-002.spec.ts`,status:`Ready`,text:`test('例 2', () => {});
`},{path:`tests/cases/case-003.spec.ts`,status:`Ready`,text:`test('例 3', () => {});
`},{path:`tests/cases/case-004.spec.ts`,status:`Ready`,text:`test('例 4', () => {});
`},{path:`tests/cases/case-005.spec.ts`,status:`Ready`,text:`test('例 5', () => {});
`}]}},取得できない:{model:{status:`Failure`,branch:`feature/ui-perf`,head:`e71bc28`,entries:[{path:`README.md`},{path:`docs/render-report.md`},{path:`docs/acceptance.md`},{path:`docs/search-report.md`},{path:`docs/roadmap.md`},{path:`docs/images/render-trend.svg`},{path:`src/diff/render.ts`,state:`Both`},{path:`src/diff/measure.ts`},{path:`src/preview/render.ts`,state:`Both`},{path:`tests/initial.spec.ts`,state:`Both`},{path:`web/preview.html`},{path:`.gitignore`},{path:`src/work-graph.js`,state:`Both`},{path:`src/work-desk.js`,state:`Both`},{path:`src/work.css`,state:`Both`},{path:`src/work-views.js`,state:`Both`},{path:`src/theme.css`,state:`Staged`},{path:`tests/work.spec.ts`,state:`Both`},{path:`src/new.ts`,state:`Untracked`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,state:`Changed`},{path:`99_Roadmap/02_Changes.md`},{path:`private/customers.md`},{path:`data/trace.bin`},{path:`data/large.log`},{path:`src/diff/queue.ts`},{path:`tests/cases/case-001.spec.ts`},{path:`tests/cases/case-002.spec.ts`},{path:`tests/cases/case-003.spec.ts`},{path:`tests/cases/case-004.spec.ts`},{path:`tests/cases/case-005.spec.ts`}],rest:[{folder:`tests/cases`,loaded:5,total:12}],documents:[{path:`README.md`,status:`Ready`,text:`# Atlas

コードの変更を読み、確かめ、共有するための製品です。

- [ロードマップ](docs/roadmap.md)
- [初期描画の計測結果](docs/render-report.md)
`},{path:`docs/render-report.md`,status:`Ready`,text:`# 初期描画の計測結果

[TSK-000184 の受入条件](acceptance.md#初期描画)に対する、試行ごとの計測結果です。

## 計測の条件

- 対象は 1万行の差分です。
- 同じ端末で5回測り、中央の値を使います。
- 計測の記録は [描画の計測コード](../src/diff/measure.ts) が残します。

## 結果

| 試行 | 変更 | 初期描画 | 目標との差 |
|---|---|---:|---:|
| ATM-000001 | すべての行を先に展開 | 2.4秒 | +1.4秒 |
| ATM-000002 | 先頭200行を先に描画 | 1.7秒 | +0.7秒 |

目標の **1.0秒以内** には、まだ届いていません。

![初期描画の推移](images/render-trend.svg)

## 残っている時間

残りの 0.7秒は、行の高さを測る処理と、配色の計算です。
続けるなら、残りの行の読み込み方を見直します。

## 参照

- [検索性能の測定結果](search-report.md)
- [公開前の確認項目](release-checklist.md)
- [社外秘の計測](../private/customers.md)
- [計測の考え方](https://example.com/measure)
`},{path:`docs/acceptance.md`,status:`Ready`,text:`# 受入条件

## 初期描画

1万行の差分を開いてから、先頭の行を読めるまでが1.0秒以内であること。

## 検索

権限のない記録を、検索の結果に出さないこと。

[計測結果へ戻る](render-report.md#結果)
`},{path:`docs/search-report.md`,status:`Ready`,text:`# 検索性能の測定結果

索引を更新した後、10万件の記録から0.3秒で結果を返しました。

## 権限の確認

権限のない記録は、件数にも含めていません。
`},{path:`docs/roadmap.md`,status:`Ready`,text:`# ロードマップ

## v1.8

大容量差分をすぐにレビューできる状態にします。予定日は12月24日です。

- 差分の表示を高速化
- レビュー履歴の検索を改善

## v1.9

共有画面の表示を改善します。
`},{path:`docs/images/render-trend.svg`,status:`Ready`,text:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120" width="320" height="120"><rect width="320" height="120" fill="#f4f6fa"/><path d="M40 30L160 62L280 86" fill="none" stroke="#2563eb" stroke-width="3"/><g font-family="sans-serif" font-size="12" fill="#1f2937"><text x="28" y="22">3.1s</text><text x="148" y="54">2.4s</text><text x="268" y="78">1.7s</text></g></svg>`},{path:`src/diff/render.ts`,status:`Ready`,text:`import {measure} from './measure'

/** 差分を描く。先頭の行を先に描き、残りは順に読み込む。 */
export function renderDiff(diff: DiffRow[]) {
  const start = performance.now();
  const rows = buildRows(diff.slice(0, 200));
  queueRemaining(diff, 200);
  view.render(rows);
  measure('initial', performance.now() - start);
  return view;
}
`},{path:`src/diff/measure.ts`,status:`Ready`,text:`/** 計測の記録を残す。 */
export function measure(name: string, ms: number) {
  records.push({ name, ms: Math.round(ms) });
}
`},{path:`src/preview/render.ts`,status:`Ready`,text:`export const preview = (rows: Row[]) => paint(rows.filter(visible));
`},{path:`tests/initial.spec.ts`,status:`Ready`,text:`test('先頭の200行を先に描く', () => {
  expect(count).toBe(200);
});
`},{path:`web/preview.html`,status:`Ready`,text:`<!doctype html>
<title>Preview</title>
<!-- この画面では実行しません -->
`},{path:`.gitignore`,status:`Ready`,text:`node_modules/
dist/
`},{path:`src/work-graph.js`,status:`Ready`,text:`/* src/work-graph.js */
`},{path:`src/work-desk.js`,status:`Ready`,text:`/* src/work-desk.js */
`},{path:`src/work.css`,status:`Ready`,text:`/* src/work.css */
`},{path:`src/work-views.js`,status:`Ready`,text:`/* src/work-views.js */
`},{path:`src/theme.css`,status:`Ready`,text:`/* src/theme.css */
`},{path:`tests/work.spec.ts`,status:`Ready`,text:`/* tests/work.spec.ts */
`},{path:`src/new.ts`,status:`Ready`,text:`export const ready = true;
`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,status:`Ready`,text:`# UC-000023　作業・変更・根拠を辿る

利用者が、作業の結果と変更の根拠を同じ版で確かめます。

[変更の記録](../../../99_Roadmap/02_Changes.md)から、もとの記録へ移れます。
`},{path:`99_Roadmap/02_Changes.md`,status:`Ready`,text:`# 変更一覧

| 変更 | 内容 |
|---|---|
| CHG-000083 | 全体の文書の見直し |
`},{path:`private/customers.md`,status:`Denied`},{path:`data/trace.bin`,status:`Binary`},{path:`data/large.log`,status:`TooLarge`},{path:`tests/cases/case-001.spec.ts`,status:`Ready`,text:`test('例 1', () => {});
`},{path:`tests/cases/case-002.spec.ts`,status:`Ready`,text:`test('例 2', () => {});
`},{path:`tests/cases/case-003.spec.ts`,status:`Ready`,text:`test('例 3', () => {});
`},{path:`tests/cases/case-004.spec.ts`,status:`Ready`,text:`test('例 4', () => {});
`},{path:`tests/cases/case-005.spec.ts`,status:`Ready`,text:`test('例 5', () => {});
`}]}},権限なし:{model:{status:`Denied`,branch:`feature/ui-perf`,head:`e71bc28`,entries:[{path:`README.md`},{path:`docs/render-report.md`},{path:`docs/acceptance.md`},{path:`docs/search-report.md`},{path:`docs/roadmap.md`},{path:`docs/images/render-trend.svg`},{path:`src/diff/render.ts`,state:`Both`},{path:`src/diff/measure.ts`},{path:`src/preview/render.ts`,state:`Both`},{path:`tests/initial.spec.ts`,state:`Both`},{path:`web/preview.html`},{path:`.gitignore`},{path:`src/work-graph.js`,state:`Both`},{path:`src/work-desk.js`,state:`Both`},{path:`src/work.css`,state:`Both`},{path:`src/work-views.js`,state:`Both`},{path:`src/theme.css`,state:`Staged`},{path:`tests/work.spec.ts`,state:`Both`},{path:`src/new.ts`,state:`Untracked`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,state:`Changed`},{path:`99_Roadmap/02_Changes.md`},{path:`private/customers.md`},{path:`data/trace.bin`},{path:`data/large.log`},{path:`src/diff/queue.ts`},{path:`tests/cases/case-001.spec.ts`},{path:`tests/cases/case-002.spec.ts`},{path:`tests/cases/case-003.spec.ts`},{path:`tests/cases/case-004.spec.ts`},{path:`tests/cases/case-005.spec.ts`}],rest:[{folder:`tests/cases`,loaded:5,total:12}],documents:[{path:`README.md`,status:`Ready`,text:`# Atlas

コードの変更を読み、確かめ、共有するための製品です。

- [ロードマップ](docs/roadmap.md)
- [初期描画の計測結果](docs/render-report.md)
`},{path:`docs/render-report.md`,status:`Ready`,text:`# 初期描画の計測結果

[TSK-000184 の受入条件](acceptance.md#初期描画)に対する、試行ごとの計測結果です。

## 計測の条件

- 対象は 1万行の差分です。
- 同じ端末で5回測り、中央の値を使います。
- 計測の記録は [描画の計測コード](../src/diff/measure.ts) が残します。

## 結果

| 試行 | 変更 | 初期描画 | 目標との差 |
|---|---|---:|---:|
| ATM-000001 | すべての行を先に展開 | 2.4秒 | +1.4秒 |
| ATM-000002 | 先頭200行を先に描画 | 1.7秒 | +0.7秒 |

目標の **1.0秒以内** には、まだ届いていません。

![初期描画の推移](images/render-trend.svg)

## 残っている時間

残りの 0.7秒は、行の高さを測る処理と、配色の計算です。
続けるなら、残りの行の読み込み方を見直します。

## 参照

- [検索性能の測定結果](search-report.md)
- [公開前の確認項目](release-checklist.md)
- [社外秘の計測](../private/customers.md)
- [計測の考え方](https://example.com/measure)
`},{path:`docs/acceptance.md`,status:`Ready`,text:`# 受入条件

## 初期描画

1万行の差分を開いてから、先頭の行を読めるまでが1.0秒以内であること。

## 検索

権限のない記録を、検索の結果に出さないこと。

[計測結果へ戻る](render-report.md#結果)
`},{path:`docs/search-report.md`,status:`Ready`,text:`# 検索性能の測定結果

索引を更新した後、10万件の記録から0.3秒で結果を返しました。

## 権限の確認

権限のない記録は、件数にも含めていません。
`},{path:`docs/roadmap.md`,status:`Ready`,text:`# ロードマップ

## v1.8

大容量差分をすぐにレビューできる状態にします。予定日は12月24日です。

- 差分の表示を高速化
- レビュー履歴の検索を改善

## v1.9

共有画面の表示を改善します。
`},{path:`docs/images/render-trend.svg`,status:`Ready`,text:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120" width="320" height="120"><rect width="320" height="120" fill="#f4f6fa"/><path d="M40 30L160 62L280 86" fill="none" stroke="#2563eb" stroke-width="3"/><g font-family="sans-serif" font-size="12" fill="#1f2937"><text x="28" y="22">3.1s</text><text x="148" y="54">2.4s</text><text x="268" y="78">1.7s</text></g></svg>`},{path:`src/diff/render.ts`,status:`Ready`,text:`import {measure} from './measure'

/** 差分を描く。先頭の行を先に描き、残りは順に読み込む。 */
export function renderDiff(diff: DiffRow[]) {
  const start = performance.now();
  const rows = buildRows(diff.slice(0, 200));
  queueRemaining(diff, 200);
  view.render(rows);
  measure('initial', performance.now() - start);
  return view;
}
`},{path:`src/diff/measure.ts`,status:`Ready`,text:`/** 計測の記録を残す。 */
export function measure(name: string, ms: number) {
  records.push({ name, ms: Math.round(ms) });
}
`},{path:`src/preview/render.ts`,status:`Ready`,text:`export const preview = (rows: Row[]) => paint(rows.filter(visible));
`},{path:`tests/initial.spec.ts`,status:`Ready`,text:`test('先頭の200行を先に描く', () => {
  expect(count).toBe(200);
});
`},{path:`web/preview.html`,status:`Ready`,text:`<!doctype html>
<title>Preview</title>
<!-- この画面では実行しません -->
`},{path:`.gitignore`,status:`Ready`,text:`node_modules/
dist/
`},{path:`src/work-graph.js`,status:`Ready`,text:`/* src/work-graph.js */
`},{path:`src/work-desk.js`,status:`Ready`,text:`/* src/work-desk.js */
`},{path:`src/work.css`,status:`Ready`,text:`/* src/work.css */
`},{path:`src/work-views.js`,status:`Ready`,text:`/* src/work-views.js */
`},{path:`src/theme.css`,status:`Ready`,text:`/* src/theme.css */
`},{path:`tests/work.spec.ts`,status:`Ready`,text:`/* tests/work.spec.ts */
`},{path:`src/new.ts`,status:`Ready`,text:`export const ready = true;
`},{path:`02_UX/Definitions/UC-000023/uc_definition.md`,status:`Ready`,text:`# UC-000023　作業・変更・根拠を辿る

利用者が、作業の結果と変更の根拠を同じ版で確かめます。

[変更の記録](../../../99_Roadmap/02_Changes.md)から、もとの記録へ移れます。
`},{path:`99_Roadmap/02_Changes.md`,status:`Ready`,text:`# 変更一覧

| 変更 | 内容 |
|---|---|
| CHG-000083 | 全体の文書の見直し |
`},{path:`private/customers.md`,status:`Denied`},{path:`data/trace.bin`,status:`Binary`},{path:`data/large.log`,status:`TooLarge`},{path:`tests/cases/case-001.spec.ts`,status:`Ready`,text:`test('例 1', () => {});
`},{path:`tests/cases/case-002.spec.ts`,status:`Ready`,text:`test('例 2', () => {});
`},{path:`tests/cases/case-003.spec.ts`,status:`Ready`,text:`test('例 3', () => {});
`},{path:`tests/cases/case-004.spec.ts`,status:`Ready`,text:`test('例 4', () => {});
`},{path:`tests/cases/case-005.spec.ts`,status:`Ready`,text:`test('例 5', () => {});
`}]}},ファイルなし:{model:{status:`Ready`,branch:`feature/ui-perf`,head:`e71bc28`,entries:[],rest:[],documents:[]}}},着いた対象:{なし:{},計測結果:{arrival:{turn:1,item:`docs/render-report.md`,part:`at:e71bc28`},origin:`計画と作業へ戻る`},前の版の根拠:{arrival:{turn:2,item:`docs/render-report.md`,part:`at:8fd230c`},origin:`計画と作業へ戻る`},受入条件の見出し:{arrival:{turn:3,item:`docs/acceptance.md`,part:`#検索`},origin:`計画と作業へ戻る`},変更中のコード:{arrival:{turn:4,item:`src/diff/render.ts`},origin:`計画と作業へ戻る`},見つからない:{arrival:{turn:5,item:`docs/old-plan.md`},origin:`計画と作業へ戻る`},権限なし:{arrival:{turn:6,item:`private/customers.md`},origin:`計画と作業へ戻る`},大きなファイル:{arrival:{turn:7,item:`data/large.log`},origin:`計画と作業へ戻る`}}},view:{address:{内容:`content`,着いた対象:`arrival`},hint:`「着いた対象」で、別の画面から開いた場面を選べます。計測結果の文書には、相対リンク・見つからない参照・権限のない参照があります。`}},{open:s,screenOf:c}=Assembly,l=o.view.unsaved,u=l===void 0?void 0:{id:`SCR-000029`,method:l},d=e=>c(e.made,e.scenes,u);s(d({made:o,scenes:a}),[{key:`UI-000021.Files`,from:`UI-000021`,at:`Files`,when:`access.stage が "Start" または access.stage が "Work"・access.stage が "Work" かつ current が "files" かつ filesModel がある`,sample:d(Assembly.UI_000021_sample)}],`SCR-000029`)})(Design,Assembly.SCR_000029,Design.jsx);