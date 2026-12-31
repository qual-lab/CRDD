/**
 * @packageDocumentation
 * @responsibility 共通の位置で見せる一件の選び方と、知らせの受け渡しが、優先順位・着いた順・中断・対象の作業領域・一件一答の決まりに従うことを、組合せの条件で確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope CMP-000099 の選び方、UI-000021 の知らせ
 * @boundary メモリ内。ブラウザー・Provider・通信は使わない
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
  definitionsRoot,
  type Free,
} from "../../../../design-system-builder/tests/support/official.ts";

const at = (id: string): Promise<Free> =>
    import(pathToFileURL(join(definitionsRoot, id, "definition.ts")).href),
  { selectMessage } = await at("CMP-000099"),
  { default: ui } = await at("UI-000021");
/** 種類の名前は「優先順位＋段＋止めるか」。 */
const kinds = ["Critical", "High", "Normal", "Low"].flatMap((priority) =>
    [0, 1].flatMap((level) =>
      [true, false].map((modal) => ({
        kind: `${priority}${level}${modal ? "?" : ""}`,
        priority,
        level,
        modal,
      })),
    ),
  ),
  chosen = (list: string, more: Free = {}) =>
    selectMessage({
      requests: list.split(" ").map((x) => {
        const [id, kind] = x.split(":");
        return { id, kind };
      }),
      kinds,
      blocked: false,
      ...more,
    })?.id;

test("一件ずつ、優先順位・段・着いた順で選び、知らない種類は選ばない", () => {
  assert.equal(chosen("a:Low0 b:High0 c:Normal0"), "b");
  assert.equal(chosen("a:Normal0 b:Normal1"), "b");
  assert.equal(chosen("a:Normal0 b:Normal0"), "a");
  assert.equal(chosen("a:Low1 b:Normal0"), "b", "段は同じ順位の中だけ");
  assert.equal(chosen("a:なぞ b:Low0"), "b");
  assert.equal(chosen("a:なぞ"), undefined);
});
test("止めない通知は上の順位へ譲り、同じ順位どうしでは割り込まない", () => {
  assert.equal(chosen("a:Low0 b:Normal0", { shown: "a" }), "b");
  assert.equal(chosen("a:Normal0 b:Normal1", { shown: "a" }), "a");
  assert.equal(chosen("a:Normal0 b:Low0", { shown: "a" }), "a");
});
test("応答中の確認は Critical だけに譲り、Critical が済むと先に戻る", () => {
  const list = "a:Low0? b:High1 c:Normal0?";
  assert.equal(chosen(list, { shown: "a", answering: "a" }), "a");
  const more = `${list} x:Critical0? y:Critical1?`;
  assert.equal(chosen(more, { shown: "a", answering: "a" }), "y");
  // Critical どうしは割り込まず、一件ずつ続ける。
  assert.equal(chosen(more, { shown: "x", answering: "a" }), "x");
  assert.equal(chosen(list, { shown: "x", answering: "a" }), "a");
  // 中断している間に外された確認は、戻さない。
  assert.equal(chosen("b:High1", { shown: "x", answering: "a" }), "b");
});
test("別の対話が操作を止めている間は、Critical だけを見せる", () => {
  const more = { blocked: true };
  assert.equal(chosen("a:High0 b:Normal0?", more), undefined);
  assert.equal(chosen("a:High0", { ...more, shown: "a" }), undefined);
  assert.equal(chosen("a:High0 b:Critical0?", more), "b");
});
test("別の本人・使用先で起きた知らせは見せず、同じ使用先へ戻っても見せ直さず、終わりは一件に一度だけ伝える", () => {
  // scope は、本人か使用先が替わるたびに新しくなる番号。
  const request = (id: string, scope: string) => ({
      id,
      kind: "Workbench.SourceControl.PushCompleted",
      args: { scope, branch: "b" },
    }),
    requests = [request("p1", "1"), request("p2", "2")];
  let ended: string[] = [];
  const told = (scope: string, refused?: Free) =>
    ui.properties.told
      .get({ requests, refused, access: { scope }, ended })
      .map((x: Free) => x.id);
  assert.deepEqual([told("1"), told("2"), told("3")], [["p1"], ["p2"], []]);
  // 移動を断られた理由は、起きたときの使用先でだけ、先に着いた知らせとして見せる。
  const refused = { id: "m", args: { scope: "1" } };
  assert.deepEqual(
    [told("1", refused), told("2", refused)],
    [["m", "p1"], ["p2"]],
  );
  const sent: Free[] = [],
    settle = (id: string, how: string, list = requests) =>
      ui.methods.settle.run(
        {
          requests: list,
          ended,
          setEnded: (x: string[]) => {
            ended = x;
          },
          settleMessage: (...x: Free[]) => sent.push(x),
        },
        id,
        how,
      );
  settle("p1", "closed");
  settle("p1", "elapsed");
  settle("ない", "closed");
  settle("p2", "elapsed");
  // 渡す側が、外す前に同じ番号の値を作り直しても、もう一度は見せず、伝えない。
  settle("p1", "closed", structuredClone(requests));
  assert.deepEqual([told("1"), told("2")], [[], []]);
  assert.deepEqual(sent, [
    ["p1", "closed"],
    ["p2", "elapsed"],
  ]);
});
