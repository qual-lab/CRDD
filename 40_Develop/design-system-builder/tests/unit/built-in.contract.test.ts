/**
 * @packageDocumentation
 * @responsibility 組み込みの描画要素の契約：役割ごとに受ける値・通知・公開の処理が決まり、合わない組み合わせを、配置の場所とともに拒むことを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 構成の検査と、組み込みの契約
 * @boundary メモリ内。ファイル・描画は使わない
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtIn, builtIns, isBuiltIn } from "../../src/contracts/built-in.ts";
import {
  all,
  bind,
  call,
  choose,
  event,
  present,
  raised,
  type Placed,
} from "../../src/contracts/composition.ts";
import { plan, type Subject } from "../../src/contracts/placement.ts";
const subject = (
  composition: Placed,
  more: Partial<Subject> = {},
): Subject => ({
  where: "Rack",
  name: "Rack",
  types: { Row: { id: "text", text: "text" } },
  inputs: {
    label: "text",
    note: "text?",
    rows: "Row[]",
    open: "boolean?",
    onPick: { type: "event", args: ["text"] },
    onSwitch: { type: "event", args: ["boolean"] },
    onClose: { type: "event" },
  },
  computed: {},
  composition,
  ...more,
});
const said = (composition: Placed, more?: Partial<Subject>): string => {
  try {
    plan(subject(composition, more), () => undefined);
    return "";
  } catch (e) {
    // 土台の入力をすべて使う構成だけではないため、未接続の知らせは除く。
    const left = (e as Error).message
      .split("\n")
      .filter((x) => !x.includes("未接続の入力・操作"));
    return left.length > 1 ? left.join("\n") : "";
  }
};
const button = (props: object, id = "Press"): Placed => ({
  part: id,
  of: "@Region",
  props: { role: "Button", ...props },
});
test("組み込みは5種だけで、部品の名前とは印で見分ける", () => {
  assert.deepEqual(builtIns, ["Region", "Text", "Image", "Input", "Shape"]);
  assert.ok(isBuiltIn("@Region"));
  assert.ok(!isBuiltIn("Region"));
  for (const x of ["@Panel", "@region", "@"])
    assert.match(
      said({ part: "Any", of: x } as Placed),
      /Any/,
      `${x} を受けた`,
    );
});
test("役割の違う要素を一つの構成に置いても、それぞれの契約で通る", () => {
  assert.equal(
    said({
      part: "Body",
      of: "@Region",
      props: { role: "Section", label: bind("label") },
      children: [
        button({ label: bind("label"), onPress: event("onClose") }),
        {
          part: "Tick",
          of: "@Input",
          props: {
            role: "Checkbox",
            checked: choose("open", true, false),
            onCheck: event("onSwitch", raised()),
          },
        },
        {
          part: "Word",
          of: "@Input",
          props: {
            role: "Text",
            value: bind("label"),
            onEdit: event("onPick", raised()),
          },
        },
        {
          part: "Bar",
          of: "@Region",
          props: { role: "ProgressBar", value: 1, max: 4 },
        },
        {
          part: "Mark",
          of: "@Shape",
          props: { role: "Line", points: [0, 0, 4, 4] },
        },
        { part: "Note", of: "@Text", children: [{ value: bind("note") }] },
      ],
    }),
    "",
  );
});
for (const [name, given, expected] of [
  [
    "意味を持たない領域の、押したときの通知",
    { part: "Box", of: "@Region", props: { onPress: event("onClose") } },
    /Box[\s\S]*onPress/,
  ],
  [
    "進み具合の領域の、押したときの通知",
    {
      part: "Bar",
      of: "@Region",
      props: { role: "ProgressBar", value: 1, onPress: event("onClose") },
    },
    /Bar[\s\S]*onPress/,
  ],
  ["ボタンの数量", button({ value: 3 }), /Press[\s\S]*value/],
  [
    "チェックの、書く入力の値",
    {
      part: "Tick",
      of: "@Input",
      props: { role: "Checkbox", checked: true, value: "x" },
    },
    /Tick[\s\S]*value/,
  ],
  [
    "書く入力の、欠けた値",
    { part: "Word", of: "@Input", props: { role: "Text" } },
    /必須の入力がない[\s\S]*value/,
  ],
  [
    "チェックの、欠けた印",
    { part: "Tick", of: "@Input", props: { role: "Checkbox" } },
    /必須の入力がない[\s\S]*checked/,
  ],
  [
    "知らない役割",
    { part: "Box", of: "@Region", props: { role: "Card" } },
    /Box[\s\S]*(role|役割)/,
  ],
  [
    "文字の、領域の役割",
    { part: "Word", of: "@Text", props: { role: "Button" } },
    /Word[\s\S]*(role|役割)/,
  ],
  ["型の違う値", button({ disabled: "yes" }), /Press[\s\S]*disabled/],
  ["決まった並びにない値", button({ popup: "Panel" }), /Press[\s\S]*popup/],
  [
    "型の違う操作の値",
    {
      part: "Tick",
      of: "@Input",
      props: {
        role: "Checkbox",
        checked: true,
        onCheck: event("onPick", raised()),
      },
    },
    /Tick[\s\S]*onCheck/,
  ],
  [
    "操作が渡さない値",
    button({ onPress: event("onPick", raised(1)) }),
    /操作が渡さない値/,
  ],
  [
    "中身を持てない画像",
    { part: "Face", of: "@Image", children: [{ value: "x" }] },
    /Face/,
  ],
  [
    "置いていない部位を指す参照",
    {
      part: "Box",
      of: "@Region",
      props: { role: "Group", labelledBy: "Head" },
    },
    /Box[\s\S]*Head/,
  ],
  [
    "名前の重なる配置",
    {
      part: "Box",
      of: "@Region",
      children: [
        { part: "Word", of: "@Text", children: [{ value: "a" }] },
        { part: "Word", of: "@Text", children: [{ value: "b" }] },
      ],
    },
    /Word/,
  ],
  [
    "Web の要素の名前と属性",
    { part: "Box", of: "@Region", props: { tag: "div", className: "x" } },
    /Box[\s\S]*(tag|className)/,
  ],
] as const satisfies readonly (readonly [string, unknown, RegExp])[])
  test(`${name}は、配置の場所を示して拒む`, () =>
    assert.match(said(given as unknown as Placed), expected));
test("同じ部位を2か所に置くときは、二つ目に名前（id）を書けば通り、処理から別々に呼べる", () => {
  const word = (text: string, id?: string): Placed => ({
    part: "Word",
    of: "@Text",
    ...(id ? { id } : {}),
    children: [{ value: text }],
  });
  assert.equal(
    said({
      part: "Box",
      of: "@Region",
      children: [word("a"), word("b", "Second")],
    }),
    "",
  );
});
test("公開の処理は、その役割が持つものだけを、配置の名前で呼べる", () => {
  const at = (role: string, method: string) =>
    said({
      part: "Box",
      of: "@Region",
      children: [
        { part: "Pane", of: "@Region", props: { role } } as Placed,
        button({ onPress: call(`Pane.${method}`) }),
      ],
    });
  assert.equal(at("Canvas", "fit"), "");
  assert.equal(at("Menu", "focus"), "");
  assert.match(at("Menu", "fit"), /fit/);
  assert.match(at("Section", "dismiss"), /dismiss/);
});
test("状態で変わる役割は、どの役割でも受ける値だけを通す", () => {
  const box = (props: object): string =>
    said({
      part: "Box",
      of: "@Region",
      props: { role: choose("open", "Alert", "Status"), ...props },
    } as Placed);
  assert.equal(box({ busy: true }), "");
  assert.match(box({ onPress: event("onClose") }), /onPress/);
});
test("省略できる値は、確かめてから、必ず要る入力へ渡す", () => {
  const word = (more: object): Placed =>
    ({
      part: "Word",
      of: "@Input",
      props: { role: "Text", value: bind("note") },
      ...more,
    }) as Placed;
  assert.match(said(word({})), /省略できる値/);
  assert.equal(said(word({ when: all(present("note"), bind("open")) })), "");
});
test("役割の契約は、ほかの役割の値を持たない", () => {
  const inputs = (role: string) =>
    Object.keys(builtIn("@Region", [role])?.inputs ?? {});
  assert.ok(inputs("Button").includes("onPress"));
  assert.ok(!inputs("Button").includes("contentWidth"));
  assert.ok(inputs("Canvas").includes("contentWidth"));
  assert.ok(!inputs("Canvas").includes("pressed"));
  // 要素を持たない範囲は、領域に共通の値も持たない。
  assert.ok(!inputs("Target").includes("onScroll"));
  assert.deepEqual(
    inputs("ScrollBar").filter((x) => x !== "role" && x !== "children"),
    ["orientation"],
  );
});
