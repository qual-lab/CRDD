/**
 * @packageDocumentation
 * @responsibility 画面を増やしても、画面一つの束と探索が大きくならず、共通の枠の探索と出力が画面の数に見合って増えることを、画面の数だけが違う架空の製品で確かめる。時間は機器で変わるため、量だけを比べる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 生成物の構成と画面遷移の抽出の拡張性
 * @boundary 子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { area, builder, clean, generate, run } from "../support/area.ts";
import { quay } from "../support/flow.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { scaled, withScreens } from "../support/scale.ts";

after(clean);
const counts = [4, 8, 16] as const;
type Move = { kind: string; to: string };
type Size = {
  screen: number;
  shared: number;
  states: Record<string, number>;
  moves: readonly Move[];
};
const sizes = new Map<number, Size>();
before(async () => {
  for (const count of counts) {
    const root = area(`scale-${count}`),
      flow = area(`scale-${count}-flow`),
      out = join(root, "04_UI/Design_System");
    writeDefinitions(root, withScreens(count));
    const [made, read] = await Promise.all([
      generate(root),
      run([
        join(builder, "tests/support/flow-of.ts"),
        join(root, "04_UI/Definitions"),
        quay,
        flow,
      ]),
    ]);
    assert.equal(made.code, 0, made.error);
    assert.equal(read.code, 0, read.error);
    const { states, book } = JSON.parse(
        readFileSync(join(flow, "flow.json"), "utf8"),
      ) as {
        states: Record<string, number>;
        book: { flows: readonly { id: string; moves: readonly Move[] }[] };
      },
      js = (at: string) =>
        readdirSync(join(out, at))
          .filter((x) => x.endsWith(".js"))
          .reduce((n, x) => n + statSync(join(out, at, x)).size, 0);
    sizes.set(count, {
      screen: js(`Screens/${scaled(1)}`),
      shared: js("Products/Quay"),
      states,
      moves: book.flows.find((x) => x.id === quay)?.moves ?? [],
    });
  }
});
test("行き先が、手元に残す姿の数より多くても、着くたびに姿を作り直さない", async () => {
  const root = area("scale-many"),
    to = area("scale-many-flow");
  writeDefinitions(root, withScreens(60));
  const r = await run([
    join(builder, "tests/support/flow-of.ts"),
    join(root, "04_UI/Definitions"),
    quay,
    to,
  ]);
  assert.equal(r.code, 0, r.error);
  const read = (name: string) =>
      JSON.parse(readFileSync(join(to, name), "utf8")),
    trees = read("trees.json")[quay],
    states = read("flow.json").states[quay];
  assert.ok(trees <= states * 5, `状態 ${states} に対して ${trees}`);
});
const of = (count: number): Size => {
  const x = sizes.get(count);
  assert.ok(x);
  return x;
};
test("画面を増やしても、画面一つの束と、その画面の状態の数は変わらない", () => {
  for (const count of counts) {
    assert.equal(of(count).screen, of(4).screen);
    assert.equal(
      of(count).states[scaled(1)],
      of(4).states[scaled(1)],
      `${count} 画面`,
    );
  }
});
test("共有する束は、足した画面の分だけ増える", () => {
  const first = (of(8).shared - of(4).shared) / 4,
    later = (of(16).shared - of(8).shared) / 8;
  assert.ok(first > 0);
  assert.ok(later < first * 1.2, `一画面あたり ${first} → ${later} バイト`);
});
test("共通の枠の状態は、画面の数に見合って増える。画面どうしの状態を掛け合わせない", () => {
  const n = (count: number) => Number(of(count).states[quay]);
  for (const count of counts) {
    const kinds = of(count).moves.map((m) => m.kind);
    // 書きかけの確認が出ていなければ、状態の数を比べても意味がない。
    assert.equal(kinds.filter((k) => k === "issue").length, count);
    assert.ok(kinds.includes("answer") && kinds.includes("cancel"));
  }
  assert.ok(n(8) / n(4) <= 2.2, `${n(4)} → ${n(8)}`);
  assert.ok(n(16) / n(8) <= 2.2, `${n(8)} → ${n(16)}`);
});
