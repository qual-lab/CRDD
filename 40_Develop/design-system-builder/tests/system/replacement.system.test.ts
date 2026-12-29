/**
 * @packageDocumentation
 * @responsibility 出力の差し替えが、どの段の失敗・中断・同時更新でも、前回の出力を失わず、残っている場所と戻し方を正しく伝えることを、公開入口から確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 出力の退避・配置・復元・競合の検出・作業領域の後始末
 * @boundary 子プロセスとリポジトリ内の一時領域。架空の製品だけを使い、正規の出力には触れない
 */
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import {
  checkRetired,
  replaceOutput,
  retiredOf,
} from "../../src/build/output.ts";
import { buildDesign } from "../../src/build/run.ts";
import { must } from "../../src/contracts/must.ts";
import {
  area,
  builder,
  built,
  clean,
  digest,
  generate,
  type Result,
} from "../support/area.ts";
import type { Faults } from "../support/faults.ts";
import { child, minimal, writeDefinitions } from "../support/minimal.ts";
const one = "UI-000901",
  two = "UI-000902",
  preload = pathToFileURL(join(builder, "tests/support/faults.ts")).href,
  outOf = (root: string) => join(root, "04_UI/Design_System"),
  /** 出力先の隣に退避した旧版。 */
  keptOf = (root: string) =>
    readdirSync(dirname(outOf(root)))
      .filter((n) => n.startsWith(`${basename(outOf(root))}.`))
      .map((n) => join(dirname(outOf(root)), n)),
  areasOf = (root: string) => {
    const at = join(root, ".crdd-tmp/tmp/design-system-builder");
    return existsSync(at) ? readdirSync(at) : [];
  };
const faulty = (
  root: string,
  faults: Faults,
  args: readonly string[] = [],
): Promise<Result> =>
  generate(root, args, {
    NODE_OPTIONS: `--import=${preload}`,
    DSB_OUT: outOf(root),
    DSB_FAULTS: JSON.stringify(faults),
  });
/** 部品の説明だけを変える。名前は出力のページに出る。 */
function rewrite(root: string, id: string, text: string): void {
  const at = join(root, "04_UI/Definitions", id, "component_definition.md");
  writeFileSync(at, readFileSync(at, "utf8").replace(/の目的。/, `${text}。`));
}
describe("出力の差し替え", { concurrency: 4 }, () => {
  let base = "";
  let previous: Record<string, string> = {};
  before(async () => {
    base = area("replace-base");
    writeDefinitions(base, {
      ...minimal(),
      ...child({
        id: two,
        namespace: "Bazaar",
        udc: "UDC-000901",
        key: "Placard",
      }),
    });
    previous = digest(await built(base));
  });
  after(() => clean());
  let turn = 0;
  /** 前回の出力を持つ写し。 */
  const copy = (): string => {
    const root = area(`replace-${++turn}`);
    cpSync(join(base, "04_UI"), join(root, "04_UI"), {
      recursive: true,
      preserveTimestamps: true,
    });
    return root;
  };
  test("新版の配置と旧版の復元が両方失敗しても、旧版は残り、場所・両方の理由・戻し方を示す", async () => {
    const root = copy(),
      r = await faulty(root, { place: "fail", restore: "fail" });
    assert.equal(r.code, 1);
    assert.equal(existsSync(outOf(root)), false);
    const [kept, ...more] = keptOf(root);
    assert.deepEqual(more, []);
    assert.deepEqual(digest(must(kept)), previous);
    assert.doesNotMatch(r.error, /前回の出力はそのまま/);
    for (const x of [
      outOf(root),
      must(kept),
      "試験の失敗 place",
      "試験の失敗 restore",
      "戻し方",
    ])
      assert.ok(r.error.includes(x), `${x}\n${r.error}`);
    // 復旧する前の生成は、旧版の場所を示して止まり、欠けた出力を作らない。
    for (const args of [[], ["--ui", two]]) {
      const again = await generate(root, args);
      assert.equal(again.code, 1);
      assert.ok(again.error.includes(must(kept)), again.error);
      assert.doesNotMatch(again.error, /前回の出力はそのまま/);
      assert.equal(existsSync(outOf(root)), false);
    }
    // 示した方法で戻すと、続けて生成できる。
    renameSync(must(kept), outOf(root));
    assert.equal((await generate(root, ["--ui", two])).code, 0);
    assert.deepEqual(digest(outOf(root)), previous);
    assert.deepEqual([keptOf(root), areasOf(root)], [[], []]);
  });
  test("旧版を退避した直後に中断しても、旧版は残り、次の生成が場所を示す", async () => {
    const root = copy(),
      r = await faulty(root, { retire: "stop" }, ["--ui", one]);
    assert.notEqual(r.code, 0);
    assert.equal(existsSync(outOf(root)), false);
    const [kept] = keptOf(root);
    assert.deepEqual(digest(must(kept)), previous);
    const next = await generate(root, ["--ui", one]);
    assert.equal(next.code, 1);
    assert.ok(next.error.includes(must(kept)), next.error);
    assert.deepEqual(digest(must(kept)), previous);
  });
  test("退避の失敗と、配置だけの失敗では、前回の出力が元の場所にそのまま残る", async () => {
    for (const step of ["retire", "place"] as const) {
      const root = copy(),
        r = await faulty(root, { [step]: "fail" });
      assert.equal(r.code, 1, step);
      assert.match(r.error, /前回の出力はそのまま/);
      assert.ok(r.error.includes(`試験の失敗 ${step}`), r.error);
      assert.deepEqual(digest(outOf(root)), previous, step);
      assert.deepEqual([keptOf(root), areasOf(root)], [[], []], step);
    }
  });
  test("退避した旧版を読めないときも元へ戻し、戻せなければ場所と両方の理由を示す", async () => {
    const back = copy(),
      r = await faulty(back, { inspect: "fail" });
    assert.equal(r.code, 1);
    assert.match(r.error, /前回の出力はそのまま/);
    assert.match(r.error, /差し替えられない/);
    assert.deepEqual(digest(outOf(back)), previous);
    assert.deepEqual([keptOf(back), areasOf(back)], [[], []]);
    const lost = copy(),
      s = await faulty(lost, { inspect: "fail", restore: "fail" }),
      kept = must(keptOf(lost)[0]);
    assert.equal(existsSync(outOf(lost)), false);
    assert.deepEqual(digest(kept), previous);
    for (const x of [
      kept,
      "試験の失敗 inspect",
      "試験の失敗 restore",
      "戻し方",
    ])
      assert.ok(s.error.includes(x), `${x}\n${s.error}`);
  });
  test("新版を置いた直後に中断しても、新版が公開先にあり、次の生成が旧版の残りを知らせる", async () => {
    const root = copy();
    rewrite(root, "CMP-000903", "新しい目的");
    assert.notEqual((await faulty(root, { place: "stop" })).code, 0);
    assert.notDeepEqual(digest(outOf(root)), previous);
    const kept = must(keptOf(root)[0]);
    assert.deepEqual(digest(kept), previous);
    const next = await generate(root);
    assert.equal(next.code, 0, next.error);
    assert.ok(next.error.includes(kept));
    assert.deepEqual(keptOf(root), [kept]);
  });
  test("生成の間に出力がなくなったら、先に更新されたとは言わず、旧版があれば場所を示す", async () => {
    for (const how of ["moved", "removed"] as const) {
      const root = copy(),
        reached = join(root, "reached"),
        go = join(root, "go"),
        kept = `${outOf(root)}.previous-9-9`,
        slow = faulty(root, { retire: { reached, wait: go } });
      while (!existsSync(reached)) await wait(20);
      renameSync(outOf(root), how === "moved" ? kept : join(root, "gone"));
      writeFileSync(go, "");
      const r = await slow;
      assert.equal(r.code, 1);
      assert.match(r.error, /公開先に出力がな/);
      assert.doesNotMatch(r.error, /先に更新した|前回の出力はそのまま/);
      assert.equal(r.error.includes(kept), how === "moved", r.error);
      assert.equal(existsSync(outOf(root)), false);
    }
  });
  test("別の生成が差し替えている途中を、前回の出力がないと読まず、一製品だけの出力で置き換えない", async () => {
    const root = copy(),
      away = `${outOf(root)}.previous-9-9`,
      r = await faulty(root, { away }, ["--ui", two]);
    assert.equal(r.code, 1, "一製品だけの出力で置き換えた");
    assert.ok(r.error.includes(`退避先 ${away}`), r.error);
    assert.equal(existsSync(outOf(root)), false);
    assert.deepEqual(digest(away), previous);
    // 始めるときに出力がなかった生成も、置く直前に、退避した旧版がないことを確かめる。
    const next = join(root, "next");
    cpSync(away, next, { recursive: true });
    assert.throws(() => replaceOutput(next, outOf(root), ""), /退避先/);
    assert.equal(existsSync(outOf(root)), false);
  });
  test("旧版が複数残っているときは、最も新しいものを示す", () => {
    const root = area("replace-many"),
      at = (n: string) => `${outOf(root)}.previous-${n}`;
    for (const n of ["9-100", "10-300", "80-200"])
      mkdirSync(at(n), { recursive: true });
    assert.deepEqual(
      retiredOf(outOf(root)),
      ["10-300", "80-200", "9-100"].map(at),
    );
    assert.throws(
      () => checkRetired(outOf(root)),
      (e: Error) => e.message.includes(`（最も新しい） ${at("10-300")}`),
    );
  });
  test("前回の出力がないときの失敗は、残っていると伝えない", async () => {
    const root = area("replace-first");
    cpSync(join(base, "04_UI/Definitions"), join(root, "04_UI/Definitions"), {
      recursive: true,
    });
    const r = await faulty(root, { place: "fail" });
    assert.equal(r.code, 1);
    assert.doesNotMatch(r.error, /前回の出力はそのまま|退避先/);
    assert.equal(existsSync(outOf(root)), false);
    assert.deepEqual([keptOf(root), areasOf(root)], [[], []]);
  });
  test("後始末の失敗は、生成の成功を変えず、残った場所を示す。次の生成も、残りを消さずに知らせる", async () => {
    const root = copy(),
      r = await faulty(root, { discard: "fail", clean: "fail" });
    assert.equal(r.code, 0, r.error);
    const [kept] = keptOf(root),
      [left] = areasOf(root);
    assert.ok(r.error.includes(must(kept)), r.error);
    assert.ok(r.error.includes(must(left)), r.error);
    assert.deepEqual(digest(outOf(root)), previous);
    const next = await generate(root);
    assert.equal(next.code, 0, next.error);
    assert.ok(next.error.includes(must(kept)), next.error);
    assert.deepEqual(keptOf(root), [must(kept)]);
    assert.deepEqual(areasOf(root), [must(left)]);
  });
  test("同じ出力先を先に更新した生成を、後から終わる生成が巻き戻さない", async () => {
    for (const late of [["--ui", two], []] as const) {
      const root = copy(),
        reached = join(root, "reached"),
        go = join(root, "go"),
        slow = faulty(root, { retire: { reached, wait: go } }, late);
      while (!existsSync(reached)) await wait(20);
      rewrite(root, "CMP-000903", "先に直した目的");
      const first = await generate(root, ["--ui", one]);
      assert.equal(first.code, 0, first.error);
      const now = digest(outOf(root));
      assert.notDeepEqual(now, previous);
      writeFileSync(go, "");
      const r = await slow;
      assert.equal(r.code, 1);
      assert.match(r.error, /別の生成が先に更新した/);
      assert.deepEqual(digest(outOf(root)), now);
      assert.deepEqual([keptOf(root), areasOf(root)], [[], []]);
      // やり直すと、両方の変更がそろう。
      assert.equal((await generate(root, late)).code, 0);
      const both = digest(outOf(root));
      assert.equal((await generate(root)).code, 0);
      assert.deepEqual(both, digest(outOf(root)));
    }
  });
  test("更新の競合を見つけた後に旧版を戻せなくても、場所と両方の理由を示す", async () => {
    const root = copy(),
      reached = join(root, "reached"),
      go = join(root, "go"),
      slow = faulty(root, { retire: { reached, wait: go }, restore: "fail" });
    while (!existsSync(reached)) await wait(20);
    rewrite(root, "CMP-000903", "先に直した目的");
    assert.equal((await generate(root)).code, 0);
    const now = digest(outOf(root));
    writeFileSync(go, "");
    const r = await slow,
      kept = must(keptOf(root)[0]);
    assert.equal(r.code, 1);
    assert.deepEqual(digest(kept), now);
    for (const x of [kept, "別の生成が先に更新した", "試験の失敗 restore"])
      assert.ok(r.error.includes(x), `${x}\n${r.error}`);
  });
  test("途中で中止すると、子プロセスの終わりを待って後始末し、前回の出力を残す", async () => {
    const root = copy(),
      control = new AbortController(),
      base = join(root, ".crdd-tmp/tmp/design-system-builder"),
      building = buildDesign({ root, signal: control.signal });
    // 製品の子プロセスが書き始めてから止める。
    while (
      !areasOf(root).some((n) => {
        const work = join(base, n, "work");
        return existsSync(work) && readdirSync(work).length > 0;
      })
    )
      await wait(5);
    control.abort();
    await assert.rejects(building);
    assert.deepEqual(areasOf(root), []);
    assert.deepEqual(digest(outOf(root)), previous);
    // 止めた子が後から書き足していない。
    await wait(300);
    assert.deepEqual(areasOf(root), []);
  });
  test("別の出力先への生成は、同時に進めても互いに影響しない", async () => {
    const root = copy(),
      outs = ["a", "b", "c"].map((n) => join(root, "outs", n)),
      all = await Promise.all(outs.map((o) => generate(root, ["--out", o])));
    for (const r of all) assert.equal(r.code, 0, r.error);
    for (const o of outs) assert.deepEqual(digest(o), previous);
    assert.deepEqual(digest(outOf(root)), previous);
    assert.deepEqual(areasOf(root), []);
  });
});
