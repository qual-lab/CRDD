/**
 * @packageDocumentation
 * @responsibility 確認と、離れる前の確認の実行時の共通の処理が、古い答え・二度目の答え・対象の変わった同意を使わず、未保存の入力を持つ配置へ一つずつ確かめ、すべての同意を得たときだけ、頼まれたとおりの処理を一度だけ行うことを確かめる。宣言の誤りは、理由を示して止める。
 * @trace ERB-UT-054
 * @level UT
 * @scope 確認の番号・照合・順次の確認と、宣言の検査
 * @boundary 描画・ブラウザーは使わない。状態は、描画の更新と同じく、反映するまで古い値のまま渡す
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { askingOf } from "../../src/contracts/asking.ts";
import {
  asked,
  type Leaving,
  lapsing,
  passing,
  settling,
} from "../../src/renderers/web/asking.ts";

type Request = ReturnType<typeof asked>;
type Scope = { request: Request | undefined; revision: number; ready: boolean };
const did: unknown[] = [];
const rules = {
  Drop: {
    confirm: (_: Scope, args: { item: string }) => did.push(["drop", args]),
    still: (s: Scope, args: { revision: number }) =>
      s.revision === args.revision,
    can: (s: Scope) => s.ready,
  },
  Empty: { confirm: () => did.push(["empty"]) },
} as never;
/** 答えを一つ届ける。scope は、描画がまだ古い値を持つ間に続けて届くことも表せる。 */
function waiting(name: string, args?: unknown) {
  did.length = 0;
  const request = asked("Quay.Harbor", name, args),
    left: unknown[] = [],
    decided: unknown[] = [],
    scope = {
      request: request as Request | undefined,
      revision: 1,
      ready: true,
      setRequest: (x: undefined) => left.push(x),
      decideLeave: (turn: string, go: boolean) => decided.push([turn, go]),
    },
    settle = settling("Quay.Harbor", rules, "Leave"),
    answer = (to: string, id = request.id) =>
      settle(scope, { id, kind: request.kind, answer: to });
  return { request, scope, answer, left, decided };
}
test("同意は、確認を出したときの引数のまま一度だけ行い、描画へ反映する前の二度目の答えを使わない", () => {
  const x = waiting("Drop", { item: "a", revision: 1 });
  x.answer("confirm");
  x.answer("confirm");
  x.answer("cancel");
  assert.deepEqual(did, [["drop", { item: "a", revision: 1 }]]);
  assert.equal(x.left.length, 1);
});
test("取消は何も行わず、待っている確認だけを終える", () => {
  const x = waiting("Drop", { item: "a", revision: 1 });
  x.answer("cancel");
  x.answer("confirm");
  assert.deepEqual([did, x.left.length], [[], 1]);
});
test("閉じた確認と、出し直す前の確認への答えを使わない", () => {
  const x = waiting("Empty"),
    again = asked("Quay.Harbor", "Empty");
  assert.notEqual(again.id, x.request.id, "同じ内容でも別の番号");
  x.scope.request = again;
  x.answer("confirm");
  x.scope.request = undefined;
  x.answer("confirm");
  assert.deepEqual([did, x.left], [[], []]);
});
test("確認を出した後に対象が変わったら同意しても行わず、確認を残して、変わったことを示す", () => {
  const x = waiting("Drop", { item: "a", revision: 1 }),
    lapsed = lapsing("Quay.Harbor", rules);
  assert.equal(lapsed(x.scope), false);
  x.scope.revision = 2;
  x.answer("confirm");
  assert.deepEqual([did, x.left, lapsed(x.scope)], [[], [], true]);
  // 使わなかった同意は、答えを使い切っていない。取り消せる。
  x.answer("cancel");
  assert.equal(x.left.length, 1);
  assert.equal(lapsed({ request: asked("Quay.Harbor", "Empty") }), false);
});
test("答えを受けられない間の同意は使わず、受けられるようになってから一度だけ行う", () => {
  const x = waiting("Drop", { item: "a", revision: 1 });
  x.scope.ready = false;
  x.answer("confirm");
  assert.deepEqual(did, []);
  x.scope.ready = true;
  x.answer("confirm");
  assert.equal(did.length, 1);
});
test("離れる前の確認の答えは、画面で処理せず、頼まれた番号を添えて頼んだ側へ返す", () => {
  for (const [to, go] of [
    ["confirm", true],
    ["cancel", false],
  ] as const) {
    const x = waiting("Leave", { turn: "ask-x", purpose: "SignOut" });
    x.answer(to);
    x.answer(to);
    assert.deepEqual([x.decided, did], [[["ask-x", go]], []]);
  }
});

type Move = { to: string };
/** 画面を置いた枠。unsaved は、いま未保存の入力を持つ配置。afterUpdate は、flush で動かす。 */
function frame(places: readonly string[], unsaved: readonly string[]) {
  const asks: [place: string, turn: string, purpose: string][] = [],
    ran: Move[] = [],
    later: (() => void)[] = [],
    state = { shown: [...places], unsaved: new Set(unsaved) };
  let leaving: Leaving<Move> | undefined;
  const { start, decide } = passing<object, Move, string>(
      "LeaveGuard",
      ({ to }) => `${to} へ`,
      (_, what) => ran.push(what),
    ),
    scope = () => ({
      leaving,
      setLeaving: (
        next:
          | Leaving<Move>
          | undefined
          | ((old: Leaving<Move> | undefined) => Leaving<Move> | undefined),
      ) => {
        leaving = typeof next === "function" ? next(leaving) : next;
      },
      afterUpdate: (run: () => void) => later.push(run),
      supporters: {
        // 置いてあるものは、読むたびに確かめる。
        get LeaveGuard() {
          return state.shown.map((place) => ({
            place,
            methods: {
              unsaved: () => state.unsaved.has(place),
              confirmLeave: (turn: string, purpose: string) =>
                asks.push([place, turn, purpose]),
            },
          }));
        },
      },
    });
  return {
    asks,
    ran,
    state,
    waiting: () => leaving,
    start: (to: string) => start(scope(), { to }),
    /** 描画へ反映する前の値で答えるときは、先に scope を取っておく。 */
    scope,
    decide: (turn: string, go: boolean, at = scope()) => decide(at, turn, go),
    flush: () => {
      for (const run of later.splice(0)) run();
    },
    turn: () => asks.at(-1)?.[1] ?? "",
  };
}
test("未保存の入力がなければ、確かめずにすぐ行う", () => {
  const f = frame(["A", "B"], []);
  f.start("x");
  f.flush();
  assert.deepEqual(
    [f.asks, f.ran, f.waiting()],
    [[], [{ to: "x" }], undefined],
  );
});
test("未保存の入力がある配置へ置いた順に一つずつ確かめ、最後の同意の後に、頼まれた引数のまま一度だけ行う", () => {
  const f = frame(["A", "B", "C"], ["A", "C"]);
  f.start("x");
  assert.equal(f.asks.length, 0, "覚えた後に頼む");
  f.flush();
  assert.deepEqual(
    f.asks.map(([p, , purpose]) => [p, purpose]),
    [["A", "x へ"]],
  );
  const first = f.turn();
  f.decide(first, true);
  f.flush();
  assert.deepEqual([f.asks.map(([p]) => p), f.ran], [["A", "C"], []]);
  // 前の画面の答えが、もう一度届いても使わない。
  f.decide(first, true);
  f.decide(first, false);
  assert.ok(f.waiting());
  f.decide(f.turn(), true);
  f.flush();
  assert.deepEqual([f.ran, f.waiting()], [[{ to: "x" }], undefined]);
});
test("途中で一つでも取り消したら全体をやめ、入力は残し、次に頼んだときは初めから確かめる", () => {
  const f = frame(["A", "B"], ["A", "B"]);
  f.start("x");
  f.flush();
  f.decide(f.turn(), true);
  f.flush();
  f.decide(f.turn(), false);
  assert.deepEqual([f.ran, f.waiting()], [[], undefined]);
  assert.deepEqual([...f.state.unsaved], ["A", "B"]);
  f.start("x");
  f.flush();
  assert.deepEqual(
    f.asks.map(([p]) => p),
    ["A", "B", "A"],
  );
});
test("描画へ反映する前に続けて届いた同意で、残りの画面を飛ばさず、処理を二度行わない", () => {
  const f = frame(["A", "B"], ["A", "B"]);
  f.start("x");
  f.flush();
  const old = f.scope(),
    turn = f.turn();
  f.decide(turn, true, old);
  f.decide(turn, true, old);
  f.flush();
  assert.deepEqual([f.asks.map(([p]) => p), f.ran], [["A", "B"], []]);
  const last = f.scope(),
    end = f.turn();
  f.decide(end, true, last);
  f.decide(end, true, last);
  assert.equal(f.ran.length, 1);
});
test("取消を反映する前に別の移動を頼んだら、古い取消で、新しい確認を失わない", () => {
  const f = frame(["A"], ["A"]);
  f.start("x");
  f.flush();
  const old = f.scope(),
    turn = f.turn();
  f.start("y");
  f.decide(turn, false, old);
  f.flush();
  assert.equal(f.waiting()?.what.to, "y");
  f.decide(f.turn(), true);
  assert.deepEqual(f.ran, [{ to: "y" }]);
});
test("描画へ反映する前に別の移動を頼んだら、先の番号への同意では、どちらの移動も行わない", () => {
  const f = frame(["A"], ["A"]);
  f.start("x");
  f.flush();
  const old = f.scope(),
    turn = f.turn();
  f.start("y");
  f.decide(turn, true, old);
  f.flush();
  assert.deepEqual([f.ran, f.waiting()?.what.to], [[], "y"]);
  f.decide(f.turn(), true);
  assert.deepEqual(f.ran, [{ to: "y" }]);
});
test("待つ間に別の移動を頼んだら、同じ配置から確かめ直し、先の番号の答えでは移らない", () => {
  const f = frame(["A", "B"], ["A", "B"]);
  f.start("x");
  f.flush();
  f.decide(f.turn(), true);
  f.flush();
  const before = f.turn();
  f.start("y");
  f.flush();
  assert.equal(f.asks.at(-1)?.[0], "B", "見せている確認を重ねない");
  assert.notEqual(f.turn(), before);
  f.decide(before, true);
  assert.deepEqual(f.ran, []);
  // 先の移動への同意は、別の移動への同意にしない。
  f.decide(f.turn(), true);
  f.flush();
  assert.equal(f.asks.at(-1)?.[0], "A");
  f.decide(f.turn(), true);
  assert.deepEqual(f.ran, [{ to: "y" }]);
});
test("確かめる画面が先に消えたら待たずにやめ、待つ間に入力がなくなった画面へは確かめない", () => {
  const f = frame(["A", "B"], ["A", "B"]);
  f.start("x");
  f.state.shown = ["B"];
  f.flush();
  assert.deepEqual([f.asks, f.waiting(), f.ran], [[], undefined, []]);
  f.state.shown = ["A", "B"];
  f.start("x");
  f.flush();
  f.state.unsaved.delete("B");
  f.decide(f.turn(), true);
  assert.deepEqual([f.asks.map(([p]) => p), f.ran], [["A"], [{ to: "x" }]]);
});

/** 確認と、離れる前の確認を持つ画面。 */
const view = () => ({
  properties: { text: { type: "text", state: true, default: "" } },
  messages: {
    Drop: {
      key: "K001",
      events: { confirm: {}, cancel: {} },
      confirm: () => {},
      still: () => true,
    },
    Leave: {
      key: "K002",
      args: { purpose: "text" },
      events: { confirm: {}, cancel: {} },
    },
  },
  guards: { LeaveGuard: { when: "text", ask: "Leave" } },
});
/** 画面を置き、離れる前に確かめる枠。 */
const shell = () => ({
  interfaces: { LeaveGuard: { guard: { purpose: "text" } } },
  methods: {
    move: {
      args: ["text"],
      through: { guard: "LeaveGuard", purpose: (to: string) => to },
      run: () => {},
    },
  },
  composition: {
    group: [{ of: "SCR-000001", supports: ["LeaveGuard"] }, { of: "@Region" }],
  },
});
type Part = Parameters<typeof askingOf>[0];
const read = (d: unknown) => askingOf(d as Part, "SCR-000001");
test("宣言から、待つ確認・答えの受け口・画面と枠の約束を加え、枠は対応する配置だけへ答えの行き先をつなぐ", () => {
  const { d, asking } = read(view());
  assert.deepEqual(asking?.answers, { Drop: ["confirm", "still"] });
  assert.deepEqual(asking?.guard, { ask: "Leave", when: "text", args: false });
  assert.deepEqual(Object.keys(d.properties ?? {}), [
    "text",
    "request",
    "lapsed",
  ]);
  assert.deepEqual(Object.keys(d.methods ?? {}), [
    "unsaved",
    "confirmLeave",
    "settle",
  ]);
  assert.deepEqual(d.messages?.Leave?.args, { turn: "text", purpose: "text" });
  const ui = read(shell()),
    [one, other] = (ui.d.composition as { group: { props?: object }[] }).group;
  assert.deepEqual(ui.asking?.through, { method: "move", pact: "LeaveGuard" });
  assert.equal(ui.asking?.waits, false);
  assert.deepEqual(Object.keys(one?.props ?? {}), ["decideLeave"]);
  assert.equal(other?.props, undefined);
  // 宣言を使わない定義は、そのまま返す。
  const plain = { methods: { go: () => {} } } as unknown as Part;
  assert.equal(askingOf(plain, "SCR-000002").d, plain);
});
test("足りない宣言・使えない書き方・名前の重なりは、場所と理由を示して止める", () => {
  type Loose = Record<string, Record<string, Record<string, unknown>>>;
  const wrong = (
    make: () => unknown,
    edit: (d: Loose) => unknown,
    reason: RegExp,
  ) => {
    const d = make() as Loose;
    edit(d);
    assert.throws(() => read(d), reason);
  };
  const cases: readonly [(d: Loose) => unknown, RegExp][] = [
    [
      (d) => delete d.messages?.Drop?.confirm,
      /同意の後の処理（confirm）がない/,
    ],
    [(d) => delete d.messages?.Drop?.events, /応答（events）に confirm がない/],
    [
      (d) => Object.assign(d.messages?.Drop ?? {}, { still: true }),
      /still は関数で書く/,
    ],
    [
      (d) => Object.assign(d.messages?.Drop ?? {}, { common: true }),
      /共通の位置へ出すため/,
    ],
    [
      (d) => Object.assign(d.guards ?? {}, { Other: d.guards?.LeaveGuard }),
      /一つだけ書く/,
    ],
    [
      (d) => Object.assign(d.guards?.LeaveGuard ?? {}, { ask: "Gone" }),
      /Message がない Gone/,
    ],
    [
      (d) => Object.assign(d.guards?.LeaveGuard ?? {}, { when: "gone" }),
      /値がない gone/,
    ],
    [
      (d) => Object.assign(d.guards?.LeaveGuard ?? {}, { extra: 1 }),
      /書けない項目 extra/,
    ],
    [(d) => delete d.messages?.Leave?.args, /目的（purpose）がない/],
    [
      (d) => Object.assign(d.messages?.Leave ?? {}, { confirm: () => {} }),
      /頼んだ側が受ける/,
    ],
    [
      (d) => Object.assign(d.properties ?? {}, { request: { type: "text" } }),
      /付けられない request/,
    ],
    [
      (d) => Object.assign(d.guards?.LeaveGuard ?? {}, { args: { a: 1 } }),
      /args は関数で書く/,
    ],
    [(d) => Object.assign(d, { asking: { reset: ["text"] } }), /resets だけ/],
    [
      (d) => Object.assign(d, { asking: { resets: ["gone"] } }),
      /resets が指す値がない gone/,
    ],
    ...["Asked", "AskedArgs"].map((k): [(d: Loose) => unknown, RegExp] => [
      (d) => Object.assign(d, { types: { [k]: {} } }),
      new RegExp(`型の名前は付けられない ${k}$`),
    ]),
    [
      (d) => Object.assign(d, { methods: { ask: () => {} } }),
      /付けられない ask/,
    ],
  ];
  for (const [edit, reason] of cases) wrong(view, edit, reason);
  const frames: readonly [(d: Loose) => unknown, RegExp][] = [
    [
      (d) => Object.assign(d.interfaces?.LeaveGuard ?? {}, { guard: {} }),
      /guard:\{purpose/,
    ],
    [
      (d) => Object.assign(d.interfaces?.LeaveGuard ?? {}, { methods: {} }),
      /別の処理・通知は書けない/,
    ],
    [
      (d) =>
        Object.assign(d.methods?.move?.through ?? {}, { guard: "OtherGuard" }),
      /契約がない OtherGuard/,
    ],
    [
      (d) => Object.assign(d.methods?.move ?? {}, { args: [] }),
      /引数を一つだけ受け/,
    ],
    [
      (d) => Object.assign(d.methods ?? {}, { again: d.methods?.move }),
      /一つだけ書く/,
    ],
    [(d) => Object.assign(d, { types: { Leaving: {} } }), /型の名前/],
    [
      (d) =>
        Object.assign(d.methods?.move?.through ?? {}, { resets: ["gone"] }),
      /resets が指す値がない gone/,
    ],
    [
      (d) => Object.assign(d, { composition: { group: [{ of: "@Region" }] } }),
      /対応する配置がない LeaveGuard/,
    ],
    [
      (d) => Object.assign(d, { asking: { resets: ["text"] } }),
      /through の resets は、その中に書く/,
    ],
    [
      (d) =>
        Object.assign(
          (d.composition as unknown as { group: object[] }).group[0] ?? {},
          { props: { decideLeave: { $: "event", path: "other" } } },
        ),
      /decideLeave は、共通の処理がつなぐ/,
    ],
  ];
  for (const [edit, reason] of frames) wrong(shell, edit, reason);
});
