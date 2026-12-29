/**
 * @packageDocumentation
 * @responsibility 図柄の利用先を、定義が配置へ渡す値から集めることを検証する。
 * @trace ERB-UT-054
 * @level UT
 * @scope contracts/placement の icons
 * @boundary メモリ内
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  bind,
  choose,
  type Placed,
  type Value,
} from "../../src/contracts/composition.ts";
import { plan, type Target } from "../../src/contracts/placement.ts";

const mark: Target = {
    owner: "Mark",
    variants: ["Primary"],
    variant: "Primary",
    types: {},
    methods: {},
    hidden: [],
    inputs: { icon: "IconKey?" },
  },
  row: Target = {
    ...mark,
    owner: "Rows",
    types: { Row: { icon: "IconKey", label: "text" } },
    inputs: { rows: "Row[]" },
  };
const read = (props: Readonly<Record<string, Value>>, of = "Mark"): string[] =>
  plan(
    {
      where: "Rack",
      name: "Rack",
      types: { Row: { icon: "IconKey" } },
      inputs: { icon: "IconKey", row: "Row", open: "boolean" },
      computed: { picked: () => "down" },
      typed: { picked: "IconKey" },
      composition: { part: "Head", of, props } satisfies Placed,
    },
    (name) => ({ Mark: mark, Rows: row })[name.split(".")[0] ?? ""],
  ).icons.map(
    ({ key, at, to, either }) =>
      `${key ?? "動的"} ${at} → ${to}${either ? "?" : ""}`,
  );
test("配置へ渡したキーを、受け取る部品とともに集める", () => {
  assert.deepEqual(read({ icon: "search" }), ["search Head → Mark"]);
});
test("条件で選ぶ図柄は両方を集め、条件によることを示す", () => {
  assert.deepEqual(read({ icon: choose("open", "down", "right") }), [
    "down Head → Mark?",
    "right Head → Mark?",
  ]);
});
test("並びの中に書いた図柄も集める", () => {
  assert.deepEqual(read({ rows: [{ icon: "fit", label: "x" }] }, "Rows"), [
    "fit Head → Rows",
  ]);
});
test("使う側から受けた図柄は、置く部品の利用に数えない。計算して選ぶ図柄は、動的と示す", () => {
  assert.deepEqual(read({ icon: bind("icon") }), []);
  assert.deepEqual(read({ icon: bind("row.icon") }), []);
  assert.deepEqual(read({ icon: bind("picked") }), ["動的 Head → Mark"]);
});
