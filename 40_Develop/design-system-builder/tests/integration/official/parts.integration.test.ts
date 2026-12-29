/**
 * @packageDocumentation
 * @responsibility 正式な定義の部品のうち、状態・算出値・処理を定義に置いた代表の部品が、画面の実装を使わずに同じ判断をし、描画がその判断のとおりになることを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope Accordion・ProgressBar・Application の算出値と処理、公開入力の組、描画
 * @boundary リポジトリ内の一時領域と子プロセス。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { behave } from "../../../src/renderers/web/behave.ts";
import { builder } from "../../support/area.ts";
import { context, load, type Free } from "../../support/official.ts";
const { renderToStaticMarkup: html } = await import("react-dom/server"),
  { createElement: h } = await import("react"),
  { project } = await load("build/types"),
  { logical } = await load("generator/design"),
  definition = (key: string): Free =>
    logical.definitions.find((d: Free) => d.owner === key),
  part = async (key: string) => (await load(`@ui/Standard/${key}`))[key];
/** 定義の算出値と処理だけで動かす。表示の更新は、状態を入れ替えて作り直すことで代える。 */
function accordion(props: Free) {
  const d = definition("Accordion"),
    rules = {
      getters: d.computed,
      methods: Object.fromEntries(
        Object.entries<Free>(d.methods).map(([k, m]) => [k, m.run ?? m]),
      ),
    },
    heard: Free[] = [],
    given = { mode: "Multiple", ...props };
  let own = d.states.own.initial(given);
  return {
    heard,
    now: () =>
      behave(
        rules,
        { ...given, own },
        {
          setOwn: (v: Free) => {
            own = v;
          },
          onExpandedChange: (v: Free) => heard.push(v),
        },
      ) as Free,
  };
}
const items = [
  { id: "a", title: "甲", body: "" },
  { id: "b", title: "乙", body: "" },
  { id: "c", title: "丙", body: "", disabled: true },
];
test("Accordion：開く項目は定義だけで決まり、一回の操作を一回だけ外へ伝える", () => {
  const many = accordion({ items, defaultExpanded: ["c", "b"] });
  assert.deepEqual(many.now().get(), ["c", "b"]);
  many.now().turn("a", true);
  assert.deepEqual(many.now().get(), ["c", "b", "a"]);
  many.now().collapseAll();
  // 無効の項目は、一括でも開閉しない。
  assert.deepEqual(many.now().get(), ["c"]);
  many.now().expandAll();
  assert.deepEqual(many.now().get(), ["c", "a", "b"]);
  assert.deepEqual(many.heard, [["c", "b", "a"], ["c"], ["c", "a", "b"]]);
  const one = accordion({ items, mode: "Single", defaultExpanded: ["a", "b"] });
  assert.deepEqual(one.now().get(), ["a"]);
  one.now().turn("b", true);
  assert.deepEqual(one.now().get(), ["b"]);
  one.now().set(["a", "b"]);
  assert.deepEqual(one.now().get(), ["b"]);
  one.now().expandAll();
  assert.deepEqual(one.heard, [["b"], ["b"]]);
  // 利用側が集合を持つときは、伝えるだけで、自身では変えない。
  const held = accordion({ items, expanded: ["a"] });
  held.now().turn("a", false);
  assert.deepEqual([held.now().get(), held.heard], [["a"], [[]]]);
});
test("ProgressBar：0％・算出できない・範囲の外を、定義の計算と描画の両方で区別する", async () => {
  const d = definition("ProgressBar"),
    Bar = await part("ProgressBar"),
    amount = (done: number | null, total: number) =>
      d.computed.amount({ done, total }),
    draw = (props: Free) => html(h(Bar, { title: "確認済み", ...props }));
  for (const [done, total, ratio] of [
    [0, 30, 0],
    [19, 30, 19 / 30],
    [30, 30, 1],
    [45, 30, 1],
    [-3, 30, 0],
  ] as const) {
    assert.deepEqual(amount(done, total), { done, total, ratio });
    const made = draw({ done, total });
    assert.match(
      made,
      new RegExp(`aria-valuemax="${total}" aria-valuenow="${done}"`),
    );
    assert.ok(made.includes(`style="width:${ratio * 100}%`), made);
    assert.ok(made.includes(`${done} / ${total}`), made);
  }
  for (const [done, total] of [
    [null, 30],
    [0, 0],
    [1, -1],
    [Number.NaN, 30],
    [1, Number.POSITIVE_INFINITY],
  ] as const) {
    assert.equal(amount(done, total), undefined);
    const made = draw({ done, total });
    assert.doesNotMatch(made, /role="progressbar"/);
    assert.match(made, /未算出/);
  }
  // 見出しを出さないときも、何の進み具合かは読み上げに残る。
  assert.match(draw({ done: null, total: 0, showTitle: false }), /確認済み/);
  assert.match(
    draw({ done: 1, total: 2, showTitle: false }),
    /aria-label="確認済み"/,
  );
  assert.match(draw({ done: 1, total: 2, tone: "Warning" }), /"warning"/);
  assert.match(draw({ done: 1, total: 2, value: "半分" }), /半分/);
  assert.match(draw({ done: null, total: 2, unavailable: "集計前" }), /集計前/);
});
test("Application：狭い幅で外す帯と、移すメニューの項目を、定義の計算だけで決める", () => {
  const { sideShown, menu } = definition("Application").computed,
    a = { id: "a", label: "甲", icon: "files", current: true },
    // 狭い幅のメニューは、図柄を持たない。
    entry = (x: Free) => ({
      id: x.id,
      label: x.label,
      current: false,
      disabled: false,
    }),
    b = { id: "b", label: "乙", icon: "files", disabled: true };
  assert.deepEqual(
    [true, false].map((narrow) => sideShown({ narrow })),
    [false, true],
  );
  assert.deepEqual(menu({}), []);
  assert.deepEqual(menu({ functionBarContent: { items: [a] } }), [
    { ...entry(a), current: true },
  ]);
  // 現在地・可否を保ち、本人の入口は末尾に、名前だけで加える。
  assert.deepEqual(
    menu({
      functionBarContent: {
        items: [a],
        secondary: [b],
        profile: { id: "me", label: "本人", content: "印" },
      },
    }),
    [
      { ...entry(a), current: true },
      { ...entry(b), disabled: true },
      entry({ id: "me", label: "本人" }),
    ],
  );
});
test("集合を利用側が持つ Accordion は、変更の通知と組でだけ使える", () => {
  const dir = join(context.work, "accordion-contract");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "contract.tsx"),
    `import {Accordion} from '@ui/Standard/Accordion'
const items=[{id:'a',title:'A',body:'a'}],set=(_:readonly string[])=>{}
export const ok=[
 <Accordion items={items}/>,
 <Accordion items={items} defaultExpanded={['a']} onExpandedChange={set}/>,
 <Accordion items={items} expanded={['a']} onExpandedChange={set}/>,
]
export const rejected=[
 // @ts-expect-error 変更を受け取らずに、集合だけを渡せない
 <Accordion items={items} expanded={['a']}/>,
 // @ts-expect-error 利用側が持つ集合と、部品の初期値は一緒に渡せない
 <Accordion items={items} expanded={['a']} defaultExpanded={['a']} onExpandedChange={set}/>,
]
`,
  );
  writeFileSync(join(dir, "assets.d.ts"), "declare module '*.css'\n");
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      extends: project(context).replaceAll("\\", "/"),
      include: ["contract.tsx", "assets.d.ts"],
    }),
  );
  try {
    execFileSync(
      process.execPath,
      [
        join(builder, "node_modules/typescript/bin/tsc"),
        "-p",
        join(dir, "tsconfig.json"),
      ],
      { encoding: "utf8", stdio: "pipe" },
    );
  } catch (e) {
    assert.fail(`${(e as Free).stdout}${(e as Free).stderr}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
