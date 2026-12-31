/**
 * @packageDocumentation
 * @responsibility 別のスレッドで求めた遷移が、同じ定義から順に求めたものと一致し、失敗と中止で、理由を返してスレッドを残さないことを、架空の製品で確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 遷移の抽出と、束の生成の並行
 * @boundary 同じプロセスのスレッド・子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { extractFlows } from "../../src/build/flow-thread.ts";
import { area, clean, run } from "../support/area.ts";
import { harbor, quay, withFlow } from "../support/flow.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { change } from "../support/strings.ts";

after(clean);
/** 動いているスレッドの数。 */
const threads = () =>
  process.getActiveResourcesInfo().filter((x) => x === "MessagePort").length;
const target = (name: string, files: Record<string, string>) => {
  const at = area(name);
  writeDefinitions(at, files);
  mkdirSync(join(at, "work"));
  return {
    root: join(at, "04_UI/Definitions"),
    id: quay,
    area: join(at, "work"),
  };
};
test("別のスレッドで求めた遷移は、一つのプロセスで順に求めたものと一致する", async () => {
  const to = target("thread-same", withFlow()),
    before = threads(),
    found = extractFlows(to),
    at = area("thread-alone"),
    [book, r] = await Promise.all([
      found.book,
      run([
        join(import.meta.dirname, "../support/flow-of.ts"),
        to.root,
        quay,
        at,
      ]),
    ]);
  await found.stop();
  assert.equal(r.code, 0, r.error);
  assert.deepEqual(
    JSON.parse(JSON.stringify(book)),
    JSON.parse(readFileSync(join(at, "flow.json"), "utf8")).book,
  );
  assert.equal(threads(), before);
});
test("抽出が失敗すると、理由を返し、止めた後にスレッドを残さない", async () => {
  const before = threads(),
    found = extractFlows(
      target(
        "thread-wrong",
        change(withFlow(), [
          [`${harbor}/definition.ts`, "event('move','far')", "event('lost')"],
        ]),
      ),
    );
  await assert.rejects(found.book, /lost/);
  await found.stop();
  assert.equal(threads(), before);
});
test("途中で止めると、待つ側へ失敗を返し、スレッドを残さない", async () => {
  const before = threads(),
    found = extractFlows(target("thread-stopped", withFlow()));
  await found.stop();
  await assert.rejects(found.book, /結果を返さずに終わった/);
  assert.equal(threads(), before);
});
