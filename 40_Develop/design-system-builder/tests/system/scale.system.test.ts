/**
 * @packageDocumentation
 * @responsibility 画面を増やしても、画面一つの束と移動が大きくならず、共通の枠の移動と出力が画面の数に見合って増えることを、画面の数だけが違う架空の製品で確かめる。時間は機器で変わるため、量だけを比べる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 生成物の構成と画面遷移の抽出の拡張性
 * @boundary 子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import type { FlowBook } from "../../src/build/flow.ts";
import { must } from "../../src/contracts/must.ts";
import type { Flow } from "../../src/flow/model.ts";
import { area, builder, clean, generate, run } from "../support/area.ts";
import { quay } from "../support/flow.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { scaled, withScreens } from "../support/scale.ts";

after(clean);
const counts = [4, 8, 16] as const;
type Size = {
  screen: number;
  shared: number;
  /** 枠と、一つ目の画面の抽出結果。 */
  shell: Flow;
  first: Flow;
  /** 抽出結果の文字数。 */
  written: number;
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
    const { book } = JSON.parse(
        readFileSync(join(flow, "flow.json"), "utf8"),
      ) as { book: FlowBook },
      of = (id: string): Flow => must(book.flows.find((x) => x.id === id)),
      js = (at: string) =>
        readdirSync(join(out, at))
          .filter((x) => x.endsWith(".js"))
          .reduce((n, x) => n + statSync(join(out, at, x)).size, 0);
    sizes.set(count, {
      screen: js(`Screens/${scaled(1)}`),
      shared: js("Products/Quay"),
      shell: of(quay),
      first: of(scaled(1)),
      written: JSON.stringify(book).length,
    });
  }
});
const of = (count: number): Size => {
  const x = sizes.get(count);
  assert.ok(x);
  return x;
};
test("画面を増やしても、画面一つの束と、その画面の移動の数は変わらない", () => {
  for (const count of counts) {
    assert.equal(of(count).screen, of(4).screen);
    assert.equal(
      of(count).first.moves.length,
      of(4).first.moves.length,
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
test("共通の枠の移動は、画面の数に見合って増える。画面どうしの組み合わせごとには並べない", () => {
  for (const count of counts) {
    const { moves, rules, unresolved } = of(count).shell,
      [go, ...others] = rules,
      ids = Array.from({ length: count }, (_, i) => scaled(i));
    assert.deepEqual(unresolved, []);
    // どの入口も、離れる前の確認を通って、行き先へ続く。
    assert.deepEqual(
      moves.map((m) => [m.kind, m.to, m.guarded, m.via]),
      ids.map((id) => ["go", id, true, [`${quay}⇒go`]]),
    );
    // 行き先を引数で受ける規則は、画面がいくつあっても一つで足りる。
    assert.deepEqual([go?.name, go?.params, others], ["go", ["to"], []]);
    assert.deepEqual(
      go?.outcomes.map((x) => x.to),
      ids,
    );
    assert.deepEqual(
      go?.guard?.asks.map((x) => x.view),
      ids,
    );
  }
  const n = (count: number) => of(count).shell.moves.length;
  assert.ok(n(8) / n(4) <= 2.2, `${n(4)} → ${n(8)}`);
  assert.ok(n(16) / n(8) <= 2.2, `${n(8)} → ${n(16)}`);
  const w = (count: number) => of(count).written;
  assert.ok(w(16) / w(8) <= 2.2, `${w(8)} → ${w(16)} 文字`);
});
