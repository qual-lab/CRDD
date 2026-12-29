/**
 * @packageDocumentation
 * @responsibility 正式な定義の表示用の計算が、境界の入力でも決めた表示になり、入力を変えず、同じ入力に同じ結果を返すことを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope UDC-000001・000002・000004・000007 と SCR-000021 の算出値（properties の get）と、その描画
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { must } from "../../../src/contracts/must.ts";
import { load, product, said, type Free } from "../../support/official.ts";
const { renderToStaticMarkup: html } = await import("react-dom/server"),
  { createElement: h } = await import("react"),
  { logical } = await load("generator/design"),
  { default: screen } = await import(
    pathToFileURL(
      join(
        product.screens.find((x) => x.id === "SCR-000021").dir,
        "definition.ts",
      ),
    ).href
  );
/** 部品・画面の計算。入力は深く凍らせて渡し、書き換えたら止まるようにする。 */
const frozen = (v: Free): Free => {
  if (v && typeof v === "object") {
    for (const x of Object.values(v)) frozen(x);
    Object.freeze(v);
  }
  return v;
};
const of = (key: string) => {
  const { computed } =
    key === "SCR-000021"
      ? {
          computed: Object.fromEntries(
            Object.entries<Free>(screen.properties).flatMap(([k, p]) =>
              typeof p.get === "function" ? [[k, p.get]] : [],
            ),
          ),
        }
      : logical.definitions.find((d: Free) => d.owner === key);
  return (name: string, scope: Free) => {
    const once = computed[name](frozen(scope));
    assert.deepEqual(computed[name](scope), once, `${key}.${name}`);
    return said(once);
  };
};
/** 描いた内容の文字。読み上げだけの文字も含む。 */
const words = (x: string) =>
    x
      .replace(/<svg.*?<\/svg>/gs, "")
      .replace(/<[^>]+>/g, "")
      .replaceAll("&amp;", "&"),
  draw = async (key: string, props: Free) =>
    html(h((await load(`@ui/Workbench/${key}`))[key], props)),
  f = () => {};
test("変更ファイルの行：競合だけ文字を添え、知らない種別は —、フォルダーは境界を超えたときだけ短くする", async () => {
  const c = of("ChangedFileItem"),
    folder = (path: string) => c("folder", { path });
  assert.deepEqual(
    ["Added", "Conflicted", "Submodule", "Unknown", "Moved"].map((kind) => [
      c("changeMark", { kind }),
      c("changeName", { kind }),
    ]),
    [
      ["A", "追加"],
      ["!", "競合"],
      ["S", "サブモジュール"],
      ["—", "種別不明"],
      ["—", "種別不明"],
    ],
  );
  assert.equal(folder("README.md"), "./");
  assert.equal(c("fileName", { path: "README.md" }), "README.md");
  assert.equal(c("fileName", { path: "a/b/c.ts" }), "c.ts");
  const at = (parts: number, length: number) => {
    const head = "a/".repeat(parts - 1);
    return `${head}${"b".repeat(length - head.length - 1)}/`;
  };
  // 4階層・31文字で初めて短くする。3階層は長くても、30文字ちょうどは4階層でも、そのまま。
  for (const [parts, length, short] of [
    [3, 31, false],
    [3, 60, false],
    [4, 30, false],
    [4, 31, true],
  ] as const) {
    const dir = at(parts, length);
    assert.equal(dir.length, length);
    assert.equal(
      folder(`${dir}x.ts`),
      short ? `a/…/${dir.split("/").at(-2)}/` : dir,
      `${parts}階層 ${length}文字`,
    );
  }
  const row = await draw("ChangedFileItem", {
    kind: "Conflicted",
    path: "README.md",
    selected: false,
    onSelect: f,
  });
  assert.match(words(row), /! 競合.*README\.md.*\.\//);
});
test("判断待ちの行：期限の段階を文字でも示し、依頼元・補足・参照がないときは区切りも描かない", async () => {
  const c = of("AttentionItem");
  assert.deepEqual(
    ["Overdue", "Today", "Later"].map((due) => c("dueName", { due })),
    ["期限切れ", "今日が期限", "期限"],
  );
  const base = { due: "Overdue", deadline: "12/20", title: "確認する" },
    bare = words(await draw("AttentionItem", base)),
    full = words(
      await draw("AttentionItem", {
        ...base,
        references: ["T-1", "T-2"],
        requester: "担当",
        supporting: "補足",
      }),
    );
  assert.match(bare, /期限切れ　12\/20/);
  assert.doesNotMatch(bare, /依頼元| · |←/);
  assert.match(full, /12\/20 · T-1 ← 元 T-2.*確認する.*依頼元　担当　補足/);
  assert.doesNotMatch(
    words(await draw("AttentionItem", { ...base, supporting: "補足" })),
    /依頼元|　補足/,
  );
});
test("作業の行：進み具合を算出できるときだけ割合を示し、できないときは件数を示す", async () => {
  const c = of("WorkDependencyItem"),
    p = (done: number | null, total: number, more = {}) => ({
      progress: { title: "進み具合", done, total, unit: "タスク", ...more },
    });
  for (const [scope, known, text] of [
    [p(2, 6), true, "2 / 6 タスク"],
    [p(0, 6), true, "0 / 6 タスク"],
    [p(0, 0), false, undefined],
    [p(null, 6), false, undefined],
    [p(Number.NaN, 6), false, undefined],
    [p(2, 6, { unit: undefined }), true, undefined],
    [p(2, 6, { value: "約3割" }), true, "約3割"],
    [{ progress: undefined }, false, undefined],
  ] as const)
    assert.deepEqual(
      [c("known", scope), c("progressText", scope)],
      [known, text],
      JSON.stringify(scope),
    );
  const row = (progress?: object) =>
    draw("WorkDependencyItem", {
      identifier: "O-1",
      name: "目標",
      count: "6 タスク",
      ...(progress ? { progress } : {}),
    }).then(words);
  const [normal, zero, unknown, none] = await Promise.all([
    row(p(2, 6).progress),
    row(p(0, 6).progress),
    row(p(null, 6, { unavailable: "算出できない" }).progress),
    row(),
  ]);
  assert.equal(normal?.match(/6 タスク/g)?.length, 1, normal);
  assert.match(must(normal), /2 \/ 6 タスク/);
  assert.match(must(zero), /0 \/ 6 タスク/);
  assert.match(must(unknown), /算出できない.*6 タスク|6 タスク.*算出できない/);
  assert.match(must(none), /6 タスク/);
});
test("実行モニター：現在の作業領域を先頭に置き、取得できないときは 0 件と書かない", () => {
  const c = of("ExecutionMonitor"),
    run = (key: string, workspace: string, state: string) => ({
      key,
      workspace,
      state,
    }),
    workspaces = ["a", "b", "c"].map((key) => ({
      key,
      name: key.toUpperCase(),
    })),
    scope = (source: Free, current = "b") => ({
      source,
      workspaces,
      current,
      repository: "R",
    }),
    ready = scope({
      status: "Ready",
      runs: [
        run("1", "a", "Running"),
        run("2", "a", "Waiting"),
        run("3", "c", "Running"),
      ],
    });
  assert.deepEqual(c("total", ready), { running: 2, waiting: 1 });
  assert.deepEqual(
    c("places", ready).map((p: Free) => [p.key, p.current, p.count.total]),
    [
      ["b", true, 0],
      ["a", false, 2],
      ["c", false, 1],
    ],
  );
  assert.equal(
    c("summary", ready),
    "B：実行・判断待ちなし\nR：実行中 2、判断待ち 1",
  );
  assert.equal(
    c("entranceName", ready),
    "実行モニター · B：実行・判断待ちなし ／ R：実行中 2、判断待ち 1",
  );
  assert.equal(c("status", ready), undefined);
  for (const [status, text] of [
    ["Loading", "取得中"],
    ["Failure", "取得不能"],
    ["Denied", "閲覧範囲外"],
  ]) {
    const s = scope({ status });
    assert.equal(c("status", s), text);
    assert.equal(c("summary", s), `B：${text}\nR：${text}`);
    assert.deepEqual(
      c("places", s).map((p: Free) => p.key),
      ["b"],
    );
  }
});
test("ソース管理：行ごとの選択と行数、確認の文、除外パターンの働きを決める", () => {
  const c = of("SCR-000021"),
    file = (path: string, kind: string, ...lines: Free[]) => ({
      path,
      kind,
      lines,
    }),
    add = { before: null, after: "x" },
    del = { before: "x", after: null },
    a = file("a", "M", add, add, del),
    b = file("b", "!", del),
    list = (active: string[], ...files: Free[]) => ({ files, active });
  // 隠れた行（files にない path）が選択中でも、見えている行の選択だけを示す。
  assert.deepEqual(c("changesRows", { changes: list(["b", "hidden"], a, b) }), [
    { path: "a", kind: "Modified", selected: false },
    { path: "b", kind: "Conflicted", selected: true },
  ]);
  assert.deepEqual(c("reviewRows", { review: list([], a, b) }), [
    { path: "a", kind: "Modified", selected: false, added: 2, removed: 1 },
    { path: "b", kind: "Conflicted", selected: false, added: 0, removed: 1 },
  ]);
  assert.deepEqual(c("indexRows", { index: list([]) }), []);
  assert.deepEqual(c("stagedLines", { model: { index: [a, b] } }), {
    added: 2,
    removed: 2,
  });
  assert.deepEqual(c("commitLines", { current: undefined }), {
    added: 0,
    removed: 0,
  });
  assert.deepEqual(c("stagedPaths", { model: { index: [a, b] } }), ["a", "b"]);
  for (const [raw, text] of [
    ["dist/", "除外 · フォルダ"],
    ["*.log", "除外 · パターンに一致する項目"],
    ["!keep/", "再包含 · フォルダ"],
    ["!a.log", "再包含 · パターンに一致する項目"],
  ])
    assert.equal(c("ruleMeaning", { rule: { raw } }), text);
  assert.equal(c("ruleMeaning", { rule: undefined }), undefined);
  const leave = (leaving: Free) => c("leaveText", { leaving });
  assert.equal(leave(undefined), undefined);
  assert.match(leave({ kind: "draft" }).loss, /ファイルは残ります/);
  assert.equal(
    leave({ kind: "leave", draft: true, pattern: true }).loss,
    "コミットメッセージの下書きと追加中の除外パターンを消して移ります。",
  );
  assert.equal(
    leave({ kind: "leave", draft: false, pattern: true }).loss,
    "追加中の除外パターンを消して移ります。",
  );
  const lose = (losing: Free) => c("loseText", { losing }),
    paths = { paths: ["a", "b"], partial: ["b"] };
  assert.equal(lose(undefined), undefined);
  assert.match(
    lose({ kind: "discard", ...paths }).loss,
    /^2件：a、b。.*失います/,
  );
  assert.match(
    lose({ kind: "unstage", ...paths }).loss,
    /^2件：a、b。b のステージだけの編集は失われます/,
  );
  assert.deepEqual(
    ["discard", "unstage", "stage"].map(
      (kind) => lose({ kind, ...paths }).action,
    ),
    ["変更を破棄", "ステージ解除", "置き換える"],
  );
  assert.match(
    lose({ kind: "rule", raw: "*.log" }).loss,
    /^\*\.log のみを利用者設定から削除/,
  );
});
