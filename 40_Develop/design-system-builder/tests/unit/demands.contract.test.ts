/**
 * @packageDocumentation
 * @responsibility 差し込み先どうしの適合の向き、並びの要素ごとの要求、必要な数、使っていない候補の知らせ方、UI が ID で置く画面を、架空の部品・画面で確かめる。止め続ける誤りと、続けてよい例を対で持つ。
 * @trace ERB-UT-054
 * @level UT
 * @scope 差し込みの転送と、画面の配置の検査
 * @boundary メモリ内。ファイル・描画は使わない
 */
import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import type {
  Definition as Authored,
  Property,
  ScreenDefinition,
  UIDefinition,
} from "../../src/contracts/authoring.ts";
import {
  bind,
  call,
  choose,
  equals,
  event,
  not,
  type Placed,
  present,
  sequence,
  type Test,
  type Value,
} from "../../src/contracts/composition.ts";
import { must } from "../../src/contracts/must.ts";
import {
  normalize,
  normalizeScreen,
  normalizeUI,
} from "../../src/contracts/normalize.ts";
import { taken, warningText } from "../../src/contracts/notice.ts";
import {
  entriesOf,
  plan,
  subjectOf,
  type Subject,
} from "../../src/contracts/placement.ts";
import type { InputSpec } from "../../src/contracts/shape.ts";
import { checkStarts, launchesOf } from "../../src/build/starts.ts";
import { screenSubject, uiSubject } from "../../src/registry/compositions.ts";
type Part = Partial<Authored> & { owner: string };
const run = () => undefined;
const part = (d: Part): Authored =>
    ({
      kind: "Components",
      styles: { Primary: {} },
      composition: { value: "x" },
      ...d,
    }) as Authored,
  knob = part({
    owner: "Knob",
    properties: { label: "text" },
    events: { onPress: { optional: true } },
  }),
  /** Rack の中に composition を置き、止まった理由を返す。止まらなければ空。 */
  said = (
    composition: Placed,
    parts: readonly Authored[],
    more: Partial<Authored> = {},
    fill: Partial<Subject> = {},
  ): string => {
    try {
      const own = normalize(
          part({ owner: "Rack", ...more, composition } as Part),
        ),
        all = [knob, ...parts].map((d) => normalize(d));
      plan({ ...must(subjectOf(own)), ...fill }, entriesOf([...all, own]));
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  };
/** 使っていない入力の知らせを除いた理由。何も残らなければ空。 */
const rest = (why: string): string =>
  why
    .split("\n")
    .filter((x) => x !== "構成が不正" && !/未接続の入力・操作/.test(x))
    .join("\n");
beforeEach(() => void taken());

describe("差し込み先への転送は、渡せる向きだけを通す", () => {
  /** 受け取った中身 body を、Tray の body へそのまま渡す。gives は Tray が中身へ約束すること、wants は Rack が自分の利用側へ約束すること。 */
  const relayed = (
    gives: Omit<InputSpec, "type">,
    wants: Omit<InputSpec, "type">,
    types: Authored["types"] = {},
  ): string => {
    const tray = part({
      owner: "Tray",
      types: { Row: { id: "text", size: "number" }, ...types },
      properties: { body: { type: "slot?", ...gives } as Property },
    });
    return said(
      { part: "Face", of: "Tray", props: { body: bind("body") } },
      [tray],
      {
        types: { Row: { id: "text", size: "number" }, Slim: { id: "text" } },
        properties: { body: { type: "slot?", ...wants } as Property },
      },
    );
  };
  for (const [name, gives, wants] of [
    [
      "同じ約束",
      { properties: { open: "boolean" } },
      { properties: { open: "boolean" } },
    ],
    [
      "渡す側の余分な値",
      { properties: { open: "boolean", row: "Row" } },
      { properties: { open: "boolean" } },
    ],
    [
      "約束に足した、省ける値",
      { properties: { open: "boolean" } },
      { properties: { open: "boolean", hint: "text?" } },
    ],
    [
      "必須の値を、省ける値として約束する",
      { properties: { open: "boolean" } },
      { properties: { open: "boolean?" } },
    ],
    [
      "名前の違う同じ形の型",
      { properties: { row: "Row" } },
      { properties: { row: "Slim" } },
    ],
  ] as const)
    test(`通す：${name}`, () => assert.equal(relayed(gives, wants), ""));
  for (const [name, gives, wants, expected] of [
    [
      "渡さない値を約束している",
      {},
      { properties: { open: "boolean" } },
      /open/,
    ],
    [
      "省ける値を、必ず渡すと約束している",
      { properties: { open: "boolean?" } },
      { properties: { open: "boolean" } },
      /open[\s\S]*省略/,
    ],
    [
      "同じ名前で型が違う",
      { properties: { open: "text" } },
      { properties: { open: "boolean" } },
      /open[\s\S]*型違い/,
    ],
    [
      "項目が足りない型",
      { properties: { row: "Slim" } },
      { properties: { row: "Row" } },
      /size/,
    ],
    [
      "渡す先が求める処理を、受け取る中身に求めていない",
      { methods: { focus: { returns: "boolean" } } },
      {},
      /focus/,
    ],
    ["渡す先が求める数を、受け取る中身に求めていない", { count: 1 }, {}, /数/],
  ] as const)
    test(`止める：${name}`, () =>
      assert.match(relayed(gives, wants, { Slim: { id: "text" } }), expected));
});

describe("必要な数は、省ける差し込み先にも書ける", () => {
  const tray = (count: unknown, type = "slot?") =>
      part({
        owner: "Tray",
        properties: { side: { type, count } as unknown as Property },
      }),
    one: Placed = { part: "One", of: "Knob", props: { label: "一" } },
    put = (side: readonly Placed[] | undefined): Placed => ({
      part: "Face",
      of: "Tray",
      ...(side ? { slots: { side } } : {}),
    });
  test("通す：指定しない・ちょうどの数", () => {
    assert.equal(said(put(undefined), [tray(1)]), "");
    assert.equal(said(put([one]), [tray(1)]), "");
  });
  test("止める：多い・空の並び・数でない指定", () => {
    assert.match(
      said(put([one, { ...one, part: "Two" } as Placed]), [tray(1)]),
      /Tray\.side に必要な数は 1（配置は 2）/,
    );
    assert.match(said(put([]), [tray(1)]), /Tray\.side に必要な数は 1/);
    for (const wrong of [0, -1, 1.5, "1"])
      assert.throws(
        () => normalize(tray(wrong)),
        /必要な数（count）は正の整数で書く/,
        String(wrong),
      );
  });
});

describe("並びの差し込み先は、要素ごとに要求を調べる", () => {
  const tray = part({
      owner: "Tray",
      properties: {
        rows: {
          type: "slot[]?",
          properties: { open: "boolean" },
          events: { shut: {} },
        },
      },
    }),
    shut = (id: string, more: object = {}): Placed =>
      ({
        part: id,
        of: "Knob",
        props: { label: "閉じる", onPress: event("shut"), ...more },
      }) as Placed,
    put = (rows: readonly Placed[]): Placed => ({
      part: "Face",
      of: "Tray",
      slots: { rows },
    });
  test("通す：どの要素も約束に合う", () =>
    assert.equal(said(put([shut("A"), shut("B")]), [tray]), ""));
  test("止める：合わない要素の位置を示す", () =>
    assert.match(
      said(put([shut("A"), shut("B", { onPress: undefined })]), [tray]),
      /rows\[1\][\s\S]*shut/,
    ));
});

describe("使っていない候補は知らせ、壊れた参照は止める", () => {
  const inner: Placed = { part: "Head", of: "Knob", props: { label: "x" } };
  test("使っていない契約は知らせ、公開の処理は候補にしない", () => {
    assert.equal(
      said(inner, [], {
        interfaces: { Guard: { methods: { ask: {} } } },
        methods: { open: { public: true, run: () => undefined } },
      }),
      "",
    );
    assert.deepEqual(taken().map(warningText), [
      "使っていない Rack interfaces Guard：どの差し込み先・配置も supports に書かない",
    ]);
  });
  test("止める：呼ぶ先のない処理・使わない公開入力", () => {
    assert.match(
      said(
        {
          ...inner,
          props: { label: "x", onPress: call("Gone.focus") },
        } as unknown as Placed,
        [],
      ),
      /呼ぶ配置がない Gone\.focus/,
    );
    assert.match(said(inner, [], { properties: { idle: "text?" } }), /idle/);
  });
});

describe("条件で変わる算出値の型", () => {
  const picked = (to: Value, other: Value) => {
    const why = said(
      { part: "Head", of: "Knob", props: { label: bind("mark") } },
      [],
      {
        properties: {
          first: "text?",
          name: "text",
          note: "text",
          width: "number",
          height: "number",
          mark: { get: choose(present("first"), to, other) } as Property,
        },
      },
    );
    return [why, taken().filter((x) => x.kind === "unsettled").length] as const;
  };
  test("どちらを選んでも同じ型なら、その型として確かめ、判定できないとは知らせない", () => {
    assert.equal(rest(picked(bind("name"), bind("note"))[0]), "");
    assert.equal(picked(bind("name"), bind("note"))[1], 0);
  });
  test("どちらも同じ型で、受ける側と合わなければ止める", () =>
    assert.match(
      rest(picked(bind("width"), bind("height"))[0]),
      /Head[\s\S]*label/,
    ));
});

describe("UI が置く画面は、部品と同じ検査を通る", () => {
  type Screen = Omit<ScreenDefinition, "id" | "name" | "composition">;
  const page = {
      types: { Room: { name: "text" } },
      properties: {
        title: "text",
        room: { type: "Room?" },
        size: { type: "number", default: 1 },
      },
      events: { onMove: { optional: true, args: ["text"] } },
      methods: { hide: { run: () => undefined } },
    } as Screen,
    guard = {
      Guard: {
        methods: { dirty: { returns: "boolean" }, ask: {} },
        events: { answer: { args: ["boolean"] } },
      },
    } as const;
  /** 画面 SCR-000009 を置く UI を調べる。 */
  const at = (
    more: object = {},
    screen: Screen = page,
    own: Partial<UIDefinition> = {},
  ): string => {
    try {
      const body = (d: Screen) =>
          normalizeScreen(
            {
              ...d,
              properties: { ...d.properties },
              id: "SCR-000009",
              name: "Page",
              composition: { part: "Only", of: "Knob", props: { label: "x" } },
            },
            "SCR-000009",
          ),
        all = [normalize(knob)],
        view = must(
          normalizeUI(
            {
              id: "UI-000009",
              namespace: "Desk",
              inherits: "UI-000001",
              name: "Desk",
              types: {
                Room: { id: "text", name: "text" },
                Bare: { id: "text" },
              },
              properties: { room: "Room", bare: "Bare", count: "number" },
              methods: { go: { args: ["text"], run } },
              ...own,
              composition: {
                part: "Body",
                of: "SCR-000009",
                props: { title: "題" },
                ...more,
              },
            } as UIDefinition,
            "UI-000009",
          ).view,
        ),
        entry = entriesOf(all, [
          {
            id: "SCR-000009",
            subject: screenSubject("SCR-000009", body(screen)),
          },
        ]);
      plan(
        {
          ...uiSubject("UI-000009", view),
          also: {
            a: bind("room"),
            b: bind("bare"),
            c: bind("count"),
            d: event("go"),
          },
        },
        entry,
      );
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  };
  for (const [name, props] of [
    ["必須だけ", {}],
    ["利用側の、項目が多い記録", { room: bind("room") }],
    ["通知", { onMove: event("go") }],
    ["初期値のある入力の上書き", { size: bind("count") }],
  ] as const)
    test(`通す：${name}`, () =>
      assert.equal(at({ props: { title: "題", ...props } }), ""));
  for (const [name, more, expected] of [
    [
      "ない画面",
      { of: "SCR-000008" },
      /登録のない部品・画面・UI・Variant SCR-000008/,
    ],
    [
      "名前での配置",
      { of: "Page" },
      /名前ではなく ID で置く Page → SCR-000009/,
    ],
    ["Variant の指定", { of: "SCR-000009.Base" }, /登録のない/],
    ["見た目の指定", { appearance: {} }, /見た目の指定を受けない/],
    ["必須の不足", { props: {} }, /必須の入力がない Page\.title/],
    ["型の違い", { props: { title: bind("count") } }, /title/],
    [
      "項目の足りない記録",
      { props: { title: "題", room: bind("bare") } },
      /name/,
    ],
    ["ない入力", { props: { title: "題", gone: 1 } }, /gone/],
    [
      "公開していない処理",
      { props: { title: "題", onMove: call("Body.hide") } },
      /hide/,
    ],
  ] as const)
    test(`止める：${name}`, () => assert.match(at(more), expected));
  const kept = (methods: object, events: object = {}): Screen =>
      ({ ...page, methods, events: { ...page.events, ...events } }) as Screen,
    whole = {
      dirty: { public: true, returns: "boolean", run },
      ask: { public: true, run },
    },
    answer = { answer: { args: ["boolean"] } },
    placed = (screen: Screen, props: object = {}) =>
      at({ supports: ["Guard"], props: { title: "題", ...props } }, screen, {
        interfaces: guard as never,
        methods: {
          go: { args: ["text"], run },
          told: { args: ["boolean"], run },
        },
      } as Partial<UIDefinition>).replace(/^.*状態・処理に使わない.*$/m, "");
  test("離脱の確認などの契約は、書いた配置がすべてそろえる。対応しないものへの記載を止め、関係のない公開の処理は妨げない", () => {
    const told = { answer: event("told") };
    for (const none of [{}, { refresh: { public: true, run } }] as const)
      assert.match(
        placed(kept(none), {}),
        /supports に書いた契約 Guard の処理も通知も持たない/,
      );
    assert.equal(placed(kept(whole, answer), told), "");
    assert.equal(
      placed(kept({ ...whole, refresh: { public: true, run } }, answer), told),
      "",
    );
    assert.match(
      placed(kept({ dirty: whole.dirty }, answer), told),
      /Guard の処理がない ask/,
    );
    assert.match(placed(kept(whole)), /Guard の通知を接続していない answer/);
    assert.match(
      placed(
        kept(
          { ...whole, dirty: { public: true, returns: "text", run } },
          answer,
        ),
        told,
      ),
      /dirty：戻り値が合わない/,
    );
  });
  test("部品は、画面を置けない", () =>
    assert.match(
      said({ part: "Body", of: "SCR-000009", props: {} }, []),
      /登録のない部品・画面・UI・Variant SCR-000009/,
    ));
  test("描かない UI には、描くための項目を書けない。以前の frame には移した先を示す", () => {
    const own = { id: "UI-000009", namespace: "Desk" };
    assert.equal(normalizeUI(own, "UI-000009").view, undefined);
    assert.throws(
      () => normalizeUI({ ...own, name: "Desk" }, "UI-000009"),
      /構成（composition）のない UI に、描くための項目がある UI-000009 name/,
    );
    assert.throws(
      () =>
        normalizeScreen(
          { id: "SCR-000009", name: "Page", frame: {} } as never,
          "SCR-000009",
        ),
      /SCR-000009 frame（→ /,
    );
  });
});
describe("差し込み先の並び・通知・処理も、渡せる向きだけを通す", () => {
  /** 契約は interfaces に書き、差し込み先では名前で指す。 */
  const pacts = (x: object): NonNullable<Authored["interfaces"]> =>
      (x as { supports?: Authored["interfaces"] }).supports ?? {},
    named = (x: object) =>
      "supports" in x ? { ...x, supports: Object.keys(pacts(x)) } : x;
  /** Rack の差し込み先 from を、Tray の差し込み先 to へ渡す。 */
  const sent = (from: object, to: object, props?: object): string =>
    said(
      {
        part: "Face",
        of: "Tray",
        ...(props
          ? { slots: { body: [{ slot: "body", id: "Body", props }] } }
          : { props: { body: bind("body") } }),
      } as unknown as Placed,
      [
        part({
          owner: "Tray",
          interfaces: pacts(to),
          properties: { body: { type: "slot", ...named(to) } as Property },
        }),
      ],
      {
        interfaces: pacts(from),
        properties: { body: { type: "slot", ...named(from) } as Property },
      } as never,
    );
  const ask = (args: readonly string[], more: object = {}) => ({
      properties: {},
      events: { ask: { args, ...more } },
    }),
    dirty = (returns?: string, args?: readonly string[]) => ({
      methods: {
        dirty: { ...(returns ? { returns } : {}), ...(args ? { args } : {}) },
      },
    });
  for (const [name, from, to, expected] of [
    ["並びを一つの差し込み先へ続けて置く", { type: "slot[]" }, {}, ""],
    [
      "省ける並びを、必須の一つへ",
      { type: "slot[]?" },
      {},
      /省略できる中身を、省略できない/,
    ],
    ["省ける中身を、必須へ", { type: "slot?" }, {}, /省略できる中身を/],
    ["省ける中身を、省ける先へ", { type: "slot?" }, { type: "slot?" }, ""],
    ["一つを並びへ", {}, { type: "slot[]" }, /並びの差し込み先と、一つの/],
    [
      "数を決めた先へ並びを",
      { type: "slot[]" },
      { count: 1 },
      /並びの差し込み先と、一つの/,
    ],
    ["同じ通知", ask(["text"]), ask(["text"]), ""],
    ["受ける側に省ける引数が多い", ask(["text"]), ask(["text", "text?"]), ""],
    [
      "通知を受けない先",
      ask(["text"]),
      {},
      /中身が使う通知を、渡す先が受けない ask/,
    ],
    [
      "通知の引数の型違い",
      ask(["text"]),
      ask(["number"]),
      /通知の型が違う ask：引数が合わない/,
    ],
    ["通知の引数を、広く受ける先", ask(["text"]), ask(["text|number"]), ""],
    [
      "通知の引数を、狭くしか受けない先",
      ask(["text|number"]),
      ask(["text"]),
      /通知の型が違う ask：引数が合わない/,
    ],
    [
      "通知の引数が、受ける側にだけ必須",
      ask([]),
      ask(["text"]),
      /通知の型が違う ask：引数が多い/,
    ],
    [
      "答えない通知を、答えると約束する",
      ask([], { returns: "boolean" }),
      ask([]),
      /通知の型が違う ask：値を返さない/,
    ],
    [
      "通知の代わりに値",
      ask([]),
      { properties: { ask: "text" } },
      /中身が使う通知を、渡す先が受けない ask/,
    ],
    [
      "値の代わりに通知",
      { properties: { ask: "text" } },
      ask([]),
      /中身へ渡す値の型が違う ask：値ではなく通知/,
    ],
    [
      "接続を約束しない通知を、必ず使うと求める先",
      ask([], { optional: true }),
      ask([]),
      /中身が接続していない通知 ask/,
    ],
    ["同じ処理", dirty("boolean"), dirty("boolean"), ""],
    [
      "答えない処理",
      dirty(),
      dirty("boolean"),
      /処理の型が違う dirty：値を返さない/,
    ],
    [
      "狭い引数しか受けない処理",
      dirty("boolean", ["number"]),
      dirty("boolean", ["text"]),
      /処理の型が違う dirty：引数が合わない/,
    ],
    [
      "一つの契約への対応を、必須の処理の代わりにする",
      { supports: { Guard: dirty("boolean") } },
      dirty("boolean"),
      /処理がない dirty/,
    ],
    [
      "同じ契約への対応",
      { supports: { Guard: dirty("boolean") } },
      { supports: { Guard: dirty("boolean") } },
      "",
    ],
    [
      "契約の一部だけの対応",
      { supports: { Guard: dirty("boolean") } },
      {
        supports: {
          Guard: {
            methods: { dirty: { returns: "boolean" }, ask: {} },
          },
        },
      },
      /Guard の処理がない ask/,
    ],
  ] as const)
    test(`${expected === "" ? "通す" : "止める"}：${name}`, () => {
      const why = sent(from, to);
      if (expected === "") assert.equal(why, "");
      else assert.match(why, expected);
    });
  test("差し込み先として置いたときも、中身が使わないことのある通知を、使うとは数えない", () => {
    const props = { ask: event("ask") };
    assert.equal(sent(ask([]), ask([]), props), "");
    assert.match(
      sent(ask([], { optional: true }), ask([]), props),
      /中身が接続していない通知 ask/,
    );
  });
  test("数を求める必須の先へは、省ける中身を、確かめずに置けない", () => {
    const put = (
      type: string,
      more: object = {},
      whole: object = {},
      to = "slot",
    ) =>
      said(
        {
          part: "Face",
          of: "Tray",
          ...whole,
          slots: { body: [{ slot: "body", id: "Body", ...more }] },
        } as unknown as Placed,
        [
          part({
            owner: "Tray",
            properties: { body: { type: to, count: 1 } as Property },
          }),
        ],
        { properties: { body: { type, count: 1 } as Property } },
      );
    assert.equal(put("slot"), "");
    assert.match(put("slot?"), /渡している body は省略できる/);
    // 条件で消えると、必ず要る一つがなくなる。条件は受け手の部品ごとに付ける。
    const gone = /必要な数は 1（条件で中身がなくなる/;
    assert.match(put("slot?", { when: present(bind("body")) }), gone);
    assert.match(put("slot", { when: present(bind("body")) }), gone);
    assert.equal(put("slot?", {}, { when: present(bind("body")) }), "");
    // 省ける先は、省ける中身も、条件で消える中身も受ける。
    assert.equal(put("slot?", {}, {}, "slot?"), "");
    assert.equal(put("slot", { when: present(bind("body")) }, {}, "slot?"), "");
  });
});

describe("操作の引数と答えは、通知でも、置いた部品の処理でも同じ規則で調べる", () => {
  const first = part({
      owner: "Page",
      properties: {},
      methods: {
        step: { public: true, args: ["number"], run },
        leave: {
          public: true,
          args: ["number"],
          returns: "boolean",
          run,
        },
        say: { public: true, returns: "text", run },
      },
    }),
    asker = part({
      owner: "Asker",
      events: {
        onAsk: { returns: "boolean", optional: true },
        onMaybe: { returns: "boolean?", optional: true },
        onTell: { args: ["text"], optional: true },
      },
    }),
    put = (props: object, more: object = {}, own: object = {}): string =>
      rest(
        said(
          {
            group: [
              { part: "First", of: "Page", ...more },
              { part: "Next", of: "Asker", props },
            ],
          } as unknown as Placed,
          [first, asker],
          { properties: { open: "boolean" }, ...own } as never,
        ),
      );
  const own = {
    methods: {
      yes: { returns: "boolean", run: () => true },
      plain: { run: () => undefined },
      told: { args: ["text", "number?"], run: () => undefined },
      both: { args: ["text", "number"], run: () => undefined },
    },
  };
  const wrong = /操作の戻り値が合わない/;
  test("置いた部品の処理の答え", () => {
    assert.equal(put({ onAsk: call("First.leave", 1) }), "");
    assert.match(
      put({ onAsk: call("First.step", 1) }),
      /First\.step：値を返さない/,
    );
    assert.match(
      put({ onMaybe: call("First.step", 1) }),
      /First\.step：値を返さない/,
    );
    assert.match(put({ onAsk: call("First.say") }), /First\.say：型違い/);
    // 置かれないことのある部品は、答えないことがある。
    const loose = { when: bind("open") };
    assert.match(put({ onAsk: call("First.leave", 1) }, loose), wrong);
    assert.equal(put({ onMaybe: call("First.leave", 1) }, loose), "");
  });
  test("省ける通知は、省ける接続先へだけ渡せる。ないことを、答えの省略とは数えない", () => {
    const own = {
      events: {
        onQ: { returns: "boolean", optional: true },
        onP: { args: ["text"], optional: true },
      },
    };
    assert.equal(put({ onAsk: event("onQ") }, {}, own), "");
    assert.equal(put({ onAsk: bind("onQ") }, {}, own), "");
    assert.match(
      said(
        {
          part: "Next",
          of: "Strict",
          props: { onMust: event("onP") },
        } as unknown as Placed,
        [part({ owner: "Strict", events: { onMust: { args: ["text"] } } })],
        own as never,
      ),
      /省ける通知を、必ず要る接続先へ渡している onP/,
    );
  });
  test("中身が対応する契約にだけある処理の答えは、ないことがある", () => {
    const guarded = {
        properties: {
          body: { type: "slot", supports: ["Guard"] } as Property,
        },
        interfaces: { Guard: { methods: { sure: { returns: "boolean" } } } },
      },
      at = (key: string) =>
        rest(
          said(
            {
              group: [
                { slot: "body", id: "Body" },
                {
                  part: "Next",
                  of: "Asker",
                  props: { [key]: call("Body.sure") },
                },
              ],
            } as unknown as Placed,
            [asker],
            guarded as never,
          ),
        );
    assert.match(at("onAsk"), wrong);
    assert.equal(at("onMaybe"), "");
  });
  test("通知・処理の答えと、続けて行う操作", () => {
    assert.equal(put({ onAsk: event("yes") }, {}, own), "");
    assert.match(
      put({ onAsk: event("plain") }, {}, own),
      /plain：値を返さない/,
    );
    assert.match(
      put({ onAsk: sequence(event("plain"), event("yes")) }, {}, own),
      /続けて行う操作は、値を返さない/,
    );
    assert.match(
      put({ onMaybe: sequence(event("plain"), event("yes")) }, {}, own),
      /続けて行う操作は、値を返さない/,
    );
    assert.equal(
      put({ onTell: sequence(event("plain"), event("yes")) }, {}, own),
      "",
    );
  });
  test("省ける引数は省け、必須の引数は省けない", () => {
    for (const e of [event("told", "x"), event("told", "x", 1), event("told")])
      assert.equal(put({ onTell: e }, {}, own), "");
    assert.match(
      put({ onTell: event("both", "x") }, {}, own),
      /引数の数が違う/,
    );
    assert.match(
      put({ onTell: event("told", "x", 1, 2) }, {}, own),
      /引数の数が違う/,
    );
    assert.match(put({ onTell: event("both") }, {}, own), /引数が足りない/);
  });
});

describe("条件は、起こり得る値とだけ比べる", () => {
  const when = (test: unknown, properties: object): string =>
    said(
      { part: "Head", of: "Knob", props: { label: "x" }, when: test } as Placed,
      [],
      {
        types: { Page: ["tree", "log"] },
        properties: properties as never,
      },
    );
  for (const [name, test1, properties, expected] of [
    ["選択肢の中の値", equals("page", "log"), { page: "Page" }, ""],
    [
      "選択肢にない値",
      equals("page", "gone"),
      { page: "Page" },
      /条件の値がない gone/,
    ],
    ["数どうし", equals("n", 1), { n: "number" }, ""],
    [
      "数と文字",
      equals("n", "1"),
      { n: "number" },
      /条件の型が違う number と text/,
    ],
    ["一部が重なる型", equals("n", "1"), { n: "text|number" }, ""],
    [
      "並びと文字",
      equals("n", "a"),
      { n: "text[]" },
      /条件の型が違う 並び と text/,
    ],
    ["真偽と文字", equals("n", "true"), { n: "boolean" }, /条件の型が違う/],
  ] as const)
    test(`${expected === "" ? "通す" : "止める"}：${name}`, () => {
      const why = when(test1, properties);
      if (expected === "") assert.equal(why, "");
      else assert.match(why, expected);
    });
});

describe("並びの差し込み先の、条件と繰り返し", () => {
  const tray = (more: object) =>
      part({
        owner: "Tray",
        properties: { rows: { type: "slot[]", ...more } as Property },
      }),
    knobAt = (id: string, more: object = {}): Placed =>
      ({ part: id, of: "Knob", props: { label: "x" }, ...more }) as Placed,
    put = (rows: readonly Placed[], more: object) =>
      rest(
        said({ part: "Face", of: "Tray", slots: { rows } }, [tray(more)], {
          properties: { open: "boolean", list: "text[]" },
        }),
      );
  test("必要な数は、置いた数で数える。条件か繰り返しで長さが変わる並びは、ここでは数えない", () => {
    assert.equal(put([knobAt("A", { when: bind("open") })], { count: 1 }), "");
    assert.match(
      put([knobAt("A", { when: bind("open") }), knobAt("B")], { count: 1 }),
      /^$/,
      "条件のある並びの長さは、表示のときに確かめる",
    );
    assert.match(
      put([knobAt("A"), knobAt("B")], { count: 1 }),
      /必要な数は 1（配置は 2）/,
    );
  });
  test("止める：条件・繰り返しが、中身へ渡す値を読む", () => {
    const more = { properties: { on: "boolean" } };
    assert.match(
      put([knobAt("A", { when: bind("on") })], more),
      /中身へ渡す値を読めない/,
    );
    assert.match(
      put(
        [knobAt("A", { each: { of: bind("list"), as: "x", key: bind("on") } })],
        more,
      ),
      /中身へ渡す値を読めない/,
    );
  });
});

test("直に置いた画面の、契約の通知の型も調べる", () => {
  const guard = (
    args: readonly string[],
    wanted: readonly string[] = ["boolean"],
  ) =>
    said(
      {
        part: "Body",
        of: "Leaver",
        supports: ["Guard"],
        props: { answer: event("told") },
      } as unknown as Placed,
      [
        part({
          owner: "Leaver",
          events: { answer: { args } },
          methods: { ask: { public: true, run } },
        }),
      ],
      {
        interfaces: {
          Guard: {
            methods: { ask: {} },
            events: { answer: { args: wanted } },
          },
        },
        methods: { told: { args: ["unknown"], run: () => undefined } },
      } as never,
    );
  assert.equal(rest(guard(["boolean"])), "");
  assert.match(guard(["text"]), /Guard の通知の型が違う answer/);
  // 渡す側の型が、契約が受ける型に収まること。逆ではない。
  assert.equal(rest(guard(["text"], ["text|number"])), "");
  assert.match(
    guard(["text|number"], ["text"]),
    /Guard の通知の型が違う answer/,
  );
});

describe("UI を起点に画面を開く値は、条件から決まるときだけ求める", () => {
  const start = (when: Test | undefined, properties: object) => {
    const view = must(
        normalizeUI(
          {
            id: "UI-000009",
            namespace: "Desk",
            inherits: "UI-000001",
            name: "Desk",
            properties,
            composition: {
              group: [{ part: "Page", of: "SCR-000009", when }],
            },
          } as UIDefinition,
          "UI-000009",
        ).view,
      ),
      [found] = launchesOf(
        [{ from: "UI-000009", places: [{ in: "UI-000009", at: "Page" }] }],
        new Map([["UI-000009", uiSubject("UI-000009", view)]]),
        ["UI-000009"],
      );
    return found?.start;
  };
  test("真偽・選択肢は求め、値の有無や反対の条件は推測しない", () => {
    assert.deepEqual(start(undefined, {}), {});
    assert.deepEqual(start(bind("on"), { on: "boolean" }), { on: true });
    assert.deepEqual(start(not(bind("on")), { on: "boolean?" }), { on: false });
    assert.deepEqual(start(equals("n", "log"), { n: "text" }), { n: "log" });
    assert.equal(start(bind("note"), { note: "text?" }), undefined);
    assert.equal(start(present(bind("note")), { note: "text?" }), undefined);
    assert.equal(start(not(equals("n", "log")), { n: "text" }), undefined);
  });
  test("配置にない名前の開始値は、使える名前を示して止まる", () => {
    const launches = [
      { key: "UI-000009.Page", from: "UI-000009", at: "Page" },
      { key: "UI-000008.Hall", from: "UI-000008", at: "Hall" },
    ];
    checkStarts("UI-000009", ["Page"], launches);
    checkStarts("UI-000009", [], []);
    // ほかの UI の配置の名前も、この UI では使えない。
    assert.throws(
      () => checkStarts("UI-000009", ["Page", "Hall", "Paeg"], launches),
      /^Error: UI-000009\/Samples starts：画面の配置にない名前 Hall・Paeg（使える名前：Page）$/,
    );
  });
});
