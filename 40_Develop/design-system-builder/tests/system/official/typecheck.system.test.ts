/**
 * @packageDocumentation
 * @responsibility 正式な定義と試験の型検査が、中断と失敗でも自分の領域だけを片付け、確かめる対象がなければ成功にしないことを確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 型検査の実行
 * @boundary 子プロセスとリポジトリ内の一時領域。正式な定義を読むだけで、変えない
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { ownerOf, workBase } from "../../../src/build/work-area.ts";
import { area, builder, clean, repository, run } from "../../support/area.ts";
import { interrupting, running, stubborn } from "../../support/stubborn.ts";

after(clean);
const script = join(builder, "scripts/typecheck.ts");
test("合図で止めると、自分の領域を消して終了値130で終わる", async () => {
  const root = area("interrupted-types"),
    r = await run([interrupting(root), script]);
  assert.equal(r.code, 130, r.error);
  const name = readFileSync(join(root, "at-types"), "utf8");
  assert.equal(existsSync(join(workBase(repository), name)), false);
});
test("子の終わりを確かめられなければ、領域を残して所在を示す", async () => {
  const { env } = stubborn(area("refused-types"), Number.MAX_SAFE_INTEGER),
    r = await run([script], { env }),
    dir = /作業領域を残した (.+)/.exec(r.error)?.[1]?.trim() ?? "",
    { left: still = [] } = ownerOf(dir) ?? {};
  try {
    assert.equal(r.code, 130, r.error);
    assert.equal(dirname(dir), workBase(repository));
    assert.ok(still.length, r.error);
    for (const { pid } of still)
      assert.ok(r.error.includes(`${pid} の終わりを確かめられない`), r.error);
  } finally {
    for (const { pid } of still) if (running(pid)) process.kill(pid, "SIGKILL");
    if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
  }
});
test("試験のフォルダーを誤ると、何も調べずに成功せず、その場所を示す", async () => {
  const r = await run([script, "UI-000021", "./tests/no-such-folder"]);
  assert.equal(r.code, 1);
  assert.match(r.error, /型を確かめる対象がない .*no-such-folder/);
});
